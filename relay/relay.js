// EDUNOTA — relais auto-hébergé (voie C) : Node 18+. Même rôle que worker.js, sans Cloudflare. École Directe : aucune dépendance ; Pronote : module pronote.js (Pawnote, côté serveur uniquement).
// Il ne sert aucune page : il relaie uniquement l'API École Directe pour ALLOWED_ORIGIN. Les mots de passe transitent par TON serveur, jamais par un tiers.
// Sans état : les cookies font l'aller-retour avec le navigateur. À placer derrière un proxy HTTPS (Caddy, nginx) : voir relay/README.md.
const http = require('http');
const pronote = require('./pronote.js');
process.on('uncaughtException', (e) => console.error('Relais : exception non gérée ->', (e && e.name) || 'Error'));

const PORT = process.env.PORT || 8787;
const HOST = process.env.HOST || '127.0.0.1';
const ALLOWED = process.env.ALLOWED_ORIGIN || ''; // ex. https://edunota.fr (obligatoire) ; plusieurs origines possibles, séparées par des virgules
const ALLOWED_LIST = ALLOWED.split(',').map((s) => s.trim().replace(/\/+$/, '')).filter(Boolean);
const TRUST_PROXY = process.env.TRUST_PROXY === '1'; // 1 si le relais est derrière un proxy inverse qui pose X-Forwarded-For
const BASE = 'https://api.ecoledirecte.com';
const API_VERSION = process.env.ED_VERSION || '4.75.0'; // à ajuster si l'API répond 517
const CLOUD_VERSION = process.env.ED_CLOUD_VERSION || '4.104.4'; // version utilisée par le site officiel pour le cloud : en dessous, la suppression ne passe pas par la corbeille
// Le relais s'identifie honnêtement : pas d'Origin, de Referer ni de User-Agent empruntés au site officiel.
const UA = process.env.ED_USER_AGENT || 'Edunota-relay/1.0 (+https://github.com/Bastien-mnt0)';

// Routes récentes (cloud, menus de la cantine) : on utilise la version du site officiel
const newer = (p) => p.startsWith('/v3/cloud/') || p.startsWith('/v3/menusRestaurationScolaire') || p.includes('leTypeDeFichier=FICHIER_MENU_RESTAURATION') || p.includes('leTypeDeFichier=CLOUD');
async function ed(urlPath, { method = 'POST', token, data, cookies = {}, raw = false, form, upload, ver, t2fa } = {}) {
  const jar = { ...cookies };
  const headers = {
    'User-Agent': UA,
    'Content-Type': 'application/x-www-form-urlencoded',
    Cookie: Object.entries(jar).map(([k, v]) => `${k}=${v}`).join('; '),
  };
  if (form) delete headers['Content-Type']; // multipart : la bibliothèque fetch ajoute elle-même la frontière
  if (upload) headers['Content-Type'] = upload.type; // multipart déjà construit par le navigateur (frontière incluse)
  if (jar.GTK) headers['X-GTK'] = jar.GTK;
  if (token) headers['X-Token'] = token;
  if (t2fa) headers['2FA-Token'] = t2fa; // second jeton de la double authentification, requis dès le premier appel doubleauth.awp
  const res = await fetch(`${BASE}${urlPath}${urlPath.includes('?') ? '&' : '?'}v=${ver || (newer(urlPath) ? CLOUD_VERSION : API_VERSION)}`, {
    method,
    headers,
    body: upload ? upload.body : form || (method === 'POST' ? 'data=' + encodeURIComponent(JSON.stringify(data || {})) : undefined),
  });
  for (const c of res.headers.getSetCookie?.() || []) {
    const kv = c.split(';')[0], i = kv.indexOf('=');
    jar[kv.slice(0, i).trim()] = kv.slice(i + 1);
  }
  const t2 = res.headers.get('2fa-token') || undefined;
  if (raw) return { res, token: res.headers.get('x-token'), cookies: jar };
  const json = await res.json().catch(() => ({ code: 0, message: 'Réponse invalide' }));
  return { json, token: res.headers.get('x-token'), t2fa: t2, cookies: jar };
}

