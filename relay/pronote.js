'use strict';
// EDUNOTA — module Pronote du relais. Pawnote (GPL-3.0-or-later) ne tourne que sur ce serveur : il n'est jamais envoyé au navigateur.
// Sessions uniquement en mémoire (aucune écriture disque, aucun journal du contenu), supprimées à la déconnexion ou après 20 min d'inactivité.
const https = require('https');
const dns = require('dns');
const net = require('net');
const crypto = require('crypto');
const zlib = require('zlib');

/* ---------- Pawnote 1.6.2 + correctif « challenge » de Pronote ≥ 2026.2.5 ----------
   Depuis le 2 septembre 2026, Pronote ≥ 2026.2.5 n'envoie plus le challenge d'authentification chiffré (un seul bloc brut, sans « alea »).
   Pawnote 1.6.2 (dernière version publiée) le déchiffre toujours : le déchiffrement échoue, Pawnote lève BadCredentialsError et la connexion
   est refusée pour le QR code comme pour les identifiants, même avec de bonnes informations. Correctif identique à celui de pronotepy 2.15.7 :
   sur ces serveurs, on chiffre directement la chaîne reçue ; sur les anciens serveurs, on garde l'ancien calcul (et on retombe sur le nouveau s'il échoue).
   Le correctif est appliqué en mémoire au chargement (rien n'est modifié sur le disque) ; si Pawnote change, le relais refuse de démarrer plutôt que de se tromper. */
const loadPawnote = () => {
  const Module = require('module'), fs = require('fs'), path = require('path');
  const file = require.resolve('pawnote'), src = fs.readFileSync(file, 'utf8');
  const OLD = 'we=(e,s,t)=>{const n=i.default.util.createBuffer(e.information.aesIV);try{const e=i.default.util.decodeUtf8(J.decrypt(s.challenge,t,n)),a=new Array(e.length);for(let s=0;s<e.length;s+=1)s%2==0&&a.push(e.charAt(s));const r=i.default.util.encodeUtf8(a.join(""));return J.encrypt(r,t,n)}catch{throw new o}}';
  const NEW = 'we=(e,s,t)=>{const n=i.default.util.createBuffer(e.information.aesIV),raw=()=>J.encrypt(i.default.util.encodeUtf8(String(s.challenge)),t,n);'
    + 'if(!s.alea&&/^(?:[0-9a-f]{2}){16}$/i.test(String(s.challenge)))return raw();'
    + 'try{const e=i.default.util.decodeUtf8(J.decrypt(s.challenge,t,n)),a=new Array(e.length);for(let s=0;s<e.length;s+=1)s%2==0&&a.push(e.charAt(s));const r=i.default.util.encodeUtf8(a.join(""));return J.encrypt(r,t,n)}catch{try{return raw()}catch{throw new o}}}';
  if (!src.includes(OLD)) throw new Error('Pawnote : version inattendue, le correctif du challenge Pronote ne peut pas être appliqué (vérifie la version installée : 1.6.2).');
  // Actualités : un élément illisible (sondage sans question, catégorie absente…) faisait échouer toute la liste (TypeError → 500). On l'ignore à la place.
  const NEWS_OLD = 'e.listeModesAff[0].listeActualites.V.map(e=>{let n;if(e.estInformation)n=xs;else{if(!e.estSondage)throw new v("decodeNews");n=Ss}return n(e,s,t)})';
  const NEWS_NEW = '((((e.listeModesAff||[])[0]||{}).listeActualites||{V:[]}).V).flatMap(e=>{try{let n;if(e.estInformation)n=xs;else{if(!e.estSondage)return[];n=Ss}return[n(e,s,t)]}catch{return[]}})';
  let out = src.replace(OLD, NEW);
  if (out.includes(NEWS_OLD)) out = out.replace(NEWS_OLD, NEWS_NEW); else console.error('Pawnote : correctif des actualités non appliqué (code différent).');
  // Même cause côté catégories : Pronote n'envoie pas toujours « listeCategories » (compte sans actualités, nouveau format) → « reading 'V' ».
  const CAT_OLD = 'const t=e.listeCategories.V.map(Vs);';
  if (out.includes(CAT_OLD)) out = out.replace(CAT_OLD, 'const t=((e.listeCategories||{}).V||[]).map(Vs);'); else console.error('Pawnote : correctif des catégories non appliqué (code différent).');
  // Compte parent : Pawnote 1.6.2 ne désigne l'enfant consulté que dans l'emploi du temps. Les autres onglets (notes, devoirs, vie scolaire…) partent sans enfant : Pronote répond « accès refusé » puis ferme la session (d'où les erreurs 403 puis « Session expirée »). On ajoute donc l'enfant sélectionné (« membre ») à la signature de chaque requête d'un onglet.
  const REQ_OLD = 'process(){this.session.information.order++;const e=this.generateOrder()';
  const REQ_NEW = 'process(){{const ss=this.session,rr=ss.userResource,kk=W(ss).signature,gg=this.data&&this.data[kk];if(ss.information&&ss.information.accountKind===7&&rr&&gg&&typeof gg==="object"&&gg.onglet!==undefined&&!gg.membre)gg.membre={N:rr.id,G:rr.kind,L:rr.name};}this.session.information.order++;const e=this.generateOrder()';
  if (!out.includes(REQ_OLD)) throw new Error('Pawnote : version inattendue, le correctif du compte parent ne peut pas être appliqué (vérifie la version installée : 1.6.2).');
  out = out.replace(REQ_OLD, REQ_NEW);
  // Page de connexion absente : Pawnote lève toujours « page introuvable », même quand Pronote a suspendu l'adresse IP ou que le site est indisponible. On distingue ces cas.
  const PAGE_OLD = 'if(!r)throw new b;try{';
  const PAGE_NEW = 'if(!r){if(/adresse IP[^<]{0,40}suspendue/i.test(a))throw new g;if(a.includes("momentan")&&a.includes("indisponible"))throw new w;if(a.includes("pas disponible"))throw new w;throw new b}try{';
  if (out.includes(PAGE_OLD)) out = out.replace(PAGE_OLD, PAGE_NEW); else console.error('Pawnote : correctif de la page de connexion non appliqué (code différent).');
  // Bulletin : le décodeur de Pawnote suppose tous les champs présents et plante (« reading 'V' ») selon l'établissement. On récupère la réponse brute et on la lit nous-mêmes (readBulletin).
  const BUL_OLD = 'return await(async(e,s,t)=>{if(0==Object.keys(t).length||t.message)throw new b;let n=t.ObjetListeAppreciations';
  if (out.includes(BUL_OLD)) out = out.replace(BUL_OLD, 'return i.data[t.data];' + BUL_OLD); else console.error('Pawnote : correctif du bulletin non appliqué (code différent).');
  const m = new Module(file, module);
  m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file));
  m._compile(out + '\nexports.__solveChallenge=we;', file);
  return m.exports;
};
const P = loadPawnote();

