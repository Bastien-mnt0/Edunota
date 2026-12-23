'use strict';
/* EDUNOTA · Pronote — interface. Mêmes composants et même identité visuelle que l'environnement École Directe ; données fournies par pronote-api.js. */
(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n, d = 2) => (n == null || !Number.isFinite(n) ? '–' : n.toFixed(d).replace('.', ','));
  const color = (n) => (n == null ? 'var(--mute)' : n >= 14 ? 'var(--good)' : n >= 10 ? 'var(--mid)' : 'var(--bad)');
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => new Date(s.length === 10 ? s + 'T12:00:00' : s);
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const mondayOf = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return addDays(x, -((x.getDay() + 6) % 7)); };
  const nextSchoolDay = (d) => { const x = new Date(d); x.setHours(12, 0, 0, 0); if (x.getDay() === 6) x.setDate(x.getDate() + 2); else if (x.getDay() === 0) x.setDate(x.getDate() + 1); return x; };
  const longDate = (s) => parse(s).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  const shortDate = (s) => parse(s).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  const hhmm = (s) => s.slice(11, 16);
  // Pronote écrit « NOM Prénom » (ou « Prénom NOM ») : le prénom est le premier mot qui n'est pas tout en majuscules ; à défaut, le deuxième mot.
  const firstName = (full) => { const w = String(full || '').trim().split(/\s+/).filter(Boolean); return w.find((x) => x !== x.toUpperCase() || !/\p{L}/u.test(x)) || w[1] || w[0] || ''; };
  const hue = (s) => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const textOf = (html) => new DOMParser().parseFromString(String(html || '').replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|tr|h[1-6])>/gi, '\n'), 'text/html').body.textContent.replace(/\n{3,}/g, '\n\n').trim();
  const inkOn = (bg) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(bg).trim()); if (!m) return '#fff'; const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111' : '#fff'; };
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };

  const KIND = { 1: 'Abs', 2: 'Disp', 3: 'N.Not', 4: 'Inapte', 5: 'N.Rendu', 6: 'Abs', 7: 'N.Rendu', 8: 'Félic.' };
  const gnum = (v) => (v && v.k === 0 && v.p != null ? v.p : null);
  const gtxt = (v) => (!v ? '–' : v.k === 0 ? fmt(v.p) : KIND[v.k] || '–');
  const on20 = (v, of) => (gnum(v) == null ? null : (gnum(v) / (gnum(of) || 20)) * 20);
  const NEED = { notes: 198, dash: 198, competences: 201, edt: 16, messages: 131, devoirs: 88, ressources: 89, infos: 8, menu: 10, viescolaire: 19, bulletin: 13 };
  const TITLES = { bulletin: 'Bulletin', home: 'Accueil', viescolaire: 'Vie scolaire', dash: 'Analyse', notes: 'Notes', competences: 'Compétences', edt: 'Emploi du temps', messages: 'Messagerie', devoirs: 'Cahier de texte', ressources: 'Cours', infos: 'Informations', menu: 'Menu de la cantine' };
  const S = { tab: 'home', m: 'qr', per: {}, sub: 'eval', edtView: matchMedia('(max-width:760px)').matches ? 'day' : 'week', week: 0, dayOff: 0, hwF: 'todo', rw: 0, mw: 0, mf: null, qr: null, gl: [], cl: [], stream: null, scan: null, seq: 0 };
  const U = () => PN.user;
  const has = (code) => { const t = U() && U().tabs; return !t || !t.length || t.includes(code); };
  const NOPE = '<p class="mute">Cette section n\'est pas disponible pour ce compte.</p>';

  /* ---------- Vues, menu, thème, fenêtre ---------- */
  function show(v) { if (v === 'login' && typeof loginInit === 'function') loginInit(); $('#login').classList.toggle('hidden', v !== 'login'); $('#app').classList.toggle('hidden', v !== 'app'); $('#side').classList.toggle('hidden', v !== 'app'); $('#logout').classList.toggle('hidden', v !== 'app'); $('#who').classList.toggle('hidden', v !== 'app'); $('#sport').classList.toggle('hidden', v !== 'app'); if (v !== 'app') { $('#dp').classList.add('hidden'); $('#school').textContent = ''; $('#child').classList.add('hidden'); $('#demoPill').classList.add('hidden'); const b = $('#demoBar'); if (b) b.remove(); camStop(); } }
  const wide = matchMedia('(min-width:761px)');
  const setNav = (open) => { $('#side').classList.toggle('open', open); $('#scrim').classList.toggle('show', open); $('#burger').classList.toggle('on', open); $('#burger').setAttribute('aria-expanded', String(open)); };
  $('#burger').onclick = () => setNav(!$('#side').classList.contains('open'));
  $('#scrim').onclick = () => setNav(false);
  wide.addEventListener('change', () => setNav(false));
  const applyTheme = (t) => { document.documentElement.dataset.theme = t; store.set('ed-theme', t); };
  applyTheme(store.get('ed-theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  $('#theme').onclick = () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  addEventListener('scroll', () => $('.top').classList.toggle('scrolled', scrollY > 4), { passive: true });
  $$('.side button').forEach((b) => (b.title = b.textContent.trim()));
  const modal = $('#modal');
  const openModal = (title, html) => { $('#mtitle').textContent = title; $('#mbody').innerHTML = html; modal.classList.add('show'); };
  const closeModal = () => modal.classList.remove('show');
  modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('.mclose')) closeModal(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  /* ---------- Pièces jointes : aperçu intégré (PDF, images) comme dans l'environnement École Directe, ou téléchargement ---------- */
  const FILES = new Map(), BLOBS = new Map(); let fseq = 0;
  const MIME = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
  const extOf = (n) => ((/\.([a-z0-9]{1,5})$/i.exec(n) || [])[1] || '').toLowerCase();
  const filesHtml = (list) => !list || !list.length ? '' : `<div class="pjs">${list.map((a) => {
    if (a.k === 0) return /^https?:\/\//i.test(a.u) ? `<div class="pj"><span class="pjn">${esc(a.n)}</span><span class="pja"><a class="pjb" href="${esc(a.u)}" target="_blank" rel="noopener noreferrer">Ouvrir le lien</a></span></div>` : '';
    const k = 'f' + ++fseq, e = extOf(a.n); FILES.set(k, a);
    return `<div class="pj"><span class="pjn">${esc(a.n)}${a.role ? ` <span class="tag">${esc(a.role)}</span>` : ''}</span><span class="tag">${esc((e || 'fichier').toUpperCase())}</span><span class="pja">${MIME[e] && !PN.demo ? `<button type="button" class="pjb" data-f="${k}" data-act="view">Aperçu</button>` : ''}<button type="button" class="pjb" data-f="${k}" data-act="dl">Télécharger</button></span><div class="pjm err" role="alert"></div><div class="pjv"></div></div>`;
  }).join('')}</div>`;
  // Le fichier est identifié d'après son contenu (et non l'en-tête, parfois faux) ; il est gardé en mémoire pour ne pas être redemandé.
  async function fileBlob(a) {
    const hit = BLOBS.get(a.u); if (hit) return hit;
    const raw = await PN.file(a), head = String.fromCharCode(...new Uint8Array(await raw.slice(0, 16).arrayBuffer()));
    if (!raw.size) throw new Error('Fichier indisponible');
    const sniff = head.startsWith('%PDF') ? 'pdf' : head.startsWith('\x89PNG') ? 'png' : head.startsWith('\xff\xd8\xff') ? 'jpg' : head.startsWith('GIF8') ? 'gif' : head.startsWith('RIFF') && head.slice(8, 12) === 'WEBP' ? 'webp' : '';
    if (!sniff && /^\s*(<!doctype|<html|<head|<body)/i.test(head)) throw new Error('Fichier indisponible');
    const kind = sniff || extOf(a.n), type = PN.demo ? 'text/plain' : MIME[kind] || 'application/octet-stream';
    const f = { url: URL.createObjectURL(new Blob([raw], { type })), type }; BLOBS.set(a.u, f); return f;
  }
  async function fileAct(btn) {
    const a = FILES.get(btn.dataset.f), box = btn.closest('.pj'), msg = box.querySelector('.pjm'), pv = box.querySelector('.pjv'), label = btn.textContent;
    msg.textContent = '';
    if (btn.dataset.act === 'view' && pv.firstChild) { pv.innerHTML = ''; btn.textContent = 'Aperçu'; return; }
    btn.disabled = true; btn.textContent = 'Chargement…';
    try {
      const f = await fileBlob(a);
      if (btn.dataset.act === 'dl') {
        const l = Object.assign(document.createElement('a'), { href: f.url, download: a.n.replace(/[\\/:*?"<>|]/g, '_'), rel: 'noopener' }); l.style.display = 'none'; document.body.append(l); l.click(); setTimeout(() => l.remove(), 1000); btn.textContent = label;
      } else if (f.type.startsWith('image/')) { pv.innerHTML = `<img src="${f.url}" alt="${esc(a.n)}">`; btn.textContent = 'Masquer'; }
      else if (f.type === 'application/pdf') { pv.innerHTML = `<iframe src="${f.url}" title="${esc(a.n)}"></iframe>`; btn.textContent = 'Masquer'; }
      else { btn.textContent = label; msg.textContent = 'Aperçu non disponible pour ce format : télécharge le fichier.'; }
    } catch (e) { btn.textContent = label; msg.textContent = e.message || 'Fichier indisponible'; }
    btn.disabled = false;
  }

  /* ---------- Outils d'affichage ---------- */
  const view = (html) => { $('#view').innerHTML = html; };
  const periodTabs = (loc, key) => { const p = U().periods[loc]; if (!p || !p.list.length) return ''; const cur = perOf(loc, key); return `<div class="ptabs">${p.list.map((x) => `<button class="ptab" data-pk="${key}" data-p="${esc(x.id)}" aria-pressed="${x.id === cur}">${esc(x.name)}</button>`).join('')}</div>`; };
  const perOf = (loc, key) => { const p = U().periods[loc]; if (!p || !p.list.length) return null; return S.per[key] && p.list.some((x) => x.id === S.per[key]) ? S.per[key] : p.def || p.list[0].id; };
  // Période des notes par défaut : la plus récente déjà commencée qui contient des notes, sinon la précédente.
  async function gradesPeriod() {
    const per = S.per, p = U().periods[198];
    if (per.g || !p || !p.list.length) return perOf(198, 'g');
    const main = p.list.filter((x) => /trimestre|semestre/i.test(x.name)), list = main.length ? main : p.list;
    const today = iso(new Date()), started = list.filter((x) => !x.start || x.start <= today);
    for (let i = started.length - 1; i >= 0; i--) {
      const o = await PN.call('overview', { period: started[i].id });
      if (o.grades.length) return (per.g ||= started[i].id);
    }
    return (per.g ||= list[0].id);
  }
  const kpi = (t, v, s) => `<div class="kpi"><small>${t}</small><b>${v}</b><small>${s || ''}</small></div>`;
  const delta = (v) => `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(v))}</span>`;
  const weekNav = (label, id) => `<div class="nav2"><b>${label}</b><span><button id="${id}t">Aujourd'hui</button><button id="${id}p" aria-label="Semaine précédente">‹</button><button id="${id}n" aria-label="Semaine suivante">›</button></span></div>`;
  const wire = (id, set, redo) => { $(`#${id}t`).onclick = () => { set(0, true); redo(); }; $(`#${id}p`).onclick = () => { set(-1); redo(); }; $(`#${id}n`).onclick = () => { set(1); redo(); }; };
  let gid = 0;
  /* ---------- Estimations (mêmes calculs que l'analyse École Directe) ---------- */
  const clamp20 = (v) => Math.max(0, Math.min(20, v));
  const usable = (g) => gnum(g.v) != null && !g.opt && !g.bonus;
  const wOf = (g) => (g.coef == null ? 1 : g.coef);
  function subAvg(gs) { let w = 0, t = 0; for (const g of gs) { if (!usable(g)) continue; w += wOf(g); t += on20(g.v, g.of) * wOf(g); } return w ? t / w : null; }
  function genAvg(grades) { const by = {}; grades.forEach((g) => (by[g.sid] ||= []).push(g)); const a = Object.values(by).map(subAvg).filter((v) => v != null); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
  const lastN = (gs, k) => gs.filter(usable).sort((a, b) => a.date.localeCompare(b.date)).slice(-k).map((g) => on20(g.v, g.of));
  const dateList = (gs) => [...new Set(gs.filter(usable).map((g) => g.date))].sort();
  const seriesOf = (gs, f) => dateList(gs).map((d) => f(gs.filter((g) => g.date <= d))).filter((v) => v != null);
  // La moyenne officielle de Pronote reste la référence : l'estimation est simplement décalée pour la rejoindre.
  const calib = (official, est) => (official != null && est != null && Math.abs(official - est) < 3 ? official - est : 0);
  const evoSeries = (o) => { const s = seriesOf(o.grades, genAvg), off = calib(gnum(o.avg), s.length ? s[s.length - 1] : null); return s.map((v) => clamp20(v + off)); };
  function chart(pts, pred = [], o = {}) {
    if (!pts.length) return '<p class="mute">Pas assez de notes.</p>';
    const small = !!o.small, W = small ? 220 : 720, H = small ? 64 : 240, P = small ? { l: 4, r: 4, t: 6, b: 6 } : { l: 8, r: 60, t: 14, b: 22 };
    const all = pts.concat(pred), n = all.length;
    let lo = Math.min(...all), hi = Math.max(...all); const gap = (hi - lo || 1) * 0.2;
    lo = Math.max(0, lo - gap); hi = Math.min(20, hi + gap); if (hi - lo < 1) { const mid = (lo + hi) / 2; lo = Math.max(0, mid - 0.5); hi = lo + 1; if (hi > 20) { hi = 20; lo = 19; } }
    const X = (i) => P.l + (n < 2 ? (W - P.l - P.r) / 2 : (i / (n - 1)) * (W - P.l - P.r)), Y = (v) => P.t + (1 - (v - lo) / (hi - lo)) * (H - P.t - P.b);
    const last = pts.length - 1, c = pts[last] >= pts[0] ? 'var(--good)' : 'var(--bad)', id = 'g' + ++gid, mono = 'font-family="ui-monospace,monospace"';
    const line = pts.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
    let grid = '';
    if (!small) for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4, y = Y(v).toFixed(1); grid += `<line x1="${P.l}" x2="${W - P.r}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="${W - P.r + 6}" y="${+y + 4}" fill="var(--mute)" font-size="11" ${mono}>${fmt(v, 1)}</text>`; }
    const dots = small ? '' : pts.map((v, i) => `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3.5" fill="${i === 0 || v >= pts[i - 1] ? 'var(--good)' : 'var(--bad)'}"/>`).join('');
    const pl = pred.length ? `<polyline points="${[pts[last], ...pred].map((v, i) => `${X(last + i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2" stroke-dasharray="5 4"/><circle cx="${X(n - 1).toFixed(1)}" cy="${Y(pred[pred.length - 1]).toFixed(1)}" r="4" fill="var(--accent)"/>` : '';
    const ly = Y(pts[last]), py0 = pred.length ? Y(pred[pred.length - 1]) : 0, py = Math.abs(py0 - ly) < 22 ? ly + (py0 >= ly ? 22 : -22) : py0;
    const tag = (y, col, v) => `<rect x="${W - P.r + 2}" y="${(y - 10).toFixed(1)}" width="54" height="20" rx="4" fill="${col}"/><text x="${W - P.r + 29}" y="${(y + 4).toFixed(1)}" text-anchor="middle" fill="#0b0e11" font-size="11" font-weight="700" ${mono}>${fmt(v)}</text>`;
    const tags = small ? '' : tag(ly, c, pts[last]) + (pred.length ? tag(py, 'var(--accent)', pred[pred.length - 1]) : '');
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || 'Évolution')}"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:${c};stop-opacity:.3"/><stop offset="1" style="stop-color:${c};stop-opacity:0"/></linearGradient></defs>${grid}<polygon points="${X(0).toFixed(1)},${H - P.b} ${line} ${X(last).toFixed(1)},${H - P.b}" fill="url(#${id})"/><polyline points="${line}" fill="none" stroke="${c}" stroke-width="${small ? 1.8 : 2.4}" stroke-linejoin="round" stroke-linecap="round"/>${dots}${pl}${tags}</svg>`;
  }
  function bars(items) {
    const W = 720, n = items.length, step = (W - 70) / n, bw = Math.min(90, step - 28), Y = (v) => 150 - (v / 20) * 130, mono = 'font-family="ui-monospace,monospace"';
    const grid = [0, 5, 10, 15, 20].map((v) => `<line x1="40" x2="${W}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)" stroke-dasharray="3 4"/><text x="34" y="${Y(v) + 4}" text-anchor="end" fill="var(--mute)" font-size="11" ${mono}>${v}</text>`).join('');
    const b = items.map((it, i) => {
      const x = 50 + (i + 0.5) * step, col = !i ? 'var(--accent)' : it.v >= items[i - 1].v ? 'var(--good)' : 'var(--bad)';
      return `<rect x="${x - bw / 2}" y="${Y(it.v)}" width="${bw}" height="${150 - Y(it.v)}" rx="4" fill="${col}" opacity=".85"/><text x="${x}" y="${Y(it.v) - 6}" text-anchor="middle" fill="var(--ink)" font-size="13" font-weight="700" ${mono}>${fmt(it.v)}</text><text x="${x}" y="170" text-anchor="middle" fill="var(--mute)" font-size="12">${esc(it.label)}</text>` +
        (it.cls != null ? `<line x1="${x - bw / 2 - 8}" x2="${x + bw / 2 + 8}" y1="${Y(it.cls)}" y2="${Y(it.cls)}" stroke="var(--ink)" stroke-width="2" stroke-dasharray="4 3"/>` : '');
    }).join('');
    return `<svg viewBox="0 0 ${W} 186" role="img" aria-label="Moyenne par période">${grid}${b}</svg>`;
  }

  /* ---------- Accueil ---------- */
  async function loadHome() {
    // Affichage progressif : la page apparaît tout de suite et chaque bloc se remplit dès que sa réponse arrive (Pronote traite les appels un par un).
    const my = S.seq, today = new Date(), day = nextSchoolDay(today), dk = iso(day), isToday = dk === iso(today), tk = iso(today);
    const R = {}, wait = skel();
    view(`<div class="hello hflex"><div><h2>Bonjour ${esc(firstName(U().name))}</h2><div class="mute">${esc(longDate(tk))}</div>${isParent() && child() ? `<div class="mute">Suivi de <b>${esc(child().name)}</b>${child().cls ? ' · ' + esc(child().cls) : ''}</div>` : ''}</div>${PN.demo ? '' : '<div class="hshare"><button type="button" id="share" class="share" aria-label="Inviter un ami" title="Inviter un ami"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></svg><span>Inviter un ami</span></button><span id="shareMsg" class="mute" role="status"></span></div>'}</div>
      <div class="kpis" id="hk"></div>
      <div class="hgrid">
        <div class="panel"><h3>${isToday ? "Aujourd'hui" : 'Prochain jour de cours : ' + esc(longDate(dk))}</h3><div id="hc">${wait}</div>${has(16) ? '<button class="link" data-go="edt">Emploi du temps →</button>' : ''}</div>
        <div class="panel"><h3>À faire</h3><div id="hw">${wait}</div>${has(88) ? '<button class="link" data-go="devoirs">Cahier de texte →</button>' : ''}</div>
        <div class="panel"><h3>Dernières notes</h3><div id="hl">${wait}</div>${has(198) ? '<button class="link" data-go="notes">Toutes les notes →</button>' : ''}</div>
        <div class="panel"><h3>Messagerie<span id="hu"></span></h3><div id="hm">${wait}</div>${has(131) ? '<button class="link" data-go="messages">Messagerie →</button>' : ''}</div>
        <div class="panel"><h3>Informations</h3><div id="hn">${wait}</div>${has(8) ? '<button class="link" data-go="infos">Informations →</button>' : ''}</div>
        <div class="panel"><h3>Évolution de la moyenne</h3><div id="he">${wait}</div>${has(198) ? '<button class="link" data-go="dash">Analyse et prévisions →</button>' : ''}</div>
      </div>`);
    wxMount('home');
    const off = (r, t) => (r.off ? '' : `<p class="mute">${t} indisponible.</p>`), put = (id, html) => { if (my === S.seq && S.tab === 'home' && $('#' + id)) $('#' + id).innerHTML = html; };
    const paint = {
      k() {
        const o = R.ov && R.ov.ok ? R.ov.v : null, g = o && o.avg && o.avg.k === 0 ? o.avg.p : null, cls = o && o.cls && o.cls.k === 0 ? o.cls.p : null, hw = R.hw, tt = R.tt;
        const tasks = hw && hw.ok ? hw.v.filter((a) => !a.done) : [];
        const test = tt && tt.ok ? tt.v.classes.filter((c) => c.test && c.end > new Date().toISOString().slice(0, 16)).sort((a, b) => a.start.localeCompare(b.start))[0] : null;
        put('hk', kpi('Moyenne générale', R.ov ? `<span style="color:${color(g)}">${fmt(g)}</span>` : '…', g != null && cls != null ? delta(g - cls) + ' vs classe' : '')
          + kpi('Classe', R.ov ? fmt(cls) : '…', '') + kpi('Devoirs à faire', hw ? (hw.ok ? tasks.length : '–') : '…', hw && hw.ok ? (tasks.length ? 'à venir' : 'Aucun devoir') : '')
          + kpi('Prochain contrôle', tt ? (test ? esc(test.subject) : '–') : '…', tt ? (test ? esc(longDate(test.start)) : 'Aucun contrôle signalé') : ''));
      },
      tt() {
        const tt = R.tt, courses = tt.ok ? tt.v.classes.filter((c) => c.start.slice(0, 10) === dk) : []; S.cl = courses;
        put('hc', courses.map((c, i) => `<div class="hc ${c.canceled ? 'off' : ''} ${stCls(c)}" role="button" tabindex="0" data-c="${i}" style="border-left-color:${c.canceled ? 'var(--mute)' : inkOn(c.color) === '#fff' && c.color ? esc(c.color) : 'var(--accent)'}"><span class="num">${esc(hhmm(c.start))} - ${esc(hhmm(c.end))}</span><span><b>${esc(c.subject)}</b>${tagOf(c)}<br><span class="mute">${esc(c.teachers.join(', '))}${c.rooms.length ? ' · ' + esc(c.rooms.join(', ')) : ''}${c.notes ? '<br>' + esc(c.notes) : ''}</span></span></div>`).join('') || (tt.ok ? '<p class="mute">Aucun cours.</p>' : off(tt, 'Emploi du temps')));
      },
      hw() {
        const hw = R.hw, tasks = hw.ok ? hw.v.filter((a) => !a.done).sort((a, b) => a.due.localeCompare(b.due)) : [];
        put('hw', tasks.slice(0, 5).map((a) => `<div class="hrow"><span><b>${esc(a.subject)}</b><br><span class="mute">pour ${esc(longDate(a.due))} · ${esc(short(textOf(a.desc), 70))}</span></span></div>`).join('') || (hw.ok ? '<p>Aucun devoir à venir.</p>' : off(hw, 'Cahier de texte')));
      },
      ov() {
        const ov = R.ov, o = ov.ok ? ov.v : null;
        S.gl = o ? o.grades.slice().sort((a, b) => b.date.localeCompare(a.date)).filter((x) => gnum(x.v) != null).slice(0, 5) : [];
        put('hl', S.gl.map((x, i) => `<div class="hrow" role="button" tabindex="0" data-n="${i}" data-src="home" style="cursor:pointer"><span><b>${esc(x.subject)}</b><br><span class="mute">${esc(x.comment)} · ${esc(longDate(x.date))}</span></span><span class="num" style="color:${color(on20(x.v, x.of))}">${fmt(x.v.p)}/${fmt(gnum(x.of) || 20, 0)}</span></div>`).join('') || (ov.ok ? '<p class="mute">Aucune note pour l\'instant.</p>' : off(ov, 'Notes')));
        put('he', o ? chart(evoSeries(o), [], { label: 'Évolution de la moyenne' }) : off(ov, 'Notes'));
      },
      ms() {
        const ms = R.ms, unread = ms.ok ? ms.v.items.reduce((n, x) => n + (x.unread || 0), 0) : 0;
        put('hu', unread ? ` <span class="tag">${unread} non lu${unread > 1 ? 's' : ''}</span>` : '');
        put('hm', ms.ok ? ms.v.items.slice(0, 5).map((x) => `<div class="hrow"><span><b>${esc(x.subject)}</b>${x.unread ? '<span class="tag">non lu</span>' : ''}<br><span class="mute">${esc(x.from)} · ${esc(longDate(x.date))}</span></span></div>`).join('') || '<p class="mute">Aucun message.</p>' : off(ms, 'Messagerie'));
      },
      nw() {
        const nw = R.nw;
        put('hn', nw.ok ? nw.v.filter((x) => !x.end || x.end >= tk).slice(0, 3).map((x) => `<div class="hrow"><span><b>${esc(x.title)}</b>${x.read ? '' : '<span class="tag">nouveau</span>'}<br><span class="mute">${esc(x.author)} · ${esc(longDate(x.date))}</span></span></div>`).join('') || '<p class="mute">Aucune information.</p>' : off(nw, 'Informations'));
      },
    };
    const ask = (key, code, fn, parts) => {
      if (!has(code)) { R[key] = { ok: false, off: true }; parts.forEach((p) => paint[p]()); return Promise.resolve(); }
      return fn().then((v) => ({ ok: true, v }), () => ({ ok: false })).then((r) => { R[key] = r; parts.forEach((p) => paint[p]()); });
    };
    paint.k();
    // Ordre de priorité : ce qui est affiché en haut d'abord (Pronote répond dans l'ordre de la file).
    await Promise.all([
      ask('tt', 16, () => PN.call('timetable', { date: iso(mondayOf(day)) }), ['tt', 'k']),
      ask('hw', 88, () => PN.call('assignments', { from: tk, to: iso(addDays(today, 21)) }), ['hw', 'k']),
      ask('ov', 198, () => gradesPeriod().then((id) => PN.call('overview', { period: id })), ['ov', 'k']),
      ask('ms', 131, () => PN.call('discussions', {}, 20e3), ['ms']),
      ask('nw', 8, () => PN.call('news'), ['nw']),
    ]);
  }
  const short = (t, n) => (t.length > n ? t.slice(0, n) + '…' : t);
  const stCls = (c) => (c.canceled ? '' : /d[ée]plac/i.test(c.status) ? 'st-deplace' : /remplac|modifi|chang/i.test(c.status) ? 'st-remplace' : '');
  const tagOf = (c) => (c.canceled ? '<span class="tag tag-c">annulé</span>' : c.status ? `<span class="tag">${esc(c.status)}</span>` : '') + (c.test ? '<span class="tag tag-c">contrôle</span>' : '') + (c.exempted ? '<span class="tag">dispensé</span>' : '');

  /* ---------- Notes ---------- */
  const evHtml = (x, i, src) => { const n = gnum(x.v) != null, recent = (Date.now() - parse(x.date)) / 864e5 < 7; return `<span class="ev ${recent ? 'new' : ''} ${n ? '' : 'ns'}" role="button" tabindex="0" data-n="${i}" data-src="${src}" title="Détail de l'évaluation">${esc(gtxt(x.v))}${(gnum(x.of) || 20) !== 20 ? `<sub> /${esc(fmt(gnum(x.of), 0))}</sub>` : ''}${(x.coef || 1) !== 1 ? `<sup> (${esc(String(x.coef).replace('.', ','))})</sup>` : ''}</span>`; };
  async function loadNotes() {
    const pid = await gradesPeriod(); if (!pid) return view(NOPE);
    const o = await PN.call('overview', { period: pid }); S.ov = o; S.gl = o.grades;
    const by = {}; o.grades.forEach((x, i) => (by[x.sid] ||= []).push(i));
    const subs = o.subjects.slice(); o.grades.forEach((x) => { if (!subs.some((s) => s.id === x.sid)) subs.push({ id: x.sid, name: x.subject, me: null, cls: null }); });
    const rows = subs.map((s) => `<tr><td class="disc"><b>${esc(s.name)}</b></td><td class="c-coef">${s.cls ? esc(gtxt(s.cls)) : ''}</td><td class="c-avg">${s.me ? esc(gtxt(s.me)) : ''}<small class="cf">${s.cls ? 'Classe ' + esc(gtxt(s.cls)) : ''}</small></td><td class="c-ev">${(by[s.id] || []).map((i) => evHtml(o.grades[i], i, 'notes')).join('')}</td><td class="c-x"></td></tr>`).join('');
    const bx = (v, c) => `<div class="bx">${v ? esc(gtxt(v)) + (gnum(v) != null ? ' / 20' : '') : ''}${c ? `<small>Classe ${esc(gtxt(c))}</small>` : ''}</div>`;
    const moy = `<div class="mrow head"><span>Moyenne générale</span>${bx(o.avg, o.cls)}</div>` + subs.map((s) => `<div class="mrow">${bx(s.me, s.cls)}<span><b>${esc(s.name)}</b>${s.min || s.max ? `<i>Classe : min ${esc(gtxt(s.min))} · max ${esc(gtxt(s.max))}</i>` : ''}</span></div>`).join('');
    S.testSubs = subs.map((x) => ({ id: x.id, name: x.name }));
    const subOpts = S.testSubs.map((x, i) => `<option value="${i}">${esc(x.name)}</option>`).join('');
    const sf = S.sub === 'moy';
    view(`<div class="subtabs"><button data-s="eval" aria-pressed="${!sf}">Évaluations</button><button data-s="moy" aria-pressed="${sf}">Moyennes</button></div>${periodTabs(198, 'g')}
      <div class="card" style="margin-top:10px">${sf ? moy : `<div class="wrap"><table><thead><tr><th>Disciplines</th><th>Classe</th><th>Moyennes</th><th>Évaluations</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5" class="mute">Aucune note sur cette période.</td></tr>'}
        <tr class="gen"><td class="r gl" colspan="2">Moyenne générale</td><td class="c-avg">${o.avg ? esc(gtxt(o.avg)) : '–'}</td><td colspan="2" class="mute note" style="font-weight:400">${o.cls ? 'Moyenne de la classe : ' + esc(gtxt(o.cls)) + ' · ' : ''}calculée par Pronote · notes soulignées = récentes</td></tr></tbody></table></div>
        <div class="tools"><section class="tool" id="testnote"><h3>Test de note</h3><p class="th">Et si j'avais cette note ?</p><div class="f"><span>Matière</span><select id="tsub" aria-label="Matière">${subOpts}</select></div><div class="frow"><label class="f">Note<input id="tval" type="number" inputmode="decimal" min="0" step="0.25" placeholder="15"></label><label class="f">Sur<input id="ton" type="number" inputmode="decimal" min="1" value="20"></label><label class="f">Coef<input id="tcoef" type="number" inputmode="decimal" min="0.25" step="0.25" value="1"></label></div><div class="res" id="tres" role="status" data-hint="Entre une note pour voir l'effet sur tes moyennes"></div></section><section class="tool" id="goalnote"><h3>Objectif de moyenne</h3><p class="th">Quelle note pour atteindre ma moyenne ?</p><div class="f"><span>Matière</span><select id="gsub" aria-label="Matière">${subOpts}</select></div><div class="frow"><label class="f">Objectif<input id="gval" type="number" inputmode="decimal" min="0" max="20" step="0.25" placeholder="14"></label><label class="f">Nb d'éval.<input id="gnb" type="number" inputmode="numeric" min="1" max="20" step="1" value="1"></label><label class="f">Coef<input id="gcoef" type="number" inputmode="decimal" min="0.25" step="0.25" value="1"></label></div><div class="res" id="gres" role="status" data-hint="Entre ta moyenne visée pour voir la note à avoir"></div></section></div>
        <p class="mute" style="margin:14px 0 4px"><b>Légende</b> · note <sup>(x)</sup> : coefficient · note <sub>/X</sub> : note sur X · gris : non comptabilisée (absence, dispense…)</p>`}</div>`);
    $$('.subtabs button').forEach((b) => (b.onclick = () => { S.sub = b.dataset.s; loadNotes().catch(fail); }));
    enhanceSelect($('#tsub')); enhanceSelect($('#gsub'));
  }
  // Test de note : effet d'une note hypothétique sur la matière et sur la moyenne générale (décalage appliqué aux moyennes officielles)
  function testNote() {
    const out = $('#tres'); if (!out) return; out.innerHTML = ''; out.dataset.s = '';
    const o = S.ov, s = S.testSubs && S.testSubs[+$('#tsub').value], x = parseFloat(String($('#tval').value).replace(',', '.'));
    if (!o || !s || !Number.isFinite(x)) return;
    const of = parseFloat($('#ton').value) || 20, cf = parseFloat(String($('#tcoef').value).replace(',', '.')), hyp = { sid: s.id, subject: s.name, date: '9999', v: { k: 0, p: x }, of: { k: 0, p: of }, coef: Number.isFinite(cf) && cf > 0 ? cf : 1, opt: false };
    const mine = o.grades.filter((g) => g.sid === s.id), a0 = subAvg(mine), a1 = subAvg([...mine, hyp]), g0 = genAvg(o.grades), g1 = genAvg(o.grades.concat(hyp));
    const off = o.subjects.find((z) => z.id === s.id), so = off ? gnum(off.me) : null, og = gnum(o.avg);
    const sa0 = so != null ? so : a0, sa1 = a0 == null ? a1 : sa0 + (a1 - a0), ga0 = og != null ? og : g0, ga1 = g0 == null ? g1 : ga0 + (g1 - g0);
    const dl = (v, w) => (w == null || v == null ? '' : ` <small class="${v >= w ? 'up' : 'dn'}">${v >= w ? '▲ +' : '▼ −'}${fmt(Math.abs(v - w))}</small>`);
    out.innerHTML = `<div><span>${esc(s.name)}</span><b>${fmt(sa1)}</b>${dl(sa1, sa0)}</div><div><span>Moyenne générale</span><b>${fmt(ga1)}</b>${dl(ga1, ga0)}</div>`;
    out.dataset.s = ga0 == null || ga1 >= ga0 ? 'ok' : 'bad';
  }
  // Objectif de moyenne : quelle note faut-il avoir (en moyenne) aux n prochaines évaluations pour atteindre la moyenne souhaitée dans la matière ?
  function goalNote() {
    const out = $('#gres'); if (!out) return;
    const o = S.ov, s = S.testSubs && S.testSubs[+$('#gsub').value], T = parseFloat(String($('#gval').value).replace(',', '.')), n = Math.floor(parseFloat($('#gnb').value) || 0), k = parseFloat(String($('#gcoef').value).replace(',', '.')) || 1;
    out.innerHTML = ''; out.dataset.s = '';
    if (!o || !s || !Number.isFinite(T) || n < 1) return;
    let S0 = 0, C0 = 0;
    for (const g of o.grades.filter((g) => g.sid === s.id)) { if (!usable(g)) continue; S0 += on20(g.v, g.of) * wOf(g); C0 += wOf(g); }
    const W = n * k, need = (T * (C0 + W) - S0) / W; // note sur 20 à avoir à chaque évaluation
    const cur = C0 ? `Moyenne actuelle : ${fmt(S0 / C0)}` : 'Aucune note pour l\'instant', plural = n > 1 ? 's' : '';
    if (need > 20 + 1e-9) { out.innerHTML = `<div class="big">Objectif impossible</div><div class="sub">Même avec 20/20 à ${n} évaluation${plural}, tu plafonnes à ${fmt((S0 + 20 * W) / (C0 + W))}. ${cur}.</div>`; out.dataset.s = 'bad'; return; }
    if (need <= 0) { out.innerHTML = `<div class="big">Déjà atteint</div><div class="sub">Même avec 0/20, tu restes à ${fmt(S0 / (C0 + W))} ou plus. ${cur}.</div>`; out.dataset.s = 'ok'; return; }
    const alt = n > 1 ? `<div class="sub">ou ${n - 1} × 20/20 puis ${fmt(Math.max(0, (T * (C0 + W) - S0 - 20 * k * (n - 1)) / k))}/20</div>` : '';
    out.innerHTML = `<div class="big">${fmt(need)} <small>/ 20</small></div><div class="sub">à chacune des ${n} évaluation${plural} · ${cur}</div>${alt}`;
    out.dataset.s = need > 16 ? 'mid' : 'ok';
  }
  // Liste déroulante au style de l'application (remplace le menu natif des outils de la page Notes)
  function enhanceSelect(sel) {
    if (!sel || sel.dataset.cd) return;
    sel.dataset.cd = '1'; sel.style.display = 'none';
    const wrap = document.createElement('span'); wrap.className = 'cdd';
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'cdd-b'; btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
    const ul = document.createElement('ul'); ul.className = 'cdd-l'; ul.setAttribute('role', 'listbox'); ul.hidden = true;
    const label = () => { btn.textContent = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].textContent : ''; };
    const close = () => { ul.hidden = true; btn.setAttribute('aria-expanded', 'false'); wrap.classList.remove('open'); };
    const open = () => {
      ul.hidden = false; btn.setAttribute('aria-expanded', 'true'); wrap.classList.add('open');
      const cur = ul.querySelector('[aria-selected="true"]'); if (cur) ul.scrollTop = Math.max(0, cur.offsetTop - ul.clientHeight / 2);
    };
    [...sel.options].forEach((o, i) => {
      const li = document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = o.textContent; li.dataset.i = i;
      li.setAttribute('aria-selected', String(i === sel.selectedIndex));
      li.onclick = () => {
        sel.selectedIndex = i; ul.querySelectorAll('li').forEach((x) => x.setAttribute('aria-selected', String(x === li)));
        label(); close(); sel.dispatchEvent(new Event('input', { bubbles: true })); btn.focus();
      };
      ul.appendChild(li);
    });
    btn.onclick = () => (ul.hidden ? open() : close());
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { close(); btn.focus(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault(); const n = sel.options.length;
      const i = Math.min(n - 1, Math.max(0, sel.selectedIndex + (e.key === 'ArrowDown' ? 1 : -1)));
      if (i !== sel.selectedIndex) ul.children[i].click(), open();
    });
    document.addEventListener('pointerdown', (e) => { if (!wrap.isConnected) return; if (!wrap.contains(e.target)) close(); });
    label(); wrap.append(btn, ul); sel.after(wrap);
  }
  document.addEventListener('input', (e) => { if (e.target.closest('#testnote')) testNote(); if (e.target.closest('#goalnote')) goalNote(); });

  function gradeModal(x) {
    const st = (l, v) => (v && gnum(v) != null ? `<tr><td>${l}</td><td class="num">${fmt(gnum(v))}</td></tr>` : '');
    openModal(`${x.subject} — ${x.comment || 'Évaluation'}`, `<p class="mute">${esc(longDate(x.date))}</p><table><tbody><tr><td>Note</td><td class="num" style="color:${color(on20(x.v, x.of))}">${esc(gtxt(x.v))}${gnum(x.v) != null ? ' / ' + fmt(gnum(x.of) || 20, 0) : ''}</td></tr><tr><td>Coefficient</td><td class="num">${esc(String(x.coef).replace('.', ','))}</td></tr>${st('Moyenne de la classe', x.avg)}${st('Note la plus basse', x.min)}${st('Note la plus haute', x.max)}</tbody></table>${x.bonus ? '<p class="mute">Note bonus.</p>' : ''}${x.opt ? '<p class="mute">Note facultative.</p>' : ''}${x.note ? `<p>${esc(x.note)}</p>` : ''}${filesHtml(x.files)}`);
  }

  /* ---------- Analyse (courbes, prévisions) : même principe que l'environnement École Directe ---------- */
  async function loadDash() {
    const pid = await gradesPeriod(); if (!pid) return view(NOPE);
    const list = (U().periods[198].list || []).filter((p) => !/ann[ée]e/i.test(p.name)), cache = new Map();
    const get = (id) => { if (!cache.has(id)) cache.set(id, PN.call('overview', { period: id })); return cache.get(id); };
    const o = await get(pid); S.ov = o;
    const items = (await Promise.all(list.map((p) => get(p.id).then((x) => ({ label: p.name, v: gnum(x.avg), cls: gnum(x.cls) })).catch(() => null)))).filter((it) => it && it.v != null);
    S.dd = { o, items }; renderDash();
  }
  function renderDash() {
    const { o, items } = S.dd; S.dN ??= 3; S.dScen ??= 'trend';
    const names = new Map(o.subjects.map((s) => [s.id, s]));
    const by = {}; o.grades.forEach((g) => (by[g.sid] ||= { id: g.sid, name: g.subject, grades: [] }).grades.push(g));
    const subs = Object.values(by).map((x) => { const off = names.get(x.id), a = subAvg(x.grades), me = off ? gnum(off.me) : null; return { ...x, est: a, avg: me != null ? me : a, cls: off ? gnum(off.cls) : null }; });
    const val = (x) => { const l = lastN(x.grades, 3), tr = l.length ? l.reduce((t, v) => t + v, 0) / l.length : null, b = S.dScen === 'stable' ? x.est : tr; return b == null ? null : clamp20(b + (S.dScen === 'high' ? 2 : S.dScen === 'low' ? -2 : 0)); };
    const hyp = (x, k) => { const v = val(x); return v == null ? [] : Array.from({ length: k }, () => ({ sid: x.id, subject: x.name, date: '9999', v: { k: 0, p: v }, of: { k: 0, p: 20 }, coef: 1, opt: false })); };
    const og = gnum(o.avg), c = gnum(o.cls), raw = seriesOf(o.grades, genAvg), off = calib(og, raw.length ? raw[raw.length - 1] : null);
    const gser = raw.map((v) => clamp20(v + off));
    const gpred = gser.length ? Array.from({ length: S.dN }, (_, i) => genAvg(o.grades.concat(subs.flatMap((x) => hyp(x, i + 1))))).filter((v) => v != null).map((v) => clamp20(v + off)) : [];
    const g = og != null ? og : gser.length ? gser[gser.length - 1] : null, gp = gpred.length ? gpred[gpred.length - 1] : null;
    const dlt = (v) => `<span class="${v >= 0 ? 'up' : 'dn'}">${v >= 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(v))}</span>`;
    const ranked = subs.filter((x) => x.avg != null).sort((a, b) => b.avg - a.avg);
    const cards = subs.slice().sort((a, b) => a.name.localeCompare(b.name)).map((x) => {
      const raws = seriesOf(x.grades, subAvg), so = calib(x.avg, raws.length ? raws[raws.length - 1] : null), ser = raws.map((v) => clamp20(v + so));
      if (!ser.length) return '';
      const pr = Array.from({ length: S.dN }, (_, i) => subAvg([...x.grades, ...hyp(x, i + 1)])).filter((v) => v != null).map((v) => clamp20(v + so));
      const cur = x.avg != null ? x.avg : ser[ser.length - 1], d = ser.length > 1 ? ser[ser.length - 1] - ser[ser.length - 2] : 0, end = pr.length ? pr[pr.length - 1] : null;
      return `<div class="scard"><header><div><b title="${esc(x.name)}">${esc(x.name)}</b><div class="v" style="color:${color(cur)}">${fmt(cur)}</div></div><span class="chip ${d >= 0 ? 'up' : 'dn'}">${d >= 0 ? '▲ +' : '▼ −'}${fmt(Math.abs(d))}</span></header>${chart(ser, pr, { small: true, label: x.name })}<div class="mute">${x.cls != null ? `Classe : ${fmt(x.cls)} · ` : ''}Prévision : <b class="num ${end != null && end >= cur ? 'up' : 'dn'}">${fmt(end)}</b></div></div>`;
    }).join('');
    const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    view(`${periodTabs(198, 'g')}
      <div class="kpis">${kpi('Moyenne générale', `<span style="color:${color(g)}">${fmt(g)}</span>`, gser.length > 1 ? dlt(gser[gser.length - 1] - gser[gser.length - 2]) + ' dernière note' : '')}
        ${kpi('Prévision', `<span class="${gp != null && gser.length && gp >= gser[gser.length - 1] ? 'up' : 'dn'}">${fmt(gp)}</span>`, gp != null && gser.length ? dlt(gp - gser[gser.length - 1]) + ` après ${S.dN} notes/matière` : '')}
        ${kpi('Classe', fmt(c), g != null && c != null ? dlt(g - c) + ' vs classe' : '')}
        ${kpi('Meilleure matière', ranked.length ? fmt(ranked[0].avg) : '–', ranked.length ? esc(ranked[0].name) : '')}
        ${kpi('À surveiller', ranked.length ? fmt(ranked[ranked.length - 1].avg) : '–', ranked.length ? esc(ranked[ranked.length - 1].name) : '')}</div>
      <div class="panel"><h3>Évolution de la moyenne générale</h3>${chart(gser, gpred, { label: 'Moyenne générale' })}<div class="mute"><span class="up">●</span> hausse · <span class="dn">●</span> baisse · <span style="color:var(--accent)">╌╌</span> prévision</div></div>
      <div class="panel"><h3>Moyenne par période</h3>${items.length ? bars(items) : '<p class="mute">Pas encore de notes.</p>'}<div class="mute">Barre verte/rouge : progression par rapport à la période précédente · trait pointillé : moyenne de la classe</div></div>
      <div class="panel mute">Pronote ne donne pas accès aux années précédentes : les prévisions reposent sur ta tendance actuelle.</div>
      <div class="panel ctrl"><b>Prévision</b> ${sel('dN', [[1, '1 note'], [3, '3 notes'], [5, '5 notes'], [10, '10 notes']], S.dN)} de plus par matière · modèle de calcul : ${sel('dScen', [['trend', 'Moyenne de tes 3 dernières notes'], ['stable', 'Moyenne actuelle'], ['high', 'Ta moyenne + 2 points'], ['low', 'Ta moyenne − 2 points']], S.dScen)}</div>
      <h3 style="margin-top:18px">Évolution par matière</h3><div class="sgrid">${cards}</div>
      <p class="mute">Estimation indicative, calée sur les moyennes officielles de Pronote : elle suppose que tes prochaines notes (coef 1) auront la valeur du scénario choisi ; elle ne prédit pas tes vrais résultats.</p>`);
    $('#dN').onchange = (e) => { S.dN = +e.target.value; renderDash(); };
    $('#dScen').onchange = (e) => { S.dScen = e.target.value; renderDash(); };
  }

  /* ---------- Compétences ---------- */
  async function loadCompetences() {
    const pid = perOf(201, 'e'); if (!pid) return view(NOPE);
    const l = await PN.call('evaluations', { period: pid }), by = {};
    l.forEach((e) => (by[e.subject] ||= []).push(e));
    const body = Object.keys(by).sort().map((s) => `<div class="panel"><h3>${esc(s)}</h3>${by[s].sort((a, b) => b.date.localeCompare(a.date)).map((e) => `<div class="hwi"><b>${esc(e.name)}</b> <span class="mute">${esc(longDate(e.date))}${e.teacher ? ' · ' + esc(e.teacher) : ''}</span>${e.desc ? `<div>${esc(e.desc)}</div>` : ''}<div class="chips">${e.skills.map((k) => `<span class="mute"><span class="lvl">${esc(k.ab || k.level)}</span>${esc(k.item || k.domain)}</span>`).join('')}</div></div>`).join('')}</div>`).join('');
    view(`${periodTabs(201, 'e')}${body || '<div class="card"><p class="mute">Aucune évaluation de compétences sur cette période.</p></div>'}`);
  }

  /* ---------- Emploi du temps ---------- */
  function lanes(list) {
    const sorted = list.slice().sort((a, b) => a.s - b.s || a.e - b.e), out = []; let cluster = [], end = 0;
    const flush = () => { const cols = []; for (const c of cluster) { let i = cols.findIndex((e) => e <= c.s); if (i < 0) { i = cols.length; cols.push(0); } cols[i] = c.e; c.lane = i; } cluster.forEach((c) => (c.n = cols.length)); out.push(...cluster); cluster = []; };
    for (const c of sorted) { if (cluster.length && c.s >= end) { flush(); end = 0; } cluster.push(c); end = Math.max(end, c.e); }
    if (cluster.length) flush();
    return out;
  }
  // Emploi du temps : la hauteur d'une heure s'ajuste pour que toute la grille tienne dans l'écran (sans défilement vertical)
  function fitCal() {
    const cal = document.querySelector('.calw[data-n]'); if (!cal) return;
    const n = +cal.dataset.n, lg = document.querySelector('.card .legend');
    const top = cal.getBoundingClientRect().top + scrollY;
    const avail = innerHeight - top - 28 - (lg ? lg.offsetHeight + 8 : 0) - 16 - 14 - (() => { const sc = cal.querySelector('.cal'); return sc ? sc.offsetHeight - sc.clientHeight : 0; })();
    const px = Math.max(28, Math.min(80, Math.floor(avail / n)));
    cal.style.setProperty('--px', px + 'px');
    cal.classList.toggle('tight', px < 50);
  }
  addEventListener('resize', () => fitCal());
async function loadEdt() {
    const dayV = S.edtView === 'day', base = nextSchoolDay(new Date()), f = addDays(base, S.dayOff), focus = iso(f);
    const mon = mondayOf(dayV ? f : addDays(base, S.week * 7)), sun = addDays(mon, 6);
    const r = await PN.call('timetable', { date: iso(mon) }); S.cl = r.classes;
    const m = (t) => +t.slice(11, 13) * 60 + +t.slice(14, 16), PX = 48, today = iso(new Date());
    const all = r.classes.filter((c) => !dayV || c.start.slice(0, 10) === focus), H0 = Math.min(8, Math.floor(Math.min(480, ...all.map((c) => m(c.start))) / 60)), H1 = Math.max(18, Math.ceil(Math.max(1080, ...all.map((c) => m(c.end))) / 60));
    const hours = Array.from({ length: H1 - H0 }, (_, k) => `<div class="hr" style="height:var(--px)">${pad(H0 + k)}:00</div>`).join('');
    const cols = [...Array(7)].map((_, k) => {
      const d = addDays(mon, k), key = iso(d); if (dayV && key !== focus) return '';
      const items = lanes(r.classes.map((c, i) => ({ c, i, s: m(c.start), e: m(c.end) })).filter((x) => x.c.start.slice(0, 10) === key));
      const blocks = items.map(({ c, i, s, e, lane, n }) => { const bg = c.canceled ? '#333' : c.color || `hsl(${hue(c.subject)} 70% 38%)`; return `<div class="blk lane ${c.canceled ? 'off' : ''} ${stCls(c)}" role="button" tabindex="0" data-c="${i}" style="top:calc(${(s - H0 * 60) / 60}*var(--px));height:calc(${(e - s) / 60}*var(--px));left:calc(${(lane / n) * 100}% + 2px);width:calc(${100 / n}% - 4px);right:auto;background:${esc(bg)};color:${c.canceled ? '#ddd' : inkOn(bg)}">${c.test ? '<span class="dots"><span class="dot ctl">!</span></span>' : ''}<b>${esc(hhmm(c.start))} - ${esc(hhmm(c.end))}${c.canceled ? ' · annulé' : c.status ? ' · ' + esc(c.status) : ''}</b>${esc(c.subject)}<br>${esc(c.teachers.join(', '))}${c.rooms.length ? '<br>' + esc(c.rooms.join(', ')) : ''}${c.notes ? '<br><i>' + esc(c.notes) + '</i>' : ''}</div>`; }).join('');
      return `<div class="dcol ${key === today ? 'today' : ''}"><div class="dh">${esc(d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }))}</div><div class="dbody" style="height:calc(${H1 - H0}*var(--px))">${blocks}</div></div>`;
    }).join('');
    const fr = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
    view(`<div class="subtabs"><button data-v="day" aria-pressed="${dayV}">JOUR</button><button data-v="week" aria-pressed="${!dayV}">SEMAINE</button></div><div class="card">${weekNav(dayV ? esc(longDate(focus)) : `${esc(fr(mon))} – ${esc(fr(sun))}`, 'e')}<div class="calw" data-n="${H1 - H0}" style="--px:${PX}px"><div class="axis"><div class="dh"></div>${hours}</div><div class="cal">${cols}</div></div><div class="mute legend"><span><span class="dot ctl">!</span> contrôle</span><span>Touche un cours pour le détail</span></div></div>`);
    S.wxR = dayV ? { a: focus, b: focus, day: true } : { a: iso(mon), b: iso(sun), day: false };
    wxMount('edt');
    fitCal(); requestAnimationFrame(fitCal);
    wire('e', (d, reset) => { if (reset) { S.week = 0; S.dayOff = 0; } else if (dayV) S.dayOff += d; else S.week += d; }, () => loadEdt().catch(fail));
    $$('.subtabs button').forEach((b) => (b.onclick = () => { S.edtView = b.dataset.v; loadEdt().catch(fail); }));
  }
  function courseModal(c) {
    const links = (c.virtual || []).filter((u) => /^https?:\/\//i.test(u)).map((u) => `<a class="pjb" href="${esc(u)}" target="_blank" rel="noopener noreferrer">Rejoindre la classe virtuelle</a>`).join(' ');
    openModal(c.subject || 'Cours', `<p class="mute">${esc(longDate(c.start))} · ${esc(hhmm(c.start))} - ${esc(hhmm(c.end))}</p>${tagOf(c)}<table><tbody>${c.teachers.length ? `<tr><td>Enseignant</td><td>${esc(c.teachers.join(', '))}</td></tr>` : ''}${c.rooms.length ? `<tr><td>Salle</td><td>${esc(c.rooms.join(', '))}</td></tr>` : ''}${c.groups.length ? `<tr><td>Groupe</td><td>${esc(c.groups.join(', '))}</td></tr>` : ''}${c.with.length ? `<tr><td>Accompagnateurs</td><td>${esc(c.with.join(', '))}</td></tr>` : ''}</tbody></table>${c.status ? `<p><b>${esc(c.status)}</b></p>` : ''}${c.notes ? `<p>${esc(c.notes)}</p>` : ''}${links}`);
  }

  /* ---------- Cahier de texte ---------- */
  const urg = (due) => { const d = Math.round((parse(due) - parse(iso(new Date()))) / 864e5); return d <= 1 ? 'red' : d <= 3 ? 'orange' : 'green'; };
  const URG = { red: 'Urgent', orange: 'Échéance proche', green: 'À venir' };
  async function loadDevoirs() {
    const t = new Date(), l = await PN.call('assignments', { from: iso(addDays(t, -14)), to: iso(addDays(t, 30)) }, 20e3), tk = iso(t);
    S.hw = l;
    const shown = l.filter((a) => (S.hwF === 'todo' ? !a.done : S.hwF === 'done' ? a.done : true)).sort((a, b) => a.due.localeCompare(b.due) || a.subject.localeCompare(b.subject));
    const days = [...new Set(shown.map((a) => a.due))];
    const body = days.map((d) => `<div class="dayh">${d < tk ? 'En retard · ' : d === tk ? "Aujourd'hui · " : ''}${esc(longDate(d))}</div>` + shown.filter((a) => a.due === d).map((a) => { const u = a.done ? 'green' : urg(a.due); return `<div class="hwi ${a.done ? 'fin' : ''}"><div class="hwt"><span class="urg ${u}" title="${URG[u]}"></span><b>${esc(a.subject)}</b>${a.len ? `<span class="mute"> · ${a.len} min</span>` : ''}${a.done ? '' : `<span class="tag${u === 'red' ? ' tag-c' : ''}">${URG[u]}</span>`}</div><div>${esc(textOf(a.desc))}</div>${filesHtml(a.files)}<div class="hwbar"><button data-done="${esc(a.id)}" aria-pressed="${a.done}">${a.done ? 'Fait ✓' : 'Marquer comme fait'}</button></div></div>`; }).join('')).join('');
    view(`<div class="ptabs">${[['todo', 'À faire'], ['all', 'Tous'], ['done', 'Faits']].map(([k, n]) => `<button class="ptab" data-hf="${k}" aria-pressed="${S.hwF === k}">${n}</button>`).join('')}</div><div class="card" style="margin-top:10px">${body || '<p class="mute">Aucun devoir.</p>'}<p class="mute" style="margin-top:12px">« Fait » est enregistré dans ton Pronote.</p></div>`);
  }

  /* ---------- Cours (ressources pédagogiques) ---------- */
  async function loadRessources() {
    const mon = mondayOf(addDays(new Date(), S.rw * 7)), sun = addDays(mon, 6), l = await PN.call('resources', { from: iso(mon), to: iso(sun) });
    const days = [...new Set(l.map((x) => x.start.slice(0, 10)))].sort();
    const fr = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    view(`<div class="card">${weekNav(`${esc(fr(mon))} – ${esc(fr(sun))}`, 'r')}${days.map((d) => `<div class="dayh">${esc(longDate(d))}</div>` + l.filter((x) => x.start.slice(0, 10) === d).sort((a, b) => a.start.localeCompare(b.start)).map((x) => `<div class="hwi"><b>${esc(x.subject)}</b> <span class="mute">${esc(hhmm(x.start))} - ${esc(hhmm(x.end))}${x.teachers.length ? ' · ' + esc(x.teachers.join(', ')) : ''}</span>${x.contents.map((c) => `<div><b>${esc(c.title || c.cat)}</b></div><div>${esc(textOf(c.desc))}</div>${filesHtml(c.files)}`).join('')}</div>`).join('')).join('') || '<p class="mute" style="margin-top:12px">Aucun contenu de cours cette semaine.</p>'}</div>`);
    wire('r', (d, reset) => { S.rw = reset ? 0 : S.rw + d; }, () => loadRessources().catch(fail));
  }

  /* ---------- Vie scolaire ---------- */
  const juTag = (ok, to) => (ok ? '<span class="tag tag-ok">justifiée</span>' : to ? '<span class="tag tag-warn">à justifier</span>' : '<span class="tag">non justifiée</span>');
  async function loadVie() {
    const pid = perOf(19, 'n'); if (!pid) return view(NOPE);
    const n = await PN.call('notebook', { period: pid }), row = (t, sub, extra) => `<div class="hrow"><span><b>${t}</b><br><span class="mute">${sub}</span></span><span>${extra || ''}</span></div>`;
    const mins = n.absences.reduce((s, a) => s + a.d * 24 * 60 + a.h * 60 + a.m, 0), dur = (a) => [a.d ? a.d + ' j' : '', a.h ? a.h + ' h' : '', a.m ? a.m + ' min' : ''].filter(Boolean).join(' ') || '–';
    const sec = (t, h) => `<div class="panel"><h3>${t}</h3>${h}</div>`;
    view(`${periodTabs(19, 'n')}<div class="kpis">${kpi('Absences', n.absences.length, n.absences.filter((a) => !a.ok && a.toJustify).length ? '<span class="dn">à justifier</span>' : '')}${kpi('Retards', n.delays.length, '')}${kpi('Punitions', n.punishments.length, '')}${kpi('Observations', n.observations.length, '')}</div>
      ${sec('Absences', n.absences.map((a) => row(esc(longDate(a.from)) + (a.from.slice(0, 10) !== a.to.slice(0, 10) ? ' → ' + esc(longDate(a.to)) : ''), `${esc(hhmm(a.from))} - ${esc(hhmm(a.to))} · ${esc(dur(a))}${a.reason ? ' · ' + esc(a.reason) : ''}`, juTag(a.ok, a.toJustify))).join('') || '<p class="mute">Aucune absence.</p>')}
      ${sec('Retards', n.delays.map((a) => row(esc(longDate(a.date)), `${a.min} min${a.reason ? ' · ' + esc(a.reason) : ''}${a.why ? ' · ' + esc(a.why) : ''}`, juTag(a.ok, a.toJustify))).join('') || '<p class="mute">Aucun retard.</p>')}
      ${sec('Punitions et sanctions', n.punishments.map((a) => row(esc(a.title), `${esc(longDate(a.date))} · ${esc(a.giver)}${a.reasons.length ? ' · ' + esc(a.reasons.join(', ')) : ''}${a.min ? ' · ' + a.min + ' min' : ''}${a.work ? '<br>' + esc(a.work) : ''}${a.circ ? '<br>' + esc(a.circ) : ''}`, a.excl ? '<span class="tag tag-c">exclusion</span>' : '') + filesHtml(a.files)).join('') || '<p class="mute">Aucune punition.</p>')}
      ${sec('Observations et encouragements', n.observations.map((a) => row(esc(a.name) + (a.subject ? ` · ${esc(a.subject)}` : ''), `${esc(longDate(a.date))}${a.reason ? ' · ' + esc(a.reason) : ''}`, a.kind === 2 ? '<span class="tag tag-ok">encouragement</span>' : '')).join('') || '<p class="mute">Aucune observation.</p>')}
      ${n.measures.length ? sec('Mesures conservatoires', n.measures.map((a) => row(esc(a.title), `${esc(longDate(a.from))} → ${esc(longDate(a.to))}${a.reasons.length ? ' · ' + esc(a.reasons.join(', ')) : ''}`, '')).join('')) : ''}
      <p class="mute">Les justifications se font directement dans Pronote${mins ? '' : ''}.</p>`);
  }

  /* ---------- Messagerie ---------- */
  async function loadMessages() {
    const d = await PN.call('discussions', {}, 15e3); S.disc = d;
    if (S.mf == null) { const r = d.folders.find((f) => f.kind === 1); S.mf = r ? r.id : 'all'; }
    const list = d.items.filter((x) => S.mf === 'all' || x.folders.includes(S.mf)).sort((a, b) => b.date.localeCompare(a.date));
    view(`<div class="card"><div class="sel"><select id="mfold" aria-label="Dossier"><option value="all">Tous les messages</option>${d.folders.map((f) => `<option value="${esc(f.id)}" ${f.id === S.mf ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select></div>${list.map((x) => `<div class="hrow msgl ${x.unread ? 'unread' : ''}" role="button" tabindex="0" data-m="${esc(x.id)}"><span><b>${esc(x.subject || '(sans objet)')}</b>${x.unread ? `<span class="tag">${x.unread} non lu${x.unread > 1 ? 's' : ''}</span>` : ''}${x.closed ? '<span class="tag">fermée</span>' : ''}<br><span class="mute">${esc(x.from || x.to)} · ${esc(longDate(x.date))}${x.n > 1 ? ' · ' + x.n + ' messages' : ''}</span></span></div>`).join('') || '<p class="mute" style="margin-top:12px">Aucun message.</p>'}</div>`);
    $('#mfold').onchange = (e) => { S.mf = e.target.value; loadMessages().catch(fail); };
  }
  async function openConv(id) {
    const subj = (S.disc.items.find((x) => x.id === id) || {}).subject || 'Conversation';
    openModal(subj, skel());
    try {
      const r = await PN.call('messages', { id }, 0);
      openModal(subj, r.messages.map((m) => `<div class="bub"><small>${esc(m.from)}${m.to ? ' → ' + esc(m.to) : ''} · ${esc(longDate(m.date))} ${esc(hhmm(m.date))}</small><div class="msgb" style="white-space:pre-line">${esc(textOf(m.html))}</div>${filesHtml(m.files)}</div>`).join('') + (r.canReply && U().can.discuss ? `<div class="replybox"><label for="rtext">Répondre</label><textarea id="rtext" rows="4" maxlength="5000"></textarea><button id="rsend" data-conv="${esc(id)}">Envoyer</button><div id="rerr" class="err" role="alert"></div></div>` : ''));
      PN.forget('discussions');
    } catch (e) { openModal(subj, `<p class="err">${esc(e.message)}</p>`); }
  }
  async function sendReply(btn) {
    const t = $('#rtext').value.trim(); if (!t) { $('#rerr').textContent = 'Écris ton message avant de l\'envoyer.'; return; }
    btn.disabled = true; $('#rerr').textContent = '';
    try { await PN.call('reply', { id: btn.dataset.conv, text: t }, 0); PN.forget('messages'); PN.forget('discussions'); await openConv(btn.dataset.conv); if (S.tab === 'messages') loadMessages().catch(() => {}); }
    catch (e) { $('#rerr').textContent = e.message; btn.disabled = false; }
  }

  /* ---------- Informations ---------- */
  async function loadInfos() {
    const l = await PN.call('news');
    view(`<div class="card">${l.sort((a, b) => b.date.localeCompare(a.date)).map((x) => `<div class="hwi"><b>${esc(x.title)}</b>${x.read ? '' : '<span class="tag">nouveau</span>'}${x.cat ? `<span class="tag">${esc(x.cat)}</span>` : ''}<br><span class="mute">${esc(x.author)} · ${esc(longDate(x.date))}</span><div style="white-space:pre-line;margin-top:6px">${esc(textOf(x.html))}</div>${filesHtml(x.files)}</div>`).join('') || '<p class="mute">Aucune information.</p>'}</div>`);
  }

  /* ---------- Menu de la cantine ---------- */
  const COURSE = [['entry', 'Entrée'], ['main', 'Plat'], ['side', 'Accompagnement'], ['fromage', 'Fromage'], ['dessert', 'Dessert'], ['drink', 'Boisson']];
  async function loadMenu() {
    const mon = mondayOf(addDays(new Date(), S.mw * 7)), r = await PN.call('menus', { date: iso(mon) }), fr = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
    const meal = (m, t) => (!m ? '' : `<p class="mute" style="margin:8px 0 0">${t}</p>` + COURSE.filter(([k]) => m[k] && m[k].length).map(([k, n]) => `<div class="meal"><b>${n}</b>${m[k].map((f) => esc(f.n) + (f.l.length || f.a.length ? ` <span class="mute">(${esc([...f.l, ...f.a.map((a) => 'allergène : ' + a)].join(', '))})</span>` : '')).join(' · ')}</div>`).join(''));
    const days = r.days.filter((d) => iso(mon) <= d.date && d.date <= iso(addDays(mon, 6)) && (d.lunch || d.dinner));
    view(`<div class="card">${weekNav(`Semaine du ${esc(fr(mon))}`, 'm')}${days.map((d) => `<div class="dayh">${esc(longDate(d.date))}</div>${meal(d.lunch, 'Déjeuner')}${meal(d.dinner, 'Dîner')}`).join('') || '<p class="mute" style="margin-top:12px">Aucun menu publié pour cette semaine.</p>'}</div>`);
    wire('m', (d, reset) => { S.mw = reset ? 0 : S.mw + d; }, () => loadMenu().catch(fail));
  }

  /* ---------- Bulletin : Pronote l'affiche lui-même (pas de PDF), on le reçoit déjà structuré ; l'écran est commun avec École Directe (bulletin.js) ---------- */
  const bulCache = new Map();
  const bulNum = (v) => (typeof v === 'number' && v >= 0 && v <= 20 ? v : null);
  async function bulRead(p) {
    let g = null;
    try { g = await PN.call('gradebook', { period: p.id }, 10 * 60e3); }
    catch (e) { console.warn('Bulletin :', e.message); }
    if (g && !g.ok) return null; // bulletin pas encore publié
    // moyenne générale et vie scolaire : dans d'autres pages de Pronote, facultatives
    const same = (tab) => (has(tab) && U().periods[tab] ? U().periods[tab].list.find((x) => x.name === p.name) : null);
    const [ov, nb] = await Promise.all([
      same(198) ? PN.call('overview', { period: same(198).id }).catch(() => null) : null,
      same(19) ? PN.call('notebook', { period: same(19).id }).catch(() => null) : null,
    ]);
    const y = U().year || {}, avg = ov && ov.avg ? gnum(ov.avg) : null;
    // page Bulletins illisible : le trimestre est reconstitué avec les moyennes de la page Notes
    const fallback = !g || !g.subjects.length;
    const subjects = fallback ? ((ov && ov.subjects) || []).map((s) => ({ name: s.name || '', teachers: [], me: gnum(s.me), cls: gnum(s.cls), text: '' })).filter((s) => s.name && s.me != null) : g.subjects;
    if (fallback && subjects.length < 3) return null;
    const overall = fallback ? [] : g.overall;
    return { url: null, data: {
      titre: p.name, annee: y.start ? `${y.start.slice(0, 4)}-${y.end.slice(0, 4)}` : '',
      source: fallback ? 'notes' : '', matieres: subjects.map((s) => ({ nom: s.name, prof: s.teachers.join(', '), eleve: bulNum(s.me), classe: bulNum(s.cls), texte: s.text })),
      moyennes: avg == null ? [] : [{ n: 'Moyenne générale', eleve: avg, classe: ov.cls ? gnum(ov.cls) : null }],
      absences: nb ? nb.absences.length : null, retards: nb ? nb.delays.length : null, absUnit: 'absences',
      avis: overall.filter((a) => a.v), pp: '', conseil: overall.map((a) => a.v).join(' '),
    } };
  }
  window.BulHost = {
    account: () => (U() ? `pn:${isParent() && child() ? child().id || child().name : U().name}${PN.demo ? ':demo' : ''}` : ''),
    S: { get demo() { return PN.demo; }, get tab() { return S.tab; } },
    $, esc, store, openTab, openShare: (...a) => window.openShare(...a),
    modal: { open: (on) => (on ? $('#modal').classList.add('show') : closeModal()) },
    menuLoadScript: (src) => new Promise((ok, ko) => {
      if ([...document.scripts].some((x) => x.getAttribute('src')?.split('?')[0] === src.split('?')[0])) return ok();
      const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => { el.remove(); ko(new Error('Chargement impossible')); }; document.head.append(el);
    }),
    userKey: () => (U() && has(NEED.bulletin) ? `pn:${isParent() && child() ? child().id || child().name : U().name}${PN.demo ? ':demo' : ''}` : ''),
    firstName: () => firstName((isParent() && child() ? child() : U()).name),
    // un bulletin par trimestre ou semestre publié, le plus récent d'abord
    list: async () => {
      bulCache.clear();
      const all = (U().periods[NEED.bulletin] || { list: [] }).list, main = all.filter((x) => /trimestre|semestre/i.test(x.name)), docs = [];
      for (const p of main.length ? main : all) {
        try { const res = await bulRead(p); if (res) { bulCache.set(p.id, res); docs.unshift({ id: p.id, libelle: p.name }); } }
        catch (e) { console.warn('Bulletin :', e.message); if (e.status === 403 || e.status === 404) break; }
      }
      return docs;
    },
    load: async (doc) => bulCache.get(doc.id),
  };

  /* ---------- Navigation ---------- */
  const LOADERS = { home: loadHome, viescolaire: loadVie, dash: loadDash, notes: loadNotes, competences: loadCompetences, edt: loadEdt, messages: loadMessages, devoirs: loadDevoirs, ressources: loadRessources, infos: loadInfos, menu: loadMenu, bulletin: () => window.loadBul() };
  const fail = (e) => { if (e && e.code === 'expired') return; $('#view').innerHTML = ''; $('#appErr').textContent = (e && e.message) || 'Erreur inattendue.'; };
  function openTab(name) {
    if (!PN.user) return;
    S.tab = name; setNav(false); closeModal(); $('#appErr').textContent = '';
    $$('.side [data-tab]').forEach((b) => (b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    $('#ptitle').textContent = TITLES[name]; $('#view').innerHTML = skel(name);
    scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const my = ++S.seq;
    LOADERS[name]().catch((e) => { if (my === S.seq) fail(e); });
    scrollTo({ top: 0, left: 0, behavior: 'instant' }); requestAnimationFrame(() => scrollTo({ top: 0, left: 0, behavior: 'instant' })); // changement d'onglet (menu mobile compris) : on repart toujours du haut de la page
  }
  $$('.side [data-tab]').forEach((b) => (b.onclick = () => openTab(b.dataset.tab)));
  document.addEventListener('click', (e) => {
    const t = e.target, q = (s) => t.closest(s);
    let b;
    if ((b = q('[data-go]'))) return openTab(b.dataset.go);
    if ((b = q('.ptab[data-pk]'))) { S.per[b.dataset.pk] = b.dataset.p; return openTab(S.tab); }
    if ((b = q('.ptab[data-hf]'))) { S.hwF = b.dataset.hf; return openTab('devoirs'); }
    if ((b = q('[data-n]'))) { const x = (b.dataset.src === 'home' ? S.gl : S.ov ? S.ov.grades : S.gl)[+b.dataset.n]; return x && gradeModal(x); }
    if ((b = q('[data-c]'))) { const c = S.cl[+b.dataset.c]; return c && courseModal(c); }
    if ((b = q('[data-m]'))) return openConv(b.dataset.m);
    if ((b = q('[data-f]'))) return fileAct(b);
    if ((b = q('#rsend'))) return sendReply(b);
    if ((b = q('[data-done]'))) { const a = S.hw.find((x) => x.id === b.dataset.done); if (!a) return; b.disabled = true; PN.call('done', { id: a.id, done: !a.done }, 0).then(() => { PN.forget('assignments'); return loadDevoirs(); }).catch((err) => { b.disabled = false; $('#appErr').textContent = err.message; }); }
  });
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role=button][data-n],[role=button][data-c],[role=button][data-m]')) { e.preventDefault(); e.target.click(); } });

  /* ---------- Mode Sportif : météo et vent (Open-Meteo), mêmes réglages que l'environnement École Directe ---------- */
  const WX_PLACE = { name: 'Marseille', lat: 43.2965, lon: 5.3698 };
  const WX_MODELS = { meteofrance_arome_france_hd: ['AROME France HD (Météo-France)', '≈ 1,5 km'], meteofrance_arome_france: ['AROME France (Météo-France)', '≈ 2,5 km'], icon_eu: ['ICON-EU (DWD)', '≈ 7 km'], ecmwf_ifs: ['ECMWF IFS', '≈ 9 km'], gfs_seamless: ['GFS (NOAA)', '≈ 13 km'] };
  const WX_COMP = 'ecmwf_ifs025';
  const WX_CUR = ['temperature_2m', 'apparent_temperature', 'weather_code', 'wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'precipitation', 'cloud_cover'];
  const WX_HR = ['wind_speed_10m', 'wind_gusts_10m', 'wind_direction_10m', 'precipitation', 'cloud_cover', 'precipitation_probability', 'temperature_2m', 'apparent_temperature', 'weather_code'];
  const WX_DAY = ['weather_code', 'temperature_2m_max', 'temperature_2m_min', 'precipitation_sum', 'wind_speed_10m_max', 'wind_gusts_10m_max', 'wind_direction_10m_dominant', 'cloud_cover_mean', 'precipitation_probability_max'];
  const WX_CODE = { 0: 'Ciel dégagé', 1: 'Plutôt dégagé', 2: 'Partiellement nuageux', 3: 'Couvert', 45: 'Brouillard', 48: 'Brouillard givrant', 51: 'Bruine légère', 53: 'Bruine', 55: 'Bruine dense', 56: 'Bruine verglaçante', 57: 'Bruine verglaçante', 61: 'Pluie faible', 63: 'Pluie', 65: 'Pluie forte', 66: 'Pluie verglaçante', 67: 'Pluie verglaçante', 71: 'Neige faible', 73: 'Neige', 75: 'Neige forte', 77: 'Grains de neige', 80: 'Averses faibles', 81: 'Averses', 82: 'Averses violentes', 85: 'Averses de neige', 86: 'Averses de neige', 95: 'Orage', 96: 'Orage et grêle', 99: 'Orage et grêle' };
  const WX_DIR = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSO', 'SO', 'OSO', 'O', 'ONO', 'NO', 'NNO'];
  const wxDir = (d) => (d == null ? '–' : WX_DIR[Math.round(d / 22.5) % 16]);
  const wxArrow = (d) => (d == null ? '' : `<svg class="ar" viewBox="-8 -8 16 16" style="transform:rotate(${d + 180}deg)" aria-hidden="true"><path d="M0-6L4 5 0 3-4 5z" fill="currentColor"/></svg>`);
  const wxCache = {};
  let wxSeq = 0, wxFound = [];
  const savedPlace = store.get('ed-place', null);
  S.sport = !!store.get('ed-sport', false);
  S.place = savedPlace && savedPlace.name && Number.isFinite(savedPlace.lat) && Number.isFinite(savedPlace.lon) ? savedPlace : WX_PLACE;
  S.placeAuto = !(savedPlace && savedPlace.name && Number.isFinite(savedPlace.lat) && Number.isFinite(savedPlace.lon)); // sans lieu choisi à la main : position de l'appareil, sinon Marseille
  S.wxModel = WX_MODELS[store.get('ed-wx-model2')] ? store.get('ed-wx-model2') : 'meteofrance_arome_france_hd';
  
  const wxRange = () => { const t = iso(new Date()); return S.tab === 'edt' && S.wxR ? S.wxR : { a: t, b: t, day: true }; };
  async function wxFetch(p, model, r0) {
    const lim = new Date(); lim.setDate(lim.getDate() + 15);
    if (r0.a > iso(lim)) throw new Error('Prévisions disponibles sur 16 jours seulement.');
    const r = { ...r0, b: r0.b > iso(lim) ? iso(lim) : r0.b };
    const key = `${p.lat},${p.lon},${model},${r.a},${r.b}`, hit = wxCache[key];
    if (hit && Date.now() - hit.at < 15 * 60e3) return hit;
    // Un seul appel : le modèle choisi + ECMWF en complément (probabilité de pluie, et jours au-delà de l'horizon d'AROME).
    // Le courant et l'horaire ne servent que pour la vue « jour » ; la vue semaine n'utilise que le quotidien.
    const ms = model === WX_COMP ? [model] : [model, WX_COMP], isToday = r.day && r.a === iso(new Date());
    const q = new URLSearchParams({
      latitude: p.lat, longitude: p.lon, models: ms.join(','), wind_speed_unit: 'kn', timezone: 'auto', start_date: r.a, end_date: r.b,
      daily: WX_DAY.join(','),
    });
    if (isToday) q.set('current', WX_CUR.join(','));
    if (r.day) q.set('hourly', WX_HR.join(','));
    const res = await fetch('https://api.open-meteo.com/v1/forecast?' + q);
    if (!res.ok) throw new Error('Météo indisponible (' + res.status + ')');
    const j = wxMerge(await res.json(), ms, r.day, isToday);
    const curOk = (c) => !!c && c.temperature_2m != null && c.wind_speed_10m != null;
    // Le bloc « current » est parfois vide avec plusieurs modèles : on le redemande seul, avec le modèle choisi uniquement.
    if (isToday && !curOk(j.current)) {
      try {
        const rc = await fetch('https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({ latitude: p.lat, longitude: p.lon, models: model, wind_speed_unit: 'kn', timezone: 'auto', current: WX_CUR.join(',') }));
        if (rc.ok) { const c2 = wxMerge({ current: (await rc.json()).current }, [model], false, true).current; if (curOk(c2)) j.current = c2; }
      } catch (e) { /* repli sur le quotidien ci-dessous */ }
    }
    // AROME ne fournit pas tout (état du ciel, nuages…) : les valeurs manquantes sont prises dans l'heure en cours (complétée par ECMWF).
    if (isToday && j.current && j.hourly) {
      const h = j.current.time ? +j.current.time.slice(11, 13) : new Date().getHours();
      WX_CUR.forEach((v) => { j.current[v] ??= j.hourly[v]?.[h] ?? null; });
    }
    // Le « current » n'est plus bloquant : s'il manque, la vue du jour retombe sur les valeurs quotidiennes.
    if (!(j.daily.time || []).length || j.daily.wind_speed_10m_max[0] == null || (r.day && (!j.hourly.wind_speed_10m || !j.hourly.wind_gusts_10m))) throw new Error('Données vides pour ' + model);
    return (wxCache[key] = { j, model, at: Date.now(), r });
  }
  // Avec plusieurs modèles, Open-Meteo suffixe chaque variable (« wind_speed_10m_<modèle> ») : on prend, valeur par valeur, la première non nulle dans l'ordre des modèles.
  function wxMerge(raw, ms, day, isToday) {
    const key = (b, v, m) => (ms.length > 1 ? (b[`${v}_${m}`] ?? b[v]) : b[v]);
    const cols = (b, v) => ms.map((m) => key(b, v, m)).filter(Array.isArray);
    const arr = (b, v) => { const c = cols(b, v); return c.length ? b.time.map((_, i) => { for (const a of c) if (a[i] != null) return a[i]; return null; }) : null; };
    const out = { daily: { time: (raw.daily || {}).time || [] }, hourly: null, current: null, fill: false };
    if (raw.daily) { WX_DAY.forEach((v) => { out.daily[v] = arr(raw.daily, v) || out.daily.time.map(() => null); }); const own = key(raw.daily, 'wind_speed_10m_max', ms[0]); out.fill = ms.length > 1 && Array.isArray(own) && own.some((x) => x == null); }
    if (day && raw.hourly) { out.hourly = { time: raw.hourly.time }; WX_HR.forEach((v) => { out.hourly[v] = arr(raw.hourly, v) || raw.hourly.time.map(() => null); }); }
    if (isToday && raw.current) { out.current = { time: raw.current.time }; WX_CUR.forEach((v) => { out.current[v] = ms.map((m) => key(raw.current, v, m)).find((x) => x != null) ?? null; }); }
    return out;
  }
  async function wxGet(p, r) {
    let err;
    for (const m of [S.wxModel, ...Object.keys(WX_MODELS).filter((k) => k !== S.wxModel)]) {
      try { return await wxFetch(p, m, r); } catch (e) { err = e; }
    }
    throw err;
  }
  const wxLink = (p) => `https://www.windguru.cz/map/?lat=${p.lat.toFixed(4)}&lon=${p.lon.toFixed(4)}&zoom=10`;
  const wxHead = (p) => `<h3><span>Météo · ${esc(p.name)}${p.auto ? ' <small class="mute">(ma position)</small>' : ''}</span><button type="button" class="link" data-wx="place">Changer</button></h3>`;
// Position de l'appareil (demandée une fois par page, jamais enregistrée) ; refus ou indisponible : on reste sur Marseille.
let wxLocP = null, wxD = null;
function wxLocate() {
  if (!S.placeAuto || !navigator.geolocation) return Promise.resolve(false);
  // Position demandée une seule fois par onglet, puis réutilisée (effacée à la fermeture de l'onglet).
  try { const g = JSON.parse(sessionStorage.getItem('ed-geo')); if (g) { S.place = g; return Promise.resolve(true); } } catch { /* ignoré */ }
  return (wxLocP ||= new Promise((ok) => navigator.geolocation.getCurrentPosition(async (pos) => {
    const lat = +pos.coords.latitude.toFixed(3), lon = +pos.coords.longitude.toFixed(3); let name = 'Ma position';
    try { const r = await fetch('https://geo.api.gouv.fr/communes?' + new URLSearchParams({ lat, lon, fields: 'nom', format: 'json' })), c = r.ok && (await r.json())[0]; if (c && c.nom) name = c.nom; } catch { /* nom générique */ }
    S.place = { name, lat, lon, auto: true }; try { sessionStorage.setItem('ed-geo', JSON.stringify(S.place)); } catch { /* ignoré */ } ok(true);
  }, () => ok(false), { timeout: 8e3, maximumAge: 10 * 60e3 })));
}
// Chiffres affichés pour une heure choisie (i) ou, sans curseur (null), pour « maintenant » / la journée.
// Libellé du ciel ; sans code météo, il est déduit de la pluie et de la couverture nuageuse.
const wxSky = (code, mm, cloud) => WX_CODE[code] || (mm >= 0.1 ? 'Pluie' : cloud == null ? '' : cloud < 20 ? 'Ciel dégagé' : cloud < 50 ? 'Plutôt dégagé' : cloud < 80 ? 'Partiellement nuageux' : 'Couvert');
function wxStats(d, i) {
  const j = d.j, c = j.current, h = j.hourly, dl = j.daily, u = (v) => (v == null ? '–' : Math.round(v)), kmh = (v) => (v == null ? '' : Math.round(v * 1.852) + ' km/h');
  const today = d.r.a === iso(new Date()), live = today && !!c && c.temperature_2m != null && c.wind_speed_10m != null;
  const rain = h.precipitation.reduce((a, v) => a + (v || 0), 0);
  const probs = h.precipitation_probability.filter((v) => v != null), prob = probs.length ? Math.max(...probs) : null;
  const pmax = Math.max(...h.precipitation.filter((v) => v != null), 0), ph = h.precipitation.indexOf(pmax);
  const inten = (x) => (x < 0.1 ? 'Aucune' : x < 2.5 ? 'Faible' : x < 7.6 ? 'Modérée' : 'Forte');
  const cl = (v) => (v < 20 ? 'dégagé' : v < 50 ? 'peu nuageux' : v < 80 ? 'nuageux' : 'couvert');
  const cell = (t, v, s) => `<div><small>${t}</small><b class="num">${v}</b><small>${s || ''}</small></div>`;
  const hh = i == null ? '' : String(i).padStart(2, '0') + ' h';
  let k, rainCells, sky;
  if (i == null) {
    const cc = live ? c.cloud_cover : dl.cloud_cover_mean[0];
    k = live
      ? { t: c.temperature_2m, code: c.weather_code, sub: 'ressenti ' + u(c.apparent_temperature) + '°', w: c.wind_speed_10m, g: c.wind_gusts_10m, dir: c.wind_direction_10m, prs: 'en ce moment : ' + fmt(c.precipitation, 1) + ' mm', wl: 'Vent', gl: 'Rafales' }
      : { t: dl.temperature_2m_max[0], code: dl.weather_code[0], sub: 'min ' + u(dl.temperature_2m_min[0]) + '°', w: dl.wind_speed_10m_max[0], g: dl.wind_gusts_10m_max[0], dir: dl.wind_direction_10m_dominant[0], prs: 'sur la journée', wl: 'Vent max', gl: 'Rafales max' };
    sky = wxSky(k.code, live ? c.precipitation : rain, cc);
    rainCells = cell('Pluie du jour', fmt(rain, 1) + ' mm', k.prs)
      + (prob != null ? cell('Probabilité de pluie', u(prob) + ' %', 'maximum de la journée') : '')
      + cell('Intensité', inten(pmax), pmax >= 0.1 ? `pic ${fmt(pmax, 1)} mm/h vers ${ph} h` : '')
      + (cc != null ? cell('Nuages', u(cc) + ' %', cl(cc) + (live ? '' : ' (moyenne)')) : '');
  } else {
    const pr = h.precipitation[i] || 0, pp = h.precipitation_probability[i], cc = h.cloud_cover[i];
    k = { t: h.temperature_2m[i], code: h.weather_code[i], sub: (h.apparent_temperature[i] != null ? 'ressenti ' + u(h.apparent_temperature[i]) + '° · ' : '') + 'prévision de ' + hh, w: h.wind_speed_10m[i], g: h.wind_gusts_10m[i], dir: h.wind_direction_10m[i], wl: 'Vent à ' + hh, gl: 'Rafales à ' + hh };
    sky = wxSky(k.code, pr, cc);
    rainCells = cell('Pluie à ' + hh, fmt(pr, 1) + ' mm/h', 'cumul du jour : ' + fmt(rain, 1) + ' mm')
      + (pp != null ? cell('Probabilité de pluie', u(pp) + ' %', 'à ' + hh) : '')
      + cell('Intensité', inten(pr), pr >= 0.1 ? fmt(pr, 1) + ' mm/h' : '')
      + (cc != null ? cell('Nuages', u(cc) + ' %', cl(cc)) : '');
  }
  return {
    main: `<b class="num wxt">${k.t == null ? '–' : u(k.t) + '°'}</b><div><div>${esc(sky)}</div><span class="mute">${k.sub}</span></div>`,
    cells: cell(k.wl, u(k.w) + ' kn', kmh(k.w)) + cell(k.gl, u(k.g) + ' kn', kmh(k.g)) + cell('Direction', `${wxArrow(k.dir)} ${wxDir(k.dir)}`, k.dir == null ? '' : Math.round(k.dir) + '°') + rainCells,
  };
}
// Curseur en pointillé : déplace la ligne, les repères sur les courbes et recalcule les encarts pour l'heure choisie (null : retour à « maintenant »).
function wxCursor(i) {
  const svg = $('#wx .wxch'); if (!svg || !wxD) return;
  const d = wxD.d, h = d.j.hourly, n = h.wind_speed_10m.length, today = d.r.a === iso(new Date());
  const now = today ? (d.j.current && d.j.current.time ? +d.j.current.time.slice(11, 13) : new Date().getHours()) : -1, at = i == null ? now : i;
  const top = +svg.dataset.top, X = (k) => 26 + (k / (n - 1)) * (300 - 26 - 6), Y = (v) => 8 + (1 - v / top) * (150 - 8 - 30);
  const g = svg.querySelector('#wxcur'), on = at >= 0 && at < n;
  g.style.visibility = on ? 'visible' : 'hidden';
  if (on) {
    const x = X(at).toFixed(1), ln = g.querySelector('line'); ln.setAttribute('x1', x); ln.setAttribute('x2', x); g.querySelector('.hd').setAttribute('cx', x);
    [['.m1', h.wind_speed_10m[at]], ['.m2', h.wind_gusts_10m[at]]].forEach(([sel, v]) => { const c = g.querySelector(sel); c.setAttribute('cx', x); if (v == null) c.style.visibility = 'hidden'; else { c.style.visibility = 'visible'; c.setAttribute('cy', Y(v).toFixed(1)); } });
  }
  const st = wxStats(d, i); $('#wxmain').innerHTML = st.main; $('#wxs').innerHTML = st.cells;
  const t = $('#wxt'); if (t) t.innerHTML = i == null ? (today ? 'Glisse le curseur pour voir une autre heure.' : 'Touche ou glisse sur la courbe pour voir une heure.') : `Prévision de ${String(i).padStart(2, '0')} h · <button type="button" class="link" data-wx="reset">${today ? 'Maintenant' : 'Vue du jour'}</button>`;
  svg.dataset.cur = i == null ? '' : i;
}
(() => {
  let drag = null;
  const idx = (e, svg) => { const r = svg.getBoundingClientRect(), n = +svg.dataset.n, sx = ((e.clientX - r.left) / r.width) * 300; return Math.max(0, Math.min(n - 1, Math.round(((sx - 26) / (300 - 26 - 6)) * (n - 1)))); };
  document.addEventListener('pointerdown', (e) => { const svg = e.target.closest && e.target.closest('.wxch'); if (!svg) return; drag = svg; try { svg.setPointerCapture(e.pointerId); } catch { /* navigateur ancien */ } wxCursor(idx(e, svg)); });
  document.addEventListener('pointermove', (e) => { if (drag) wxCursor(idx(e, drag)); });
  const end = () => { drag = null; };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('keydown', (e) => { const svg = e.target.closest && e.target.closest('.wxch'); if (!svg || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return; e.preventDefault(); const n = +svg.dataset.n, cur = svg.dataset.cur === '' || svg.dataset.cur == null ? Math.max(0, Math.min(n - 1, new Date().getHours())) : +svg.dataset.cur; wxCursor(Math.max(0, Math.min(n - 1, cur + (e.key === 'ArrowRight' ? 1 : -1)))); });
  document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-wx=reset]')) wxCursor(null); });
})();

  
  function wxChart(h, now) {
    const W = 300, H = 150, P = { l: 26, r: 6, t: 8, b: 30 }, sp = h.wind_speed_10m, gu = h.wind_gusts_10m, dr = h.wind_direction_10m, n = sp.length;
    const top = Math.max(10, Math.ceil(Math.max(...sp.filter((v) => v != null), ...gu.filter((v) => v != null)) / 5) * 5);
    const X = (i) => P.l + (i / (n - 1)) * (W - P.l - P.r), Y = (v) => P.t + (1 - v / top) * (H - P.t - P.b);
    const line = (a) => a.map((v, i) => (v == null ? '' : `${i === 0 || a[i - 1] == null ? 'M' : 'L'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`)).join('');
    const mute = 'style="fill:var(--mute)" font-size="10"';
    const grid = [0, top / 2, top].map((v) => `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" style="stroke:var(--line)"/><text x="${P.l - 4}" y="${(Y(v) + 3).toFixed(1)}" text-anchor="end" ${mute}>${Math.round(v)}</text>`).join('');
    const ticks = Array.from({ length: Math.floor((n - 1) / 3) + 1 }, (_, k) => k * 3).map((i) => `<text x="${X(i).toFixed(1)}" y="${H - 16}" text-anchor="middle" ${mute}>${String(i).padStart(2, '0')}h</text>${dr[i] == null ? '' : `<g transform="translate(${X(i).toFixed(1)} ${H - 6}) rotate(${dr[i] + 180}) scale(.7)" style="fill:var(--mute)"><path d="M0-6L4 5 0 3-4 5z"/></g>`}`).join('');
    const cx = (now >= 0 && now < n ? X(now) : 0).toFixed(1), vis = now >= 0 && now < n ? 'visible' : 'hidden', mk = (cl, v, col) => `<circle class="${cl}" cx="${cx}" cy="${v == null ? 0 : Y(v).toFixed(1)}" r="3.5" style="fill:${col};stroke:var(--card);stroke-width:1.5;visibility:${v == null || vis === 'hidden' ? 'hidden' : 'visible'}"/>`;
    const nowX = `<g id="wxcur" style="visibility:${vis}"><line x1="${cx}" x2="${cx}" y1="${P.t}" y2="${H - P.b}" stroke-dasharray="3 3" style="stroke:var(--mute)"/>${mk('m2', gu[Math.max(0, now)], 'var(--blue)')}${mk('m1', sp[Math.max(0, now)], 'var(--accent)')}<circle class="hd" cx="${cx}" cy="${P.t}" r="5" style="fill:var(--accent);stroke:var(--card);stroke-width:2"/></g>`;
    return `<svg class="wxch" tabindex="0" data-n="${n}" data-top="${top}" data-cur="" viewBox="0 0 ${W} ${H}" role="img" aria-label="Évolution du vent sur la journée, en nœuds : glisse pour choisir l'heure" style="touch-action:pan-y;cursor:ew-resize;user-select:none;-webkit-user-select:none;outline:none">${grid}<path d="${line(sp)}L${X(n - 1).toFixed(1)},${Y(0).toFixed(1)}L${X(0).toFixed(1)},${Y(0).toFixed(1)}Z" style="fill:var(--accent);fill-opacity:.14;stroke:none"/><path d="${line(sp)}" fill="none" stroke-width="2" style="stroke:var(--accent)"/><path d="${line(gu)}" fill="none" stroke-width="1.5" stroke-dasharray="4 3" style="stroke:var(--blue)"/>${ticks}${nowX}<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/></svg>`;
  }
  
  function wxHtml(d) {
    const p = S.place, j = d.j, c = j.current, h = j.hourly, dl = j.daily, u = (v) => (v == null ? '–' : Math.round(v)), kmh = (v) => (v == null ? '' : Math.round(v * 1.852) + ' km/h');
    const [name, res] = WX_MODELS[d.model], at = new Date(d.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    const hasProb = (h ? h.precipitation_probability : dl.precipitation_probability_max).some((v) => v != null);
    const foot = (info) => `<select id="wxm" aria-label="Modèle de prévision">${Object.entries(WX_MODELS).map(([k, [n, r]]) => `<option value="${k}"${k === S.wxModel ? ' selected' : ''}>${n} ${r}</option>`).join('')}</select>
      <p class="mute wxf">Modèle : ${name} ${res}${d.model !== S.wxModel ? ' (modèle de secours)' : ''}${j.fill ? ' · complété par ECMWF IFS au-delà de l\'horizon du modèle (≈ 48 h)' : ''}${hasProb ? ' · probabilités de pluie : ensemble ECMWF' : ''} · ${info} · chargé à ${esc(at)}<br><a class="link" href="${wxLink(p)}" target="_blank" rel="noopener">Voir sur Windguru ↗</a> · données <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a></p>`;
    if (!d.r.day) {
      const rows = dl.time.map((t, i) => `<div class="hrow"><span><b style="text-transform:capitalize">${esc(new Date(t + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }))}</b><br><span class="mute">${esc(wxSky(dl.weather_code[i], dl.precipitation_sum[i], dl.cloud_cover_mean[i]))}</span></span><span style="text-align:right"><b class="num">${u(dl.temperature_2m_min[i])}° / ${u(dl.temperature_2m_max[i])}°</b><br><span class="mute">${fmt(dl.precipitation_sum[i], 1)} mm${dl.precipitation_probability_max[i] != null ? ` (${u(dl.precipitation_probability_max[i])} %)` : ''} · ${u(dl.wind_speed_10m_max[i])} kn (raf. ${u(dl.wind_gusts_10m_max[i])}) ${wxArrow(dl.wind_direction_10m_dominant[i])} ${wxDir(dl.wind_direction_10m_dominant[i])}${dl.cloud_cover_mean[i] != null ? ` · ☁ ${u(dl.cloud_cover_mean[i])} %` : ''}</span></span></div>`).join('');
      return `${wxHead(p)}${rows}<p class="mute wxh">Min / max · cumul de pluie (probabilité max) · vent max en nœuds · ☁ couverture nuageuse moyenne</p>${foot('semaine du ' + esc(longDate(d.r.a)))}`;
    }
    const today = d.r.a === iso(new Date()), live = today && !!c && c.temperature_2m != null && c.wind_speed_10m != null;
    const now = today ? (c && c.time ? +c.time.slice(11, 13) : new Date().getHours()) : -1;
    const pk = h.wind_speed_10m.reduce((m, v, i, a) => (v > a[m] ? i : m), 0), gmax = Math.max(...h.wind_gusts_10m.filter((v) => v != null)), st = wxStats(d, null);
    return `${wxHead(p)}
      <div class="wxmain" id="wxmain">${st.main}</div>
      <div class="wxs" id="wxs">${st.cells}</div>
      <div class="mute wxh">Vent sur la journée (nœuds) · <span id="wxt">${today ? 'Glisse le curseur pour voir une autre heure.' : 'Touche ou glisse sur la courbe pour voir une heure.'}</span></div>${wxChart(h, now)}
      <div class="mute legend"><span><i class="lg" style="background:var(--accent)"></i>Vent</span><span><i class="lg" style="background:var(--blue)"></i>Rafales</span><span>Flèches : sens du vent</span></div>
      <p class="mute">Pic : ${u(h.wind_speed_10m[pk])} kn vers ${pk} h, rafales jusqu'à ${u(gmax)} kn.</p>
      ${foot(live ? 'valeurs de ' + esc(c.time.slice(11, 16)) : 'prévisions du ' + esc(longDate(d.r.a)))}`;
  }
  
  async function wxLoad() {
    const my = ++wxSeq, put = (html) => { if (my === wxSeq && $('#wx')) $('#wx').innerHTML = html; };
    put(`${wxHead(S.place)}${skel()}`);
    try { if (S.placeAuto) { put(`${wxHead(S.place)}<p class="mute">Localisation…</p>`); await wxLocate(); } const d = await wxGet(S.place, wxRange()); wxD = { d }; put(wxHtml(d)); }
    catch (e) { put(`${wxHead(S.place)}<p class="mute">${esc(e.message || 'Météo indisponible')}</p><a class="link" href="${wxLink(S.place)}" target="_blank" rel="noopener">Voir sur Windguru ↗</a>`); }
  }
  function wxMount(where) {
    if (!S.sport || S.tab !== where) return;
    if (where === 'edt') {
      const card = $('#view>.card'); if (!card) return;
      const w = document.createElement('div'); w.className = 'wgrid'; card.replaceWith(w); w.append(card);
      w.insertAdjacentHTML('beforeend', '<aside id="wx" class="panel wx"></aside>');
    } else {
      const first = $('.hgrid .panel'); if (!first) return;
      first.insertAdjacentHTML('afterend', '<div id="wx" class="panel wx"></div>');
    }
    wxLoad();
  }
  function wxSetPlace(p) { S.place = p; S.placeAuto = !!p.auto; if (p.auto) { wxLocP = null; try { sessionStorage.removeItem('ed-geo'); localStorage.removeItem('ed-place'); } catch { /* ignoré */ } } else store.set('ed-place', p); closeModal(); wxLoad(); }
  function wxPlaceModal() {
    openModal('Localisation météo', '<label for="wxq">Ville</label><input id="wxq" maxlength="80" autocomplete="off" placeholder="Ex. : La Ciotat, Nice, Paris…"><div class="sim" style="margin-top:12px"><button type="button" id="wxs" style="margin:0">Rechercher</button><button type="button" id="wxg" class="pjb">Utiliser ma position</button><button type="button" id="wxd" class="pjb">Revenir à Marseille</button></div><div id="wxr"></div><div id="wxe" class="err" role="alert"></div>');
    const go = async () => {
      const q = $('#wxq').value.trim(); if (q.length < 2) return;
      $('#wxe').textContent = ''; $('#wxr').innerHTML = '<p class="mute">Recherche…</p>';
      try {
        const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: q, count: 6, language: 'fr', format: 'json' }));
        if (!r.ok) throw new Error('Recherche indisponible');
        wxFound = (await r.json()).results || [];
        $('#wxr').innerHTML = wxFound.length ? wxFound.map((x, i) => `<button type="button" class="wxres" data-k="${i}">${esc(x.name)}<small>${esc([x.admin1, x.country].filter(Boolean).join(', '))}</small></button>`).join('') : '<p class="mute">Aucun résultat.</p>';
      } catch (e) { $('#wxr').innerHTML = ''; $('#wxe').textContent = e.message || 'Recherche indisponible'; }
    };
    $('#wxs').onclick = go;
    $('#wxq').onkeydown = (e) => { if (e.key === 'Enter') go(); };
    $('#wxr').onclick = (e) => { const b = e.target.closest('[data-k]'), x = b && wxFound[+b.dataset.k]; if (x) wxSetPlace({ name: x.name, lat: x.latitude, lon: x.longitude }); };
    $('#wxd').onclick = () => wxSetPlace(WX_PLACE);
    $('#wxg').onclick = () => wxSetPlace({ ...WX_PLACE, auto: true });
    $('#wxq').focus();
  }
  function syncSport() { $('#sport').setAttribute('aria-pressed', S.sport); $('#sport').title = S.sport ? 'Mode Sportif activé' : 'Mode Sportif'; }
  $('#sport').onclick = () => { S.sport = !S.sport; store.set('ed-sport', S.sport); syncSport(); if (['edt', 'home'].includes(S.tab)) openTab(S.tab); };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-wx=place]')) wxPlaceModal(); });
  document.addEventListener('change', (e) => { if (e.target.id === 'wxm') { S.wxModel = e.target.value; store.set('ed-wx-model2', S.wxModel); wxLoad(); } });
  syncSport();

  /* ---------- Bouton « DP » (demi-pensionnaire) : affiche ou masque l'onglet Menu, réglage mémorisé pour chaque élève ---------- */
  const isParent = () => !!U() && U().kind === 7;
  const child = () => { const u = U(); return u && u.resources ? u.resources[u.res] || u.resources[0] || null : null; };
  const dpKey = () => 'pn-dp:' + (U() ? U().name || U().res || '' : '') + (isParent() && child() ? ':' + (child().id || child().name || '') : ''); // compte parent : un réglage par enfant
  const dpOn = () => store.get(dpKey(), true) !== false;
  function syncDp() {
    const avail = !!U() && has(NEED.menu), on = avail && dpOn(), b = $('#dp'), t = $('.side [data-tab=menu]');
    b.classList.toggle('hidden', !avail);
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Demi-pensionnaire : menu affiché (toucher pour le masquer)' : 'Externe : menu masqué (toucher pour l\'afficher)';
    if (t) t.classList.toggle('hidden', !on);
  }
  $('#dp').onclick = () => { store.set(dpKey(), !dpOn()); syncDp(); if (S.tab === 'menu' && !dpOn()) openTab('home'); };

  /* ---------- Connexion ---------- */
  function enter() {
    const u = U(); $('#who').textContent = (isParent() ? 'Parent · ' : '') + u.name; $('#school').textContent = u.school;
    const one = $('#childOne'), ch = child(); one.classList.toggle('hidden', !(isParent() && u.resources.length === 1 && ch)); one.textContent = ch ? (ch.name + (ch.cls ? ' · ' + ch.cls : '')) : '';
    const sel = $('#child'); sel.classList.toggle('hidden', u.resources.length < 2); sel.innerHTML = u.resources.map((r) => `<option value="${r.i}" ${r.i === u.res ? 'selected' : ''}>${esc(r.name)}${r.cls ? ' · ' + esc(r.cls) : ''}</option>`).join('');
    $$('.side [data-tab]:not([data-tab=bulletin])').forEach((b) => b.classList.toggle('hidden', !!NEED[b.dataset.tab] && !has(NEED[b.dataset.tab])));
    $('#demoPill').classList.toggle('hidden', !PN.demo);
    const old = $('#demoBar'); if (old) old.remove();
    if (PN.demo) $('#app').insertAdjacentHTML('afterbegin', '<div id="demoBar" class="demobar"><span><b>Mode démonstration</b> : élève, notes et messages fictifs. Rien n\'est envoyé ni enregistré.</span><button type="button" id="demoExit">Quitter la démo</button></div>');
    S.per = {}; S.mf = null; S.ds = null; S.ov = null; S.week = 0; S.dayOff = 0; S.rw = 0; S.mw = 0;
    show('app'); syncDp(); famSync(); openTab('home'); window.bulSync?.();
  }
  function famSync() {
    if (!window.Fam) return;
    const u = U(), on = !!u && !PN.demo && isParent() && u.resources.length > 0;
    if (on) Fam.set('pn', u.resources.map((r) => ({ n: r.name, c: r.cls })));
    const pick = (i) => { if (!u || !u.resources[i]) return; $('#child').value = String(i); $('#child').dispatchEvent(new Event('change')); };
    const h = on ? Fam.takeHash() : null;
    Fam.refresh({ sys: 'pn', on, cur: on ? u.res : 0, pick });
    if (h != null && h !== u.res) pick(h);
  }
  $('#child').onchange = async (e) => { try { await PN.use(+e.target.value); enter(); } catch (err) { fail(err); } };
  async function leave(msg) { if (window.Fam) Fam.clear('pn'); await PN.logout(); window.bulSync?.(); show('login'); $('#loginErr').textContent = msg || ''; setNav(false); }
  $('#logout').onclick = () => leave('');
  document.addEventListener('click', (e) => { if (e.target.closest('#demoExit')) leave(''); });
  PN.onExpired = () => { PN.user = null; show('login'); $('#loginErr').textContent = 'Session expirée : reconnecte-toi.'; closeModal(); };

  const err = (t) => { $('#loginErr').textContent = t; };
  /* ---------- Connexion guidée : choix de la méthode mémorisé, bascule automatique vers le QR code si l'ENT est imposé ---------- */
  const LAST = 'pn-login';
  const lastLogin = () => store.get(LAST, null) || {};
  function setMethod(m, note) {
    S.m = m; camStop(); err('');
    $('#lChoice').classList.toggle('hidden', m !== 'choice'); $('#lForm').classList.toggle('hidden', m === 'choice');
    $('#mQr').classList.toggle('hidden', m !== 'qr'); $('#mCred').classList.toggle('hidden', m !== 'credentials');
    const n = $('#lNote'); n.textContent = note || ''; n.classList.toggle('hidden', !note);
    if (m === 'credentials') (lastLogin().id && $('#id').value ? $('#pw') : $('#url').value ? $('#id') : $('#geo')).focus();
  }
  function loginInit() {
    const l = lastLogin(), coarse = matchMedia('(pointer:coarse)').matches;
    $('#qrCam').classList.toggle('alt', !coarse);
    const sch = savedSchool() || (l.url ? { name: '', url: l.url } : null);
    if (sch && !$('#url').value) { $('#url').value = sch.url; chosen(sch.name, sch.url); }
    if (l.id && !$('#id').value) $('#id').value = l.id;
    quick(!!sch, sch?.kind);
    setMethod(sch ? (l.m === 'qr' ? 'qr' : 'credentials') : 'choice'); // établissement inconnu : on demande d'abord la méthode
  }
  $$('#lChoice [data-lm]').forEach((b) => (b.onclick = () => setMethod(b.dataset.lm)));
  $('#lBack').onclick = () => setMethod('choice');
  $('#eye').onclick = () => { const p = $('#pw'), on = p.type === 'password'; p.type = on ? 'text' : 'password'; $('#eye').setAttribute('aria-pressed', String(on)); };
  const urlHost = (u) => { try { return new URL(u).hostname; } catch { return ''; } };
  function setQr(t) { let j; try { j = JSON.parse(String(t).trim()); } catch { j = null; } const ok = j && typeof j.jeton === 'string' && typeof j.login === 'string' && typeof j.url === 'string' && urlHost(j.url); S.qr = ok ? { jeton: j.jeton, login: j.login, url: j.url } : null; $('#qrOk').textContent = ok ? `QR code reconnu (${urlHost(j.url)}). Saisis maintenant ton code à 4 chiffres.` : ''; return !!ok; }
  const qrIn = (t) => { const ok = setQr(t); if (ok) { if (/^\d{4}$/.test($('#pin').value.trim())) setTimeout(doLogin, 0); else $('#pin').focus(); } return ok; };
  $('#pin').oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); if (e.target.value.length === 4 && S.qr) doLogin(); };
  addEventListener('paste', async (e) => { if (S.m !== 'qr' || $('#login').classList.contains('hidden')) return; const f = [...(e.clipboardData ? e.clipboardData.files : [])].find((x) => x.type.startsWith('image/')); if (!f) return; e.preventDefault(); err(''); try { const t = await decodeImage(f); if (!(t && qrIn(t))) err('QR code Pronote non reconnu dans cette image : essaie une capture plus nette.'); } catch { err('Image illisible : essaie une autre capture.'); } });
  async function decodeImage(file) {
    const bmp = await createImageBitmap(file), sc = Math.min(1, 1400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), r = window.jsQR && jsQR(d.data, d.width, d.height, { inversionAttempts: 'attemptBoth' });
    return r && r.data;
  }
  $('#qrFile').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; err(''); try { const t = await decodeImage(f); if (t && qrIn(t)) $('#qrText').value = ''; else err('QR code Pronote non reconnu dans cette image : essaie une capture plus nette, ou colle son contenu.'); } catch { err('Image illisible : essaie un autre format ou colle le contenu du QR code.'); } };
  $('#qrText').oninput = (e) => { if (e.target.value.trim()) qrIn(e.target.value); else { S.qr = null; $('#qrOk').textContent = ''; } };
  function camStop() { clearInterval(S.scan); S.scan = null; if (S.stream) S.stream.getTracks().forEach((t) => t.stop()); S.stream = null; const v = $('#qrVideo'); v.srcObject = null; v.classList.add('hidden'); }
  $('#qrCam').onclick = async () => {
    if (S.stream) return camStop(); err('');
    try { S.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); } catch { return err('Caméra indisponible ou refusée : importe une image du QR code à la place.'); }
    const v = $('#qrVideo'); v.srcObject = S.stream; v.classList.remove('hidden'); await v.play().catch(() => {});
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
    S.scan = setInterval(() => { if (!v.videoWidth) return; c.width = v.videoWidth; c.height = v.videoHeight; x.drawImage(v, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), r = window.jsQR && jsQR(d.data, d.width, d.height); if (r && qrIn(r.data)) { $('#qrText').value = ''; camStop(); } }, 250);
  };
  // Adresse collée depuis le navigateur : on ne garde que la racine de Pronote (« …/pronote/ »), sans eleve.html ni paramètres.
  const normUrl = (v) => { let t = String(v || '').trim(); if (!t) return ''; if (!/^https?:\/\//i.test(t)) t = 'https://' + t; try { const u = new URL(t), i = u.pathname.toLowerCase().indexOf('/pronote'); return u.origin + (i >= 0 ? u.pathname.slice(0, i) + '/pronote/' : u.pathname.replace(/[^/]*$/, '')); } catch { return t; } };
  const chosen = (name, u) => { const c = $('#chosen'); c.textContent = (name ? name + ' · ' : '') + urlHost(u); c.classList.toggle('hidden', !u); };
  async function runCheck() {
    const out = $('#chkOut'), u = normUrl($('#url').value); if (!u) return; $('#url').value = u; out.textContent = 'Vérification…';
    try {
      const r = await PN.instance(u);
      out.textContent = `${r.name || 'Établissement trouvé'} · comptes : ${r.accounts.join(', ') || '–'}.`; chosen(r.name, u);
      if (r.cas) setMethod('qr', 'Ton établissement utilise l\'ENT : la connexion par identifiant serait refusée. Utilise le QR code (une seule fois par appareil).');
    } catch (e) { out.textContent = e.message; }
  }
  $('#chk').onclick = runCheck;
  $('#url').onchange = runCheck;
  const showSchools = (r) => { S.schools = r.schools; $('#schools').innerHTML = r.schools.map((s, i) => `<button type="button" class="sch" data-s="${i}">${esc(s.name)}<small>${esc(String(s.postal || ''))} · ${esc(String(s.km))} km</small></button>`).join('') || '<p class="mute">Aucun établissement trouvé : essaie une ville voisine ou saisis l\'adresse à la main.</p>'; };
  const findAt = async (lat, lon, postal) => { try { const r = await PN.geo(lat, lon); if (postal) r.schools = [...r.schools.filter((x) => String(x.postal) === postal), ...r.schools.filter((x) => String(x.postal) !== postal)]; showSchools(r); } catch (e) { $('#schools').innerHTML = `<p class="err">${esc(e.message)}</p>`; } };
  $('#geo').onclick = () => {
    const box = $('#schools'); box.textContent = '';
    if (!navigator.geolocation) return (box.textContent = 'Position indisponible sur cet appareil : cherche par ville ou code postal.');
    box.innerHTML = '<p class="mute">Recherche des établissements proches…</p>';
    navigator.geolocation.getCurrentPosition((p) => findAt(p.coords.latitude, p.coords.longitude), () => { box.innerHTML = '<p class="mute">Position refusée : cherche par ville ou code postal.</p>'; }, { timeout: 15e3 });
  };
  async function byCity() {
    const q = $('#city').value.trim(), box = $('#schools'); if (q.length < 2) return;
    box.innerHTML = '<p class="mute">Recherche…</p>';
    try {
      // Base Adresse nationale : un code postal d'arrondissement (13009…) y est localisé précisément ; la base des communes ne donne que le centre-ville.
      let pt = null; const cp = /^\d{5}$/.test(q);
      try {
        const r = await fetch('https://api-adresse.data.gouv.fr/search/?' + new URLSearchParams({ q, type: 'municipality', limit: '1' })), f = r.ok && ((await r.json()).features || [])[0];
        if (f && f.geometry && f.geometry.coordinates) pt = { lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0] };
      } catch { /* secours ci-dessous */ }
      if (!pt) {
        try {
          const r = await fetch('https://geo.api.gouv.fr/communes?' + new URLSearchParams(cp ? { codePostal: q, fields: 'nom,centre', format: 'json' } : { nom: q, fields: 'nom,centre', boost: 'population', limit: '1' }));
          const c = r.ok && ((await r.json())[0] || {}).centre; if (c && c.coordinates) pt = { lat: c.coordinates[1], lon: c.coordinates[0] };
        } catch { /* secours ci-dessous */ }
      }
      if (!pt && !/^\d+$/.test(q)) {
        const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?' + new URLSearchParams({ name: q, count: 1, language: 'fr', countryCode: 'FR', format: 'json' })), x = r.ok && ((await r.json()).results || [])[0];
        if (x) pt = { lat: x.latitude, lon: x.longitude };
      }
      if (!pt) return (box.innerHTML = '<p class="mute">Ville ou code postal introuvable : vérifie la saisie, ou utilise « Autour de moi ».</p>');
      await findAt(pt.lat, pt.lon, cp ? q : '');
    } catch { box.innerHTML = '<p class="err">Recherche indisponible : réessaie, ou saisis l\'adresse à la main.</p>'; }
  }
  $('#cityGo').onclick = byCity;
  $('#city').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); byCity(); } };
  $('#schools').addEventListener('click', (e) => { const b = e.target.closest('[data-s]'); if (!b) return; const s = S.schools[+b.dataset.s]; $('#url').value = s.url; $('#schools').textContent = ''; chosen(s.name, s.url); $('#id').focus(); runCheck(); });
  /* ---------- Établissement mémorisé (conservé après la déconnexion) et lien d'invitation ---------- */
  const SCHOOL = 'pn-school';
  const savedSchool = () => { const x = store.get(SCHOOL, null); return x && typeof x.url === 'string' && urlHost(x.url) ? x : null; };
  // Seules les adresses hébergées par Index Éducation passent dans un lien : un lien piégé ne peut pas pré-remplir un faux serveur.
  const shareable = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && !x.port && !x.username && x.hostname.endsWith('.index-education.net'); } catch { return false; } };
  function invite() {
    const sch = savedSchool(), link = location.origin + location.pathname + (sch && shareable(sch.url) ? '#etab=' + encodeURIComponent(sch.url) : '');
    openShare(link, 'Teste EDUNOTA avec ton compte Pronote :');
  }
  // Établissement connu : seuls l'identifiant et le mot de passe (ou le QR code) restent affichés.
  const quick = (on, kind) => { $('#login').classList.toggle('quick', on); $('#login').classList.toggle('haskind', on && !!kind); if (kind) $('#kind').value = kind; };
  function forgetSchool() {
    try { localStorage.removeItem(SCHOOL); } catch { /* ignoré */ }
    const l = lastLogin(); delete l.url; delete l.id; delete l.m; store.set(LAST, l);
    $('#url').value = ''; $('#id').value = ''; $('#pw').value = ''; chosen('', ''); quick(false); setMethod('choice');
  }
  // Ouverture par un lien d'invitation : établissement pré-rempli, puis vérifié.
  function fromLink() {
    const m = /^#etab=(.+)$/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    let u = ''; try { u = decodeURIComponent(m[1]); } catch { return; }
    if (!shareable(u)) return;
    $('#url').value = u; chosen('', u); quick(true); setMethod('credentials'); runCheck();
  }
  async function doLogin() {
    if (S.m === 'choice') return;
    err(''); let f;
    if (S.m === 'qr') {
      if (!S.qr && !setQr($('#qrText').value)) return err('Scanne, importe ou colle d\'abord le QR code Pronote.');
      const pin = $('#pin').value.trim(); if (!/^\d{4}$/.test(pin)) return err('Saisis le code à 4 chiffres choisi dans Pronote.');
      f = { qr: S.qr, pin };
    } else {
      const url = normUrl($('#url').value), id = $('#id').value.trim(), pw = $('#pw').value;
      if (!url || !id || !pw) return err('Renseigne l\'adresse Pronote, ton identifiant et ton mot de passe.');
      f = { url, username: id, password: pw, kind: $('#kind').value };
    }
    const go = $('#go'); go.disabled = true; go.textContent = 'Connexion…'; const slow = setTimeout(() => err('Le relais se réveille : cela peut prendre jusqu\'à une minute…'), 6e3);
    try { await PN.login(S.m, f, $('#keep').checked); }
    catch (e) { clearTimeout(slow); go.disabled = false; go.textContent = 'Se connecter'; return err(e.message + (S.m === 'credentials' ? (e.code === 'creds' ? ' Vérifie aussi le type de compte (Élève ou Parent).' : '') + ' Si ton établissement utilise l\'ENT, utilise plutôt le QR code.' : '')); }
    clearTimeout(slow); go.disabled = false; go.textContent = 'Se connecter';
    store.set(LAST, S.m === 'credentials' ? { m: 'credentials', url: $('#url').value.trim(), id: $('#id').value.trim() } : { ...lastLogin(), m: 'qr' });
    const used = PN.refresh?.url || f.url || f.qr?.url; if (used) store.set(SCHOOL, { name: U().school || '', url: used, kind: PN.refresh && PN.refresh.kind ? String(PN.refresh.kind) : S.m === 'credentials' ? f.kind : undefined });
    $('#pw').value = ''; $('#pin').value = ''; $('#qrText').value = ''; $('#qrOk').textContent = ''; S.qr = null; $('#pw').type = 'password'; camStop(); err('');
    enter();
  }
  $('#go').onclick = doLogin;
  $('#login').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); doLogin(); } });
  $('#demo').onclick = async () => { err(''); try { await PN.startDemo(); $('#pw').value = ''; $('#pin').value = ''; $('#qrText').value = ''; S.qr = null; enter(); } catch (e) { err(e.message); } };

  document.addEventListener('click', (e) => { if (e.target.closest('#share')) invite(); });
  $('#changeSchool').onclick = forgetSchool;
  loginInit();
  fromLink();
  (async () => { // reprise de session (relais encore ouvert, ou jeton enregistré sur cet appareil)
    if (window.Fam && Fam.wantsAdd()) { Fam.clear('pn'); await PN.logout(); return; }
    const keep = PN.stored(), tried = keep || sessionStorage.getItem('pn-sid');
    if (!tried) return;
    $('#loginErr').textContent = 'Reprise de ta session…';
    try { const u = await PN.resume(); err(''); if (u) enter(); else if (window.Fam) Fam.clear('pn'); } catch (e) { err(e.code === 'creds' ? 'Reconnexion impossible : reconnecte-toi.' : e.message); }
  })();
})();

// Menus déroulants : avant l'ouverture, on libère de la place sous le menu pour qu'il s'ouvre toujours vers le bas.
(() => {
  if (!CSS.supports('appearance', 'base-select')) return;
  const reset = () => { document.body.style.paddingBottom = ''; };
  const room = (e) => {
    if (e.type === 'keydown' && !['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const s = e.target.closest && e.target.closest('select');
    if (!s) { reset(); return; }
    if (e.target !== s) return; // clic sur une option : ne rien déplacer
    const need = Math.min(320, s.options.length * 40 + 16), free = innerHeight - s.getBoundingClientRect().bottom;
    if (free >= need) return;
    document.body.style.paddingBottom = need + 'px';
    scrollBy({ top: need - free, behavior: 'instant' });
  };
  document.addEventListener('pointerdown', room, true);
  document.addEventListener('keydown', room, true);
  document.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') reset(); });
})();