// Fichiers : id numérique (cahier de texte) ; pour le cloud (type CLOUD), l'id peut être un chemin (sans « .. »).
// Chemin du cloud : pas de caractère de contrôle ni de « .. » (les noms de fichiers peuvent contenir parenthèses, apostrophes, etc.).
const okCloudPath = (p) => typeof p === 'string' && /^[^\u0000-\u001f"<>|?*]{1,400}$/u.test(p) && !p.includes('..');
const okFileId = (id, type) => (type === 'CLOUD' ? okCloudPath(String(id)) : /^\d+$/.test(String(id)));
// Envoi dans le cloud : uniquement edunota.json (JSON, 200 Ko max) dans un dossier désigné par son id. Pas d'envoi générique.
const okUpload = (b) => b.name === 'edunota.json' && b.mime === 'application/json' && typeof b.text === 'string' && b.text.length <= 2e5 && /^[\p{L}\p{N}_\-./ %\\]{1,300}$/u.test(String(b.parent)) && !String(b.parent).includes('..');
const uploadForm = (b) => { const f = new FormData(); f.append('file', new Blob([b.text], { type: 'application/json' }), b.name); return f; };
const uploadPath = (b) => `/v3/televersement.awp?verbe=post&mode=CLOUD&dest=${encodeURIComponent(b.parent)}`; // format relevé sur le site officiel (champ multipart : file)

// Envoi de fichiers de l'élève dans son cloud (onglet Cloud) : le navigateur envoie le multipart tel quel (champ « file »),
// le dossier de destination est dans l'URL (?dest=) et la session dans l'en-tête X-Ed-Auth. Uniquement dans le dossier « MON CLOUD EDUNOTA » (insensible à la casse, pour l'ancien dossier en minuscules) (donc jamais dans EDUNOTA, où se trouve edunota.json).
const MAX_UP = 10.5e6; // 10 Mo de fichier + enveloppe multipart
const okDest = (d) => okCloudPath(d) && d.startsWith('\\') && /(^|\\)mon cloud edunota(\\|$)/i.test(d); // uniquement dans le dossier « MON CLOUD EDUNOTA » (insensible à la casse, pour l'ancien dossier en minuscules) de l'élève
const uploadFilePath = (dest) => `/v3/televersement.awp?verbe=post&mode=CLOUD&dest=${encodeURIComponent(dest)}`;
// Jeton et cookies fournis par le navigateur : type et caractères contrôlés avant d'être renvoyés à École Directe (les entrées invalides sont ignorées).
// Alignement sur worker.js (défense en profondeur : fetch() rejette déjà les CR/LF, mais sans ce contrôle explicite ici).
const cleanToken = (t) => (typeof t === 'string' && /^[\x21-\x7e]{1,4096}$/.test(t) ? t : undefined);
const cleanCookies = (c) => { const o = {}; if (c && typeof c === 'object' && !Array.isArray(c)) for (const [k, v] of Object.entries(c).slice(0, 50)) { if (typeof v === 'string' && /^[^\s=;,\u0000-\u001f]{1,1024}$/u.test(k) && /^[^;\u0000-\u001f\u007f]{0,4096}$/u.test(v)) o[k] = v; } return o; };
const readAuth = (h) => { try { const a = JSON.parse(decodeURIComponent(h || '')); return a && typeof a === 'object' && cleanToken(a.token) ? { token: cleanToken(a.token), cookies: cleanCookies(a.cookies) } : null; } catch { return null; } };

const readBody = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => ok(b ? JSON.parse(b) : {})); });
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' }); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };

// Liste blanche : seules les routes réellement utilisées par app.js sont relayées (le reste de l'API École Directe reste inaccessible).
const ROUTES = [
  /^\/v3\/login\.awp$/,
  /^\/v3\/connexion\/doubleauth\.awp$/,
  /^\/v3\/eleves\/\d+\/(notes|viescolaire|messages|cahierdetexte)\.awp$/i,
  /^\/v3\/eleves\/\d+\/cahierdetexte\/\d{4}-\d{2}-\d{2}\.awp$/i,
  /^\/v3\/(eleves|familles)\/\d+\/messages(\/[\w-]+)?\.awp$/i,
  /^\/v3\/E\/\d+\/(emploidutemps|espacestravail)\.awp$/,
  /^\/v3\/cloud\/[A-Z]\/[\w-]+(\/visibility)?\.awp$/,
  /^\/v3\/comptes\/detail\.awp$/,
  /^\/v3\/menusRestaurationScolaire\.awp$/,
  /^\/v3\/elevesDocuments\.awp$/,
  /^\/v3\/messagerie\/contacts\/(professeurs|personnels)\.awp$/,
];
const okRoute = (p) => {
  const i = p.indexOf('?'), name = i < 0 ? p : p.slice(0, i), qs = i < 0 ? '' : p.slice(i + 1);
  return ROUTES.some((r) => r.test(name)) && /^[\w%=&.\-~!*'()]*$/.test(qs) && !qs.includes('..') && !/%2e%2e/i.test(qs);
};

const isAuth = (p) => /\/(login|doubleauth)\.awp(\?|$)/.test(p);
// Limitation de débit par IP, en mémoire (garde-fou, pas une garantie absolue).
const hits = new Map();
const limited = (ip, bucket, max, ms) => {
  const now = Date.now(), k = bucket + ':' + ip, h = (hits.get(k) || []).filter((t) => now - t < ms);
  h.push(now); hits.set(k, h);
  if (hits.size > 5000) for (const [x, v] of hits) if (!v.length || now - v[v.length - 1] > 3600e3) hits.delete(x);
  return h.length > max;
};
const MAX_JSON = 1e6;
const readJson = async (req) => { const c = []; let n = 0; for await (const b of req) { n += b.length; if (n > MAX_JSON) throw Object.assign(new Error('big'), { status: 413 }); c.push(b); } const t = Buffer.concat(c).toString('utf8'); return t ? JSON.parse(t) : {}; };

http.createServer(async (req, res) => {
  const reqOrigin = req.headers.origin || '';
  const allowedOrigin = ALLOWED_LIST.includes(reqOrigin) ? reqOrigin : ALLOWED_LIST[0] || '';
  const cors = { 'Access-Control-Allow-Origin': allowedOrigin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Ed-Auth', 'Access-Control-Expose-Headers': 'X-Token', Vary: 'Origin', 'Access-Control-Max-Age': '86400', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
  const reply = (body, status = 200) => { res.writeHead(status, { ...cors, 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
  if (req.method === 'GET' && req.url.split('?')[0] === '/healthz') { res.writeHead(200, { 'Content-Type': 'text/plain', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' }); return res.end('ok'); } // réveille le relais (offre gratuite) dès l'arrivée sur le site
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  if (!ALLOWED_LIST.length || !ALLOWED_LIST.includes(reqOrigin)) return reply({ error: 'origine refusée' }, 403);
  const ip = (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress || 'inconnu';
  const tooMany = () => reply({ error: 'Trop de requêtes : réessaie dans un instant' }, 429);
  const { pathname, searchParams } = new URL(req.url, 'http://x');
  try {
    if (req.method !== 'POST') return reply({ error: 'introuvable' }, 404);
    if (pathname.startsWith('/api/pn/')) return await pronote.handle({ pathname, body: await readJson(req), ip, limited, reply, res, cors });
    if (pathname === '/api/gtk') {
      if (limited(ip, 'login', 20, 600e3)) return tooMany();
      const r = await ed('/v3/login.awp?gtk=1', { method: 'GET' });
      return reply({ cookies: r.cookies });
    }
    if (pathname === '/api/ed') {
      const { path: p, data, token, cookies, t2fa } = await readJson(req);
      if (typeof p !== 'string' || !okRoute(p)) return reply({ error: 'chemin refusé' }, 400);
      if (isAuth(p) ? limited(ip, 'login', 20, 600e3) : limited(ip, 'api', 240, 60e3)) return tooMany();
      return reply(await ed(p, { token: cleanToken(token), t2fa: cleanToken(t2fa), data, cookies: cleanCookies(cookies) }));
    }
    if (pathname.startsWith('/api/ed-') && limited(ip, 'file', 60, 60e3)) return tooMany();
    if (pathname === '/api/ed-upload') {
      const b = await readJson(req);
      if (!okUpload(b)) return reply({ error: 'envoi refusé' }, 400);
      return reply(await ed(uploadPath(b), { token: cleanToken(b.token), cookies: cleanCookies(b.cookies), form: uploadForm(b) }));
    }
    if (pathname === '/api/ed-upload-file') {
      const dest = searchParams.get('dest'), type = req.headers['content-type'] || '', auth = readAuth(req.headers['x-ed-auth']), len = Number(req.headers['content-length']) || 0;
      if (!okDest(dest) || !type.startsWith('multipart/form-data') || !auth) return reply({ error: 'envoi refusé' }, 400);
      if (!len || len > MAX_UP) return reply({ error: 'Fichier trop volumineux (10 Mo maximum)' }, 413);
      const chunks = []; let n = 0;
      for await (const c of req) { n += c.length; if (n > MAX_UP) return reply({ error: 'Fichier trop volumineux (10 Mo maximum)' }, 413); chunks.push(c); }
      return reply(await ed(uploadFilePath(dest), { token: auth.token, cookies: auth.cookies, upload: { type, body: Buffer.concat(chunks) } }));
    }
    if (pathname === '/api/ed-file') {
      const { id, type, token, cookies, entity } = await readJson(req);
      if (!okFileId(id, type) || !/^([A-Z_]+|Note)$/.test(String(type))) return reply({ error: 'fichier refusé' }, 400);
      const fo = { token: cleanToken(token), cookies: cleanCookies(cookies), data: type === 'FICHIER_MENU_RESTAURATION' ? { forceDownload: 0, idEtab: 0 } : type === 'CLOUD' && entity && /^[A-Z]$/.test(String(entity.type)) && Number.isInteger(Number(entity.id)) && Number(entity.id) > 0 ? { forceDownload: 0, idEntity: Number(entity.id), typeEntity: String(entity.type) } : {}, raw: true };
      let out, ct = '', tried = [];
      const sid = String(id);
      const pathOf = (extra = '') => `/v3/telechargement.awp?verbe=get&fichierId=${encodeURIComponent(sid)}&leTypeDeFichier=${type}${extra}`;
      for (const v of [{}, { method: 'GET' }, { ver: CLOUD_VERSION }, { method: 'GET', ver: CLOUD_VERSION }]) {
        out = await ed(pathOf(v.method === 'GET' ? '&forceDownload=0' : ''), { ...fo, ...v }); ct = out.res.headers.get('content-type') || '';
        tried.push(sid.slice(0, 60) + ' ' + (v.method || 'POST') + (v.ver ? '@' + v.ver : '') + ':' + out.res.status + ' ' + ct.split(';')[0]);
        if (!ct.includes('html')) break;
      }
      if (!out.res.ok || ct.includes('json') || ct.includes('html')) {
        const t = await out.res.text().catch(() => ''); let j = {}; try { j = JSON.parse(t); } catch {}
        const expired = [520, 521, 525].includes(j.code);
        return reply({ error: expired ? 'Session expirée' : j.message || 'Fichier indisponible', code: j.code, detail: `${tried.join(' | ')} ${t.replace(/\s+/g, ' ').slice(0, 160)}` }, expired ? 401 : 404);
      }
      const h = { ...cors, 'Content-Type': ct || 'application/octet-stream' };
      if (out.token) h['X-Token'] = out.token;
      res.writeHead(200, h);
      return res.end(Buffer.from(await out.res.arrayBuffer()));
    }
    return reply({ error: 'introuvable' }, 404);
  } catch (e) { reply({ error: e.status === 413 ? 'Requête trop volumineuse' : 'Erreur du relais' }, e.status || 500); }
}).listen(PORT, HOST, () => console.log(`Relais EDUNOTA : ${HOST}:${PORT} (origine autorisée : ${ALLOWED || 'AUCUNE'})`));