const IDLE = 20 * 60e3, MAX_SESSIONS = 300, PER_IP = 4, MAX_RES = 16e6, MAX_JSON_OUT = 4e6;

/* ---------- Réseau : https public uniquement, résolution DNS contrôlée (anti-SSRF) ---------- */
const v4Private = (ip) => { const [a, b, c] = ip.split('.').map(Number); return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 0 && c === 0) || (a === 192 && b === 168) || (a === 198 && (b === 18 || b === 19)) || a >= 224; };
const isPrivateIp = (ip) => {
  if (net.isIPv4(ip)) return v4Private(ip);
  if (!net.isIPv6(ip)) return true;
  const l = ip.toLowerCase(), m = l.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (m) return v4Private(m[1]);
  return l === '::' || l === '::1' || l.startsWith('::ffff:') || l.startsWith('64:ff9b') || l.startsWith('2001:db8') || /^f[cd]/.test(l) || /^fe[89ab]/.test(l) || l.startsWith('ff');
};
const schoolUrl = (raw) => {
  let u; try { u = new URL(String(raw)); } catch { return null; }
  const h = u.hostname.toLowerCase();
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443') || h.length > 253 || net.isIP(h) || !/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(h)) return null;
  return u;
};
const safeLookup = (host, opts, cb) => {
  if (typeof opts === 'function') { cb = opts; opts = {}; }
  dns.lookup(host, { ...(typeof opts === 'object' ? opts : { family: opts }), all: true }, (err, list) => {
    if (err) return cb(err);
    if (!list.length || list.some((a) => isPrivateIp(a.address))) return cb(new Error('adresse refusée'));
    if (opts && opts.all) return cb(null, list);
    cb(null, list[0].address, list[0].family);
  });
};
// Connexions réutilisées (keep-alive) : évite une poignée de main TLS à chaque appel. La résolution DNS reste contrôlée (anti-SSRF) via safeLookup.
const agent = new https.Agent({ keepAlive: true, keepAliveMsecs: 15e3, maxSockets: 32, maxFreeSockets: 8, timeout: 60e3, lookup: safeLookup });
const unzip = (buf, enc) => { try { return enc === 'gzip' ? zlib.gunzipSync(buf) : enc === 'deflate' ? zlib.inflateSync(buf) : enc === 'br' ? zlib.brotliDecompressSync(buf) : buf; } catch { return buf; } };
const rawRequest = (url, opt = {}, retry = true) => new Promise((ok, ko) => {
  const { method = 'GET', headers = {}, body, maxBytes = MAX_RES, timeout = 25e3 } = opt;
  const req = https.request({ protocol: 'https:', hostname: url.hostname, port: 443, path: url.pathname + url.search, method, lookup: safeLookup, agent, timeout,
    headers: { 'Accept-Encoding': 'gzip, deflate', ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, (res) => {
    const parts = []; let n = 0;
    res.on('data', (c) => { n += c.length; if (n > maxBytes) return req.destroy(Object.assign(new Error('trop volumineux'), { big: true })); parts.push(c); });
    res.on('end', () => {
      const h = new Headers();
      for (const [k, v] of Object.entries(res.headers)) { if (Array.isArray(v)) v.forEach((x) => h.append(k, x)); else if (v != null) h.set(k, String(v)); }
      const enc = String(res.headers['content-encoding'] || '').toLowerCase();
      h.delete('content-encoding'); h.delete('content-length');
      ok({ status: res.statusCode, headers: h, buf: unzip(Buffer.concat(parts), enc) });
    });
    res.on('error', ko);
  });
  req.on('timeout', () => req.destroy(new Error('délai dépassé')));
  // Connexion réutilisée fermée entre-temps par le serveur : rien n'a été traité, on réessaie une fois sur une connexion neuve.
  req.on('error', (e) => { if (retry && req.reusedSocket && e.code === 'ECONNRESET') rawRequest(url, opt, false).then(ok, ko); else ko(e); });
  if (body) req.write(body);
  req.end();
});
// Pronote 2026.2 écrit « try{Start ({…});} catch (e)… » dans la page d'accueil mobile (mobile.eleve.html…), alors que Pawnote 1.6.2
// cherche « Start(…)}catch » : le « ; » ajouté masque le marqueur, Pawnote ne trouve plus les paramètres de l'instance et lève
// PageUnavailableError dès la première requête, pour le QR code comme pour les identifiants. On retire ce « ; » sur cette seule page.
// Sans effet sur l'ancien format ; à retirer quand Pawnote saura lire la nouvelle page lui-même.
const fixInstancePage = (url, text) => (/\/mobile\.[a-z]+\.html$/i.test(url.pathname) ? text.replace(/\)\s*;\s*\}\s*catch/, ')}catch') : text);
// Fetcher passé à Pawnote : une seule origine par session (celle de l'établissement), redirections revalidées.
const makeFetcher = (allowedHosts) => {
  let origin = null;
  const fetcher = async (req) => {
    let url = new URL(req.url.href || req.url), method = req.method || 'GET', body = req.content;
    const headers = req.headers instanceof Headers ? Object.fromEntries(req.headers) : { ...(req.headers || {}) };
    for (let hop = 0; hop < 6; hop++) {
      if (!schoolUrl(url.href) || (allowedHosts && !allowedHosts.includes(url.hostname))) throw new Error('adresse refusée');
      if (!origin) origin = url.origin; else if (url.origin !== origin) throw new Error('adresse refusée');
      const r = await rawRequest(url, { method, headers, body });
      const loc = r.headers.get('location');
      if (r.status >= 300 && r.status < 400 && loc && (req.redirect || 'follow') === 'follow') { url = new URL(loc, url); if (r.status !== 307 && r.status !== 308) { method = 'GET'; body = undefined; } continue; }
      const text = r.buf.toString('utf8');
      fetcher.last = { path: url.pathname, status: r.status, len: r.buf.length, version: /PRONOTE \d+\.\d+\.\d+/.test(text), start: /Start\s*\(/.test(text), title: ((/<title>([^<]{0,80})/i.exec(text) || [])[1] || '').trim(), text: text.length < 6000 ? text.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200) : '' }; // aucun contenu de page n'est conservé
      return { status: r.status, content: fixInstancePage(url, text), headers: r.headers };
    }
    throw new Error('trop de redirections');
  };
  return fetcher;
};

/* ---------- Sessions en mémoire ---------- */
const sessions = new Map();
const drop = (sid) => { const e = sessions.get(sid); if (!e) return; try { P.clearPresenceInterval(e.s); } catch {} sessions.delete(sid); };
setInterval(() => { const now = Date.now(); for (const [sid, e] of sessions) if (now - e.last > IDLE) drop(sid); }, 60e3).unref();

/* ---------- Erreurs lisibles ---------- */
class Fail extends Error { constructor(msg, status = 400, code) { super(msg); this.status = status; this.code = code; } }
const explain = (e) => {
  if (e instanceof Fail) return e;
  switch (e && e.name) {
    case 'BadCredentialsError': return new Fail('Identifiants incorrects, ou connexion par identifiants non autorisée par ton établissement (utilise alors le QR code).', 401, 'creds');
    case 'SessionExpiredError': return new Fail('Session expirée : reconnecte-toi.', 401, 'expired');
    case 'SuspendedIPError': return new Fail('Pronote a temporairement suspendu l\'adresse du relais EDUNOTA. Réessaie plus tard.', 429, 'ip');
    case 'RateLimitedError': return new Fail('Trop de requêtes vers Pronote : réessaie dans un instant.', 429);
    case 'AccessDeniedError': return new Fail('Pronote refuse l\'accès à cette information avec ton compte.', 403);
    case 'AccountDisabledError': return new Fail('Ce compte Pronote est désactivé.', 403);
    case 'SecurityError': return new Fail('Pronote demande de sécuriser ton compte (double authentification ou mot de passe à personnaliser). Fais-le depuis Pronote, puis reconnecte-toi.', 403, 'security');
    case 'AuthenticateError': return new Fail('Pronote a refusé la connexion : ' + String(e.message || '').slice(0, 200), 401);
    case 'PageUnavailableError': return new Fail('Page Pronote illisible : vérifie le lien de ton établissement ; si le lien est bon, Pronote a peut-être changé son format (Pawnote à mettre à jour).', 502, 'url');
    case 'BusyPageError': return new Fail('Pronote est momentanément indisponible.', 503);
    case 'ServerSideError': return new Fail('Pronote a répondu par une erreur : ' + String(e.message || '').slice(0, 200), 502);
    case 'DiscussionActionError': return new Fail('Tu ne peux pas répondre dans cette discussion.', 403);
  }
  if (e && /adresse refusée|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT|délai|EAI_AGAIN|redirections|volumineux/i.test(String(e.code || '') + ' ' + String(e.message || ''))) return new Fail('Pronote est injoignable : vérifie l\'adresse de ton établissement.', 502, 'url');
  return new Fail('Erreur inattendue du relais Pronote.', 500);
};

/* ---------- Mise en forme (dates en heure locale du texte, sans fuseau) ---------- */
const p2 = (n) => String(n).padStart(2, '0');
const day = (d) => (d instanceof Date && !Number.isNaN(+d) ? `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}` : null);
const wall = (d) => (d instanceof Date && !Number.isNaN(+d) ? `${day(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}` : null);
const gv = (v) => (v ? { k: v.kind, p: Number.isFinite(v.points) ? v.points : null } : null);
const att = (a) => ({ n: a.name, k: a.kind, u: a.url, id: a.id });
const dateIn = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s)); if (!m) throw new Fail('Date invalide'); const d = new Date(+m[1], +m[2] - 1, +m[3]); if (Number.isNaN(+d)) throw new Fail('Date invalide'); return d; };
const sec = (e, loc) => { const t = e.s.userResource.tabs && e.s.userResource.tabs.get(loc); return t || null; };
const periodsOf = (r) => { const o = {}; if (r.tabs) for (const [loc, t] of r.tabs) o[loc] = { def: t.defaultPeriod ? t.defaultPeriod.id : null, list: t.periods.map((p) => ({ id: p.id, name: p.name, start: day(p.startDate), end: day(p.endDate) })) }; return o; };
const userInfo = (e) => {
  const s = e.s, u = s.user, r = s.userResource;
  return { name: u.name, kind: s.information.accountKind, resources: u.resources.map((x, i) => ({ i, id: x.id, name: x.name, cls: x.className || '', school: x.establishmentName || '' })), res: u.resources.indexOf(r),
    school: r.establishmentName || '', cls: r.className || '', tabs: u.authorizations.tabs, can: { discuss: u.authorizations.canDiscuss, read: u.authorizations.canReadDiscussions }, periods: periodsOf(r),
    year: { start: day(s.instance.firstDate), end: day(s.instance.lastDate), firstMonday: day(s.instance.firstMonday) } };
};
const period = (e, loc, id) => { const t = sec(e, loc); const p = t && t.periods.find((x) => x.id === String(id)); if (!p) throw new Fail('Période inconnue'); return p; };

/* ---------- Bulletin : lecture tolérante de la page « Bulletins » (tout champ peut manquer) ---------- */
const val = (x) => (x && typeof x === 'object' && !Array.isArray(x) && 'V' in x ? x.V : x); // Pronote emballe souvent ses valeurs : { _T, V }
const list = (x) => { const v = val(x); return Array.isArray(v) ? v : []; };
const str = (x) => { const v = val(x); return typeof v === 'string' || typeof v === 'number' ? String(v).trim() : ''; };
const mark = (x) => { const n = parseFloat(str(x).replace(',', '.')); return Number.isFinite(n) ? n : null; };
const readBulletin = (d) => {
  if (!d || typeof d !== 'object' || d.message || !Object.keys(d).length) return { ok: false }; // bulletin pas encore publié
  const texts = (x) => list(x).map((a) => str(a && a.L)).filter(Boolean);
  const subjects = list(d.ListeServices).map((x) => {
    const parts = list(x.ListeElements);
    const teachers = [x, ...parts].flatMap((p) => list(p && p.ListeProfesseurs).map((t) => str(t && t.L))).filter(Boolean);
    return {
      name: str(val(x.Matiere) && val(x.Matiere).L) || str(x.L) || str(x.SurMatiere), teachers: [...new Set(teachers)],
      me: mark(x.MoyenneEleve), cls: mark(x.MoyenneClasse),
      text: [...new Set([x, ...parts].flatMap((p) => texts(p && p.ListeAppreciations)))].join(' '),
    };
  }).filter((x) => x.name);
  const general = val(d.ObjetListeAppreciations) || {};
  const overall = list(general.ListeAppreciations).map((a) => ({ n: str(a.Intitule) || 'Appréciation', v: str(a.L) })).filter((a) => a.v);
  if (!subjects.length) console.error('Pronote : bulletin sans matière lisible, champs reçus :', Object.keys(d).join(', ')); // noms des champs seulement, aucune donnée
  return { ok: true, overall, subjects };
};

const OPS = {
  async gradebook(e, b) {
    let raw;
    try { raw = await P.gradebook(e.s, period(e, P.TabLocation.Gradebook, b.period)); }
    catch (err) { if (err && err.name === 'PageUnavailableError') return { ok: false }; throw err; }
    return readBulletin(raw);
  },
  async overview(e, b) {
    const o = await P.gradesOverview(e.s, period(e, P.TabLocation.Grades, b.period));
    return { avg: gv(o.overallAverage), cls: gv(o.classAverage),
      subjects: o.subjectsAverages.map((x) => ({ id: x.subject?.id, name: x.subject?.name, color: x.backgroundColor, me: gv(x.student), cls: gv(x.class_average), min: gv(x.min), max: gv(x.max), outOf: gv(x.outOf) })),
      grades: o.grades.map((g) => ({ id: g.id, subject: g.subject?.name, sid: g.subject?.id, date: day(g.date), v: gv(g.value), of: gv(g.outOf), coef: g.coefficient, avg: gv(g.average), min: gv(g.min), max: gv(g.max), comment: g.comment || '', note: g.commentaireSurNote || '', bonus: g.isBonus, opt: g.isOptional, on20: g.isOutOf20, files: [g.subjectFile, g.correctionFile].filter(Boolean).map((a, i) => ({ ...att(a), role: i === 0 && g.subjectFile ? 'sujet' : 'corrigé' })) })) };
  },
  async evaluations(e, b) {
    const l = await P.evaluations(e.s, period(e, P.TabLocation.Evaluations, b.period));
    return l.map((x) => ({ id: x.id, name: x.name, teacher: x.teacher, coef: x.coefficient, desc: x.description, subject: x.subject?.name, date: day(x.date), levels: x.levels, skills: x.skills.map((k) => ({ level: k.level, ab: k.abbreviation, domain: k.domainName, item: k.itemName || '', pillar: k.pillarName, coef: k.coefficient })) }));
  },
  async timetable(e, b) {
    const d = dateIn(b.date), wk = P.translateToWeekNumber(d, e.s.instance.firstMonday);
    const t = await P.timetableFromWeek(e.s, wk);
    P.parseTimetable(e.s, t, { withCanceledClasses: true, withSuperposedCanceledClasses: true, withPlannedClasses: true });
    return { week: wk, classes: t.classes.map((c) => ({ id: c.id, is: c.is, start: wall(c.startDate), end: wall(c.endDate), color: c.backgroundColor || '', notes: c.notes || '',
      subject: c.is === 'lesson' ? (c.subject ? c.subject.name : '') : c.title || '', teachers: c.teacherNames || [], rooms: c.classrooms || [], groups: c.groupNames || [], status: c.status || '', canceled: !!c.canceled, exempted: !!c.exempted, test: !!c.test, virtual: c.virtualClassrooms || [], with: c.attendants || [] })) };
  },
  async assignments(e, b) {
    const l = await P.assignmentsFromIntervals(e.s, dateIn(b.from), dateIn(b.to));
    return l.map((a) => ({ id: a.id, subject: a.subject?.name || '', desc: a.description, color: a.backgroundColor, done: a.done, due: day(a.deadline), files: a.attachments.map(att), diff: a.difficulty, len: a.length || 0, ret: a.return ? { kind: a.return.kind, up: a.return.uploaded ? att(a.return.uploaded) : null } : null }));
  },
  async done(e, b) { if (typeof b.id !== 'string' || typeof b.done !== 'boolean') throw new Fail('Requête invalide'); await P.assignmentStatus(e.s, b.id, b.done); return { ok: true }; },
  async resources(e, b) {
    const l = await P.resourcesFromIntervals(e.s, dateIn(b.from), dateIn(b.to));
    return l.map((r) => ({ id: r.id, start: wall(r.startDate), end: wall(r.endDate), subject: r.subject?.name, teachers: r.teachers, groups: r.groups, color: r.backgroundColor, due: day(r.assignmentDeadline), contents: r.contents.map((c) => ({ title: c.title, desc: c.description, cat: c.categoryText, files: c.files.map(att) })) }));
  },
  async notebook(e, b) {
    const n = await P.notebook(e.s, period(e, P.TabLocation.Notebook, b.period));
    return {
      absences: n.absences.map((a) => ({ id: a.id, from: wall(a.startDate), to: wall(a.endDate), ok: a.justified, open: a.opened, d: a.daysMissed, h: a.hoursMissed, m: a.minutesMissed, toJustify: a.shouldParentsJustify, fixed: a.administrativelyFixed, reason: a.isReasonUnknown ? '' : a.reason || '' })),
      delays: n.delays.map((a) => ({ id: a.id, date: wall(a.date), min: a.minutes, ok: a.justified, why: a.justification || '', toJustify: a.shouldParentsJustify, fixed: a.administrativelyFixed, reason: a.isReasonUnknown ? '' : a.reason || '' })),
      punishments: n.punishments.map((a) => ({ id: a.id, title: a.title, reasons: a.reasons, giver: a.giver, date: day(a.dateGiven), min: a.durationMinutes, work: a.workToDo, circ: a.circumstances, excl: a.exclusion, files: [...a.workToDoDocuments, ...a.circumstancesDocuments].map(att) })),
      observations: n.observations.map((a) => ({ id: a.id, date: day(a.date), name: a.name, kind: a.kind, subject: a.subject ? a.subject?.name : '', reason: a.reason || '', open: a.opened })),
      measures: n.precautionaryMeasures.map((a) => ({ id: a.id, title: a.title, comments: a.comments || '', reasons: a.reasons, from: day(a.startDate), to: day(a.endDate), giver: a.giver })),
    };
  },
  async discussions(e) {
    const d = await P.discussions(e.s, e.cache);
    e.disc = new Map(d.items.map((x) => [x.participantsMessageID, x]));
    return { folders: d.folders.map((f) => ({ id: f.id, name: f.name, kind: f.kind })), items: d.items.map((x) => ({ id: x.participantsMessageID, subject: x.subject, from: x.creator || '', to: x.recipientName || '', date: day(x.date), n: x.numberOfMessages, unread: x.numberOfMessagesUnread, closed: x.closed, folders: x.folders.map((f) => f.id) })) };
  },
  async messages(e, b) {
    const d = e.disc && e.disc.get(String(b.id)); if (!d) throw new Fail('Conversation introuvable : recharge la liste.', 404);
    const m = await P.discussionMessages(e.s, d, d.numberOfMessagesUnread > 0);
    return { canReply: m.sendAction !== undefined, messages: m.sents.map((x) => ({ id: x.id, html: x.content, date: wall(x.creationDate), from: x.author ? x.author.name : 'Moi', to: x.receiver ? x.receiver.name : '', files: x.files.map(att) })) };
  },
  async reply(e, b) {
    const d = e.disc && e.disc.get(String(b.id)); if (!d) throw new Fail('Conversation introuvable : recharge la liste.', 404);
    const text = typeof b.text === 'string' ? b.text.trim() : ''; if (!text || text.length > 5000) throw new Fail('Message vide ou trop long (5000 caractères maximum).');
    if (!d.messages) await P.discussionMessages(e.s, d, false);
    await P.discussionSendMessage(e.s, d, text, false);
    return { ok: true };
  },
  async menus(e, b) {
    const m = await P.menus(e.s, dateIn(b.date));
    const meal = (x) => x && Object.fromEntries(Object.entries(x).filter(([k]) => k !== 'name').map(([k, v]) => [k, v.map((f) => ({ n: f.name, a: f.allergens.map((y) => y.name), l: f.labels.map((y) => y.name) }))]));
    return { days: m.days.map((d) => ({ date: day(d.date), lunch: meal(d.lunch), dinner: meal(d.dinner) })) };
  },
  async news(e) {
    const n = await P.news(e.s);
    return n.items.filter((x) => x.is === 'information').map((x) => ({ id: x.id, title: x.title || '', cat: x.category ? x.category.name : '', date: day(x.creationDate), start: day(x.startDate), end: day(x.endDate), author: x.author || '', read: x.read, html: x.content || '', files: (x.attachments || []).map(att) }));
  },
};

/* ---------- Cache par session : mêmes données redemandées = réponse immédiate ; appels identiques simultanés = un seul appel à Pronote ----------
   Pronote traite les requêtes d'une session l'une après l'autre (file d'attente de Pawnote) : chaque appel évité raccourcit d'autant les suivants. */
const TTL = { gradebook: 300e3, overview: 90e3, evaluations: 90e3, timetable: 60e3, assignments: 45e3, resources: 120e3, notebook: 120e3, discussions: 20e3, news: 120e3, menus: 600e3 };
const WRITES = { done: ['assignments'], reply: ['discussions', 'messages'] };
const lineOf = (err) => String((err && err.stack) || '').split('\n').slice(1, 4).map((x) => x.trim().replace(/\(?(?:file:\/\/)?\/[^)]*\/(node_modules|relay)\//, '(').slice(0, 120)).join(' | ');
async function cached(e, b, op) {
  const { sid, ...params } = b, key = b.op + JSON.stringify(params), ttl = TTL[b.op] || 0;
  if (WRITES[b.op]) { for (const k of [...e.memo.keys()]) if (WRITES[b.op].some((p) => k.startsWith(p))) e.memo.delete(k); }
  const hit = ttl && e.memo.get(key);
  if (hit && Date.now() - hit.at < (hit.err ? 30e3 : ttl)) { if (hit.err) throw hit.err; return hit.p; }
  const run = (async () => {
    const out = await op(e, b);
    if (JSON.stringify(out).length > MAX_JSON_OUT) throw new Fail('Réponse trop volumineuse', 502);
    return out;
  })();
  if (!ttl) return run;
  const slot = { at: Date.now(), p: run };
  e.memo.set(key, slot);
  try { return await run; }
  catch (err) { // un échec « de format » (TypeError) est mémorisé 30 s : inutile de refaire chaque fois un aller-retour voué à l'échec ; les autres échecs ne sont pas mémorisés
    if (err instanceof TypeError) { slot.err = err; slot.at = Date.now(); } else e.memo.delete(key);
    throw err;
  }
}

/* ---------- Routes ---------- */
const sidOf = (b) => (typeof b.sid === 'string' && /^[\w-]{20,64}$/.test(b.sid) ? b.sid : null);
// La session est désignée par un identifiant aléatoire de 192 bits (impossible à deviner) et n'est utilisable que depuis l'origine autorisée : on ne la lie plus à l'adresse IP.
// Derrière le proxy de Render, l'IP vue par le relais peut changer d'une requête à l'autre (plusieurs nœuds, IPv4/IPv6) : l'ancien contrôle refusait alors des sessions valides, d'où une boucle de reconnexions.
const getSession = (b) => { const sid = sidOf(b), e = sid && sessions.get(sid); if (!e) { console.error('Pronote : session introuvable (relais redémarré, session expirée ou identifiant invalide)'); throw new Fail('Session expirée : reconnecte-toi.', 401, 'expired'); } e.last = Date.now(); return e; };

async function doLogin(b, ip, limited) {
  const mode = b.mode, base = schoolUrl(b.url);
  const kind = b.kind === P.AccountKind.PARENT ? P.AccountKind.PARENT : P.AccountKind.STUDENT;
  if (!['credentials', 'token', 'qr'].includes(mode)) throw new Fail('Méthode de connexion inconnue');
  if (typeof b.deviceUUID !== 'string' || !/^[0-9a-f-]{36}$/i.test(b.deviceUUID)) throw new Fail('Appareil invalide');
  let qr = null, url = base && base.href;
  if (mode === 'qr') {
    const q = b.qr; if (!q || typeof q.jeton !== 'string' || typeof q.login !== 'string' || typeof q.url !== 'string' || q.jeton.length > 2048 || q.login.length > 2048 || !/^\d{4}$/.test(String(b.pin))) throw new Fail('QR code ou code PIN invalide');
    const qu = schoolUrl(q.url); if (!qu) throw new Fail('QR code invalide', 400, 'url');
    qr = { jeton: q.jeton, login: q.login, url: qu.href }; url = qu.href;
  } else {
    if (!base) throw new Fail('Adresse Pronote invalide : elle doit commencer par https:// et être celle de ton établissement.', 400, 'url');
    const u = String(b.username || '');
    if (!u || u.length > 128 || (mode === 'credentials' && (typeof b.password !== 'string' || !b.password || b.password.length > 256)) || (mode === 'token' && (typeof b.token !== 'string' || !b.token || b.token.length > 4096))) throw new Fail('Identifiant ou mot de passe manquant');
    if (limited(base.hostname + '|' + u.toLowerCase(), 'pnuser', 12, 600e3)) throw new Fail('Trop de tentatives pour ce compte : réessaie dans quelques minutes.', 429);
  }
  const mine = [...sessions].filter(([, e]) => e.ip === ip).sort((x, y) => x[1].last - y[1].last);
  while (mine.length >= PER_IP) drop(mine.shift()[0]);
  while (sessions.size >= MAX_SESSIONS) drop(sessions.keys().next().value);
  const fetcher = makeFetcher(), s = P.createSessionHandle(fetcher);
  let r;
  try {
    if (mode === 'credentials') r = await P.loginCredentials(s, { url, kind, username: String(b.username), password: b.password, deviceUUID: b.deviceUUID });
    else if (mode === 'token') r = await P.loginToken(s, { url, kind, username: String(b.username), token: b.token, deviceUUID: b.deviceUUID });
    else r = await P.loginQrCode(s, { deviceUUID: b.deviceUUID, pin: String(b.pin), qr });
  } catch (err) {
    if (err && err.name === 'PageUnavailableError') {
      console.error('Pronote : page de connexion illisible | compte', kind, '|', JSON.stringify(fetcher.last || null));
      if (kind === P.AccountKind.PARENT && mode !== 'qr') {
        // Le plus souvent : l'établissement n'a pas ouvert l'accès mobile (ou aucun espace) aux parents
        try { const i = await P.instance(url, makeFetcher()); if (!i.accounts.some((a) => a.kind === P.AccountKind.PARENT)) throw new Fail('Cet établissement ne propose pas d\'espace Parents sur Pronote.', 400, 'url'); } catch (e2) { if (e2 instanceof Fail) throw e2; }
        throw new Fail('Pronote ne renvoie pas la page de connexion mobile des comptes parents : ton établissement n\'a peut-être pas activé l\'accès mobile pour les parents. Vérifie auprès de la vie scolaire.', 502, 'url');
      }
    }
    throw explain(err);
  }
  const sid = crypto.randomBytes(24).toString('base64url');
  P.startPresenceInterval(s);
  const e = { s, ip, born: Date.now(), last: Date.now(), cache: { _: [] }, disc: null, memo: new Map() };
  sessions.set(sid, e);
  return { sid, refresh: { url: r.url, username: r.username, token: r.token, kind: r.kind }, user: userInfo(e) };
}

// ctx : { pathname, body (JSON déjà lu), ip, limited, reply, res, cors }
async function handle(ctx) {
  const { pathname, body: b, ip, limited, reply } = ctx;
  try {
    if (pathname === '/api/pn/login') {
      if (limited(ip, 'pnlogin', 20, 600e3)) return reply({ error: 'Trop de tentatives de connexion : réessaie dans quelques minutes.' }, 429);
      return reply(await doLogin(b, ip, limited));
    }
    if (limited(ip, 'pn', 300, 60e3)) return reply({ error: 'Trop de requêtes : réessaie dans un instant.' }, 429);
    if (pathname === '/api/pn/instance') {
      const u = schoolUrl(b.url); if (!u) throw new Fail('Adresse Pronote invalide : elle doit commencer par https:// et être celle de ton établissement.', 400, 'url');
      let i; try { i = await P.instance(u.href, makeFetcher()); } catch (err) { throw explain(err.name === 'SyntaxError' ? Object.assign(new Error('x'), { name: 'PageUnavailableError' }) : err); }
      return reply({ name: i.name, accounts: i.accounts.map((a) => a.name), cas: !!i.casURL });
    }
    if (pathname === '/api/pn/geo') {
      const lat = Number(b.lat), lon = Number(b.lon); if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) throw new Fail('Position invalide');
      const l = await P.geolocation({ latitude: lat, longitude: lon }, makeFetcher(['www.index-education.com'])).catch((err) => { throw explain(err); });
      return reply({ schools: l.slice(0, 12).map((x) => ({ name: x.name, url: x.url, postal: x.postalCode, km: Math.round(x.distance / 100) / 10 })) });
    }
    if (pathname === '/api/pn/logout') { const sid = sidOf(b); if (sid) drop(sid); return reply({ ok: true }); }
    if (!['/api/pn/use', '/api/pn/data', '/api/pn/file'].includes(pathname)) return reply({ error: 'introuvable' }, 404);
    const e = getSession(b);
    if (pathname === '/api/pn/use') { const i = Number(b.index); if (!Number.isInteger(i) || i < 0 || i >= e.s.user.resources.length) throw new Fail('Compte inconnu'); P.use(e.s, i); e.disc = null; e.cache = { _: [] }; e.memo.clear(); return reply(userInfo(e)); }
    if (pathname === '/api/pn/data') {
      const op = OPS[b.op]; if (typeof b.op !== 'string' || !Object.hasOwn(OPS, b.op) || !op) throw new Fail('Opération inconnue', 404);
      return reply(await cached(e, b, op));
    }
    if (pathname === '/api/pn/file') {
      if (limited(ip, 'pnfile', 60, 60e3)) return reply({ error: 'Trop de requêtes : réessaie dans un instant.' }, 429);
      const u = schoolUrl(b.url), base = e.s.information.url + '/FichiersExternes/';
      if (!u || !u.href.startsWith(base)) throw new Fail('Fichier refusé', 400);
      const r = await rawRequest(u, { headers: { 'User-Agent': 'Mozilla/5.0 PRONOTE Mobile APP' } }).catch((err) => { throw explain(err); });
      const ct = r.headers.get('content-type') || 'application/octet-stream';
      if (r.status !== 200 || /text\/html|json/i.test(ct)) throw new Fail('Fichier indisponible', 404);
      ctx.res.writeHead(200, { ...ctx.cors, 'Content-Type': ct, 'Content-Length': r.buf.length, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" });
      return ctx.res.end(r.buf);
    }
    return reply({ error: 'introuvable' }, 404);
  } catch (err) {
    let f = explain(err);
    if (f.status === 403 && !f.code && typeof b.op === 'string' && /^Pronote refuse/.test(f.message)) f = new Fail(f.message.replace(/\.$/, '') + ' (' + b.op.slice(0, 30) + ').', 403); // le nom de l'opération aide à comprendre ce qui est refusé
    if (f.status >= 500 || f.code === 'url' || f.code === 'creds') console.error('Pronote :', pathname, typeof b.op === 'string' ? b.op : '', '->', (err && err.name) || 'Error', f.status, err instanceof TypeError ? String(err.message).slice(0, 120) + ' @ ' + lineOf(err) : (err instanceof Fail ? String(err.message).slice(0, 60) : String((err && err.message) || '').slice(0, 60))); // type, message et pile (noms de fonctions) : jamais d'identifiant ni de contenu
    if (f.status === 403 && !f.code && b && typeof b.op === 'string') { const x = sessions.get(sidOf(b)); console.error('Pronote : accès refusé pour', b.op, '| compte', x ? x.s.information.accountKind : '?', '| rang', x ? x.s.user.resources.indexOf(x.s.userResource) : '?'); }
    if (f.code === 'expired') {
      const sid = sidOf(b), x = sid && sessions.get(sid);
      // Diagnostic (aucune donnée personnelle) : quelle opération a provoqué l'expiration, quel âge avait la session, quel type de compte (6 élève, 7 parent) et quel enfant
      if (x) console.error('Pronote : expiration pendant', pathname, typeof b.op === 'string' ? b.op : '', '| session de', Math.round((Date.now() - (x.born || x.last)) / 1e3), 's | compte', x.s.information.accountKind, '| rang', x.s.user.resources.indexOf(x.s.userResource), '| origine', (err && err.name) || 'Error', '@', lineOf(err));
      else console.error('Pronote : session inconnue du relais (redémarré ou expirée) pour', pathname, typeof b.op === 'string' ? b.op : '');
      if (sid) drop(sid);
    }
    return reply({ error: f.message, code: f.code }, f.status);
  }
}

process.on('unhandledRejection', (r) => console.error('Pronote : rejet non géré ->', (r && r.name) || 'Error', String((r && r.message) || '').slice(0, 80)));
module.exports = { handle, _t: { P, fixInstancePage, isPrivateIp, schoolUrl, makeFetcher, sessions, explain, OPS, dateIn, wall, day } };
