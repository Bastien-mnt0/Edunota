// ---------- Onglet Bulletin : le PDF officiel (Documents > Notes) retranscrit, avec les récompenses du trimestre ----------
// Route : POST /v3/elevesDocuments.awp?archive=&verbe=get → data.notes = [{ id, libelle, date, type }]. Tout le PDF est lu dans le navigateur.
// Pronote fournit window.BulHost (ses propres outils et la lecture du bulletin) ; sur École Directe, on prend ceux d'app.js.
(({ S, $, esc, store, modal, openTab, openShare, menuLoadScript, isParent, api, fileBlob, list: hostList, load: hostLoad, userKey, firstName, sync, syncText, account }) => {
  // Statistiques Umami, comme dans analytics.js : noms d'actions fixes uniquement, jamais de note, de nom ni d'autre donnée scolaire
  const stat = (name) => { try { if (window.umami) window.umami.track(name); } catch {} };
  const B = { key: null, docs: [], cur: 0, view: 'bulletin', data: new Map() };
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  const lsKey = (k) => k + (S.demo ? ':demo' : '');
  const tabBtn = () => document.querySelector('[data-tab="bulletin"]');
  const num = (s) => { const m = /^\s*(\d{1,2}(?:[.,]\d+)?)\s*$/.exec(s || ''); return m && +m[1].replace(',', '.') <= 20 ? +m[1].replace(',', '.') : null; };
  const fr = (n) => (n == null ? '–' : n.toLocaleString('fr-FR', { maximumFractionDigits: 2 }));
  const mean = (a) => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : null);

  // ----- Liste des bulletins : l'onglet n'apparaît que s'il y en a au moins un -----
  window.bulSync = async () => {
    const key = userKey ? userKey() : S.eleve && !isParent() ? String(S.eleve.id) + (S.demo ? ':demo' : '') : '';
    if (key === B.key) return;
    Object.assign(B, { key, docs: [], cur: 0, view: 'bulletin' }); B.data.clear();
    tabBtn().classList.add('hidden');
    if (!key) return;
    migrate();
    changed();
    try {
      let docs;
      if (hostList) docs = await hostList();
      else if (S.demo) docs = [{ id: 'demo', libelle: '1er Trimestre (exemple)' }];
      else {
        const r = await api('/v3/elevesDocuments.awp?archive=&verbe=get', {});
        if (r.code !== 200) throw new Error(r.message || 'code ' + r.code);
        docs = ((r.data && r.data.notes) || []).filter((d) => d && d.id != null)
          .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
      }
      if (B.key !== key) return; // changement d'élève entre-temps
      B.docs = docs;
      tabBtn().classList.toggle('hidden', !docs.length);
      openWaiting();
      announce();
    } catch (e) { console.warn('Bulletin :', e.message); B.key = null; }
  };

  // ----- Lecture du PDF : on se repère sur les en-têtes du tableau, et chaque ligne se termine par le nom du professeur -----
  function parse(items) {
    const find = (re, ok = () => true) => items.find((i) => re.test(i.s) && ok(i));
    const hE = find(/^Elève$/i), hA = find(/^Appréciations$/i);
    if (!hE || !hA) return null;
    const mid = (i) => i.x + i.w / 2;
    const hC = find(/^Class/i, (i) => i.x > hE.x && i.x < hA.x && Math.abs(i.y - hE.y) < 20);
    const stars = [find(/^\*$/, (i) => Math.abs(i.y - hE.y) < 20), find(/^\*\*$/, (i) => Math.abs(i.y - hE.y) < 20)];
    if (!hC || !stars[0] || !stars[1]) return null;
    const cols = [['eleve', mid(hE)], ['nb', mid(stars[0])], ['classe', mid(hC)], ['nbc', mid(stars[1])]];
    const end = find(/Nombre de devoirs|^Moyenne Tronc/i, (i) => i.y > hE.y);
    const textStart = mid(stars[1]) + 7, left = hE.x - 4;
    const join = (list) => {
      const a = [...list].sort((p, q) => (Math.abs(p.y - q.y) < 3 ? p.x - q.x : p.y - q.y));
      return a.map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim();
    };
    const body = items.filter((i) => i.y > hE.y + 10 && (!end || i.y < end.y - 4));
    const profs = body.filter((i) => i.x < left && /^(M\.|Mme|Mlle|Mr)/.test(i.s)).sort((a, b) => a.y - b.y);
    let top = hE.y + 10;
    const matieres = profs.map((p) => {
      const band = body.filter((i) => i.y > top && i.y <= p.y + 3);
      top = p.y + 3;
      const m = { nom: join(band.filter((i) => i.x < left && i !== p)), prof: p.s.replace(/\s*-\s*(Mme|M\.)?\s*$/, ''), eleve: null, classe: null, texte: join(band.filter((i) => i.x >= textStart)) };
      for (const i of band.filter((i) => i.x >= left && i.x < textStart)) {
        const c = cols.reduce((a, b) => (Math.abs(b[1] - mid(i)) < Math.abs(a[1] - mid(i)) ? b : a))[0];
        if (c === 'eleve' || c === 'classe') m[c] = num(i.s) ?? m[c];
      }
      return m;
    }).filter((m) => m.nom);
    if (matieres.length < 3) return null;
    const sameLine = (re) => {
      const l = find(re);
      return l ? items.filter((i) => Math.abs(i.y - l.y) < 4 && i.x > l.x + l.w - 2).sort((a, b) => a.x - b.x).map((i) => num(i.s)).filter((n) => n != null) : [];
    };
    const count = (re) => { const l = find(re); const v = l && items.find((i) => Math.abs(i.y - l.y) < 4 && i.x > l.x + l.w && /^\d+$/.test(i.s)); return v ? +v.s : null; };
    const hPP = find(/^Professeur Principal/i), hPr = find(/^Préfet|^Appréciation (du|générale)/i), hCh = find(/CHEF D.ETABLISSEMENT/i);
    const all = items.map((i) => i.s).join(' ');
    const tc = sameLine(/^Moyenne Tronc/i), sp = sameLine(/^Moyenne Spécialit/i), op = sameLine(/^Moyenne Option/i);
    return {
      titre: (/\d\s*(?:er|e|ème)\s+(?:Trimestre|Semestre)/i.exec(all) || ['Bulletin'])[0],
      annee: (/20\d\d\s*-\s*20\d\d/.exec(all) || [''])[0],
      matieres,
      moyennes: [['Tronc commun', tc], ['Spécialités', sp], ['Options', op]].filter((x) => x[1].length).map(([n, v]) => ({ n, eleve: v[0], classe: v[1] ?? null })),
      absences: count(/Absence\(s\)/i), retards: count(/^Retard\(s\)/i),
      pp: hPP ? join(items.filter((i) => i.y > hPP.y + 4 && i.y < (hPr ? hPr.y - 4 : hPP.y + 70))) : '',
      conseil: hPr ? join(items.filter((i) => i.y > hPr.y + 4 && i.y < hPr.y + 90 && (!hCh || i.x < hCh.x - 40))) : '',
    };
  }

  async function read(doc) {
    if (hostLoad) return hostLoad(doc);
    if (S.demo) return { data: DEMO_BUL, url: null };
    if (B.data.has(doc.id)) return B.data.get(doc.id);
    const f = await fileBlob({ id: doc.id, type: doc.type || 'Note', name: (doc.libelle || 'bulletin') + '.pdf' });
    await menuLoadScript(PDFJS + 'pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js';
    let data = null;
    try {
      const buf = await (await fetch(f.url)).arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise;
      const items = [];
      for (let p = 1, off = 0; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p), h = page.view[3];
        for (const t of (await page.getTextContent()).items) if (t.str.trim()) items.push({ s: t.str.trim(), x: t.transform[4], y: off + h - t.transform[5], w: t.width });
        off += h;
      }
      data = parse(items);
    } catch (e) { console.warn('Lecture du bulletin :', e.message); }
    const out = { data, url: f.url };
    B.data.set(doc.id, out);
    return out;
  }

  // ----- Récompenses : [id, nom, explication, seuils bronze/argent/or, valeur mesurée, phrase] -----
  const TIERS = ['', 'Bronze', 'Argent', 'Or'];
  const subj = (d, re) => d.matieres.filter((m) => re.test(m.nom) && m.eleve != null).map((m) => m.eleve);
  const graded = (d) => d.matieres.filter((m) => m.eleve != null);
  const vsClass = (d) => graded(d).filter((m) => m.classe != null);
  const BADGES = [
    ['sommet', 'Au sommet', 'Ta meilleure moyenne du trimestre', [16, 18, 19.5], (d) => Math.max(...graded(d).map((m) => m.eleve)), (v) => `${fr(v)}/20`],
    ['peloton', 'Devant le peloton', 'Part des matières au-dessus de la classe', [60, 85, 100], (d) => { const a = vsClass(d); return a.length ? Math.round(100 * a.filter((m) => m.eleve > m.classe).length / a.length) : null; }, (v) => `${v} % des matières`],
    ['echappee', 'L’échappée', 'Ta plus grosse avance sur la classe', [2, 4, 6], (d) => Math.max(...vsClass(d).map((m) => m.eleve - m.classe)), (v) => `+${fr(Math.round(v * 10) / 10)} points`],
    ['specialiste', 'Spécialiste', 'Moyenne des spécialités', [14, 16, 18], (d) => d.moyennes.find((m) => m.n === 'Spécialités')?.eleve, (v) => `${fr(v)}/20`],
    ['labo', 'Tête chercheuse', 'Moyenne des matières scientifiques', [14, 16, 18], (d) => mean(subj(d, /MATH|PHYSIQUE-CH|SCIENTIF|SVT|TERRE|NUMERIQUE|INGENIEUR/i)), (v) => `${fr(Math.round(v * 10) / 10)}/20`],
    ['plume', 'La plume', 'Français, histoire et philosophie', [12, 14, 16], (d) => mean(subj(d, /FRAN[CÇ]AIS|HISTOIRE|PHILO|HUMANIT|LITT/i)), (v) => `${fr(Math.round(v * 10) / 10)}/20`],
    ['globe', 'Globe-trotteur', 'Ta langue vivante la moins forte, sur au moins deux', [14, 16, 18], (d) => { const a = subj(d, /ANGLAIS|ESPAGNOL|ALLEMAND|ITALIEN|CHINOIS|PORTUGAIS|ARABE|RUSSE/i); return a.length > 1 ? Math.min(...a) : null; }, (v) => `${fr(v)}/20 minimum`],
    ['athlete', 'Athlète', 'Moyenne en sport', [14, 16, 18], (d) => mean(subj(d, /SPORT|\bEPS\b/i)), (v) => `${fr(v)}/20`],
    ['present', 'Toujours là', 'Absences et retards', [-4, -2, 0], (d) => (d.absences == null || d.retards == null ? null : -(d.absences + d.retards)), (v) => (v === 0 ? 'Zéro absence, zéro retard' : `${-v} au total`)],
    ['ovation', 'L’ovation', 'Ce que dit le conseil de classe', [1, 2, 3], (d) => { const t = d.conseil + ' ' + d.pp; return /félicit/i.test(t) ? 3 : /excellent/i.test(t) ? 2 : /très bon|encourage|satisfaisant/i.test(t) ? 1 : 0; }, (v) => ['', 'Encouragements', 'Excellent trimestre', 'Félicitations'][v]],
  ];
  // phrase « ce que tu as fait » et libellé d'un palier, par récompense
  const n1 = (v) => fr(Math.round(v * 10) / 10);
  const SAY = {
    sommet: [(v) => `Ta meilleure matière est à ${fr(v)}/20`, (s) => `${fr(s)}/20`],
    peloton: [(v) => `Tu dépasses la classe dans ${v} % de tes matières`, (s) => `${s} %`],
    echappee: [(v) => `Jusqu’à ${n1(v)} points de plus que la classe dans une matière`, (s) => `${s} points d’avance`],
    specialiste: [(v) => `${fr(v)}/20 de moyenne en spécialités`, (s) => `${s}/20`],
    labo: [(v) => `${n1(v)}/20 en maths, sciences et informatique`, (s) => `${s}/20`],
    plume: [(v) => `${n1(v)}/20 en français, histoire et philo`, (s) => `${s}/20`],
    globe: [(v) => `Au moins ${fr(v)}/20 dans chacune de tes langues`, (s) => `${s}/20 partout`],
    athlete: [(v) => `${fr(v)}/20 en sport`, (s) => `${s}/20`],
    present: [(v) => (v === 0 ? 'Aucune absence et aucun retard' : `${-v} absences ou retards en tout`), (s) => (s === 0 ? 'zéro absence ni retard' : `${-s} au maximum`)],
    ovation: [(v) => ['', 'Le conseil de classe t’encourage', 'Le conseil juge ton trimestre excellent', 'Le conseil de classe te félicite'][v], (s) => ['', 'des encouragements', 'la mention « excellent »', 'des félicitations'][s]],
  };
  const earned = (d) => BADGES.map(([id, nom, info, seuils, val]) => {
    const v = val(d), ok = v != null && Number.isFinite(v), tier = ok ? seuils.filter((s) => v >= s).length : 0;
    const [say, step] = SAY[id], next = tier < 3 ? `${TIERS[tier + 1]} à partir de : ${step(seuils[tier])}` : 'Palier maximum atteint';
    return { id, nom, info, tier, has: ok, detail: ok && (tier || v > 0) ? say(v) : '', next };
  });
  const ICONS = {
    sommet: 'M2 21l7-11 4 6 2.5-3.5L22 21zM9 10V3l5 2-5 2',
    peloton: 'M2 21h20M3 21v-6h6v6M9 21v-10h6v10M15 21v-8h6v8M12 2l1 2.2 2.4.3-1.8 1.6.5 2.4L12 7.300l-2.100 1.200.5-2.400-1.800-1.600 2.400-.3z',
    echappee: 'M12 2c4 2.500 5 7 4 13H8C7 9 8 4.500 12 2zM8 11l-3 3v4l3.500-2M16 11l3 3v4l-3.500-2M10 18l2 4 2-4M12 7a2 2 0 100 4 2 2 0 000-4z',
    specialiste: 'M20.500 9.500A9 9 0 1114.500 3.500M16.800 11a5 5 0 11-3.8-3.800M12 12l5-5M17 7V3.500L19.500 2v2.500H22L20.500 7z',
    labo: 'M12 10.500a1.500 1.500 0 100 3 1.500 1.500 0 000-3zM2 12a10 4 0 1020 0a10 4 0 10-20 0M7 3.340a10 4 60 1010 17.320a10 4 60 10-10-17.320M17 3.340a10 4 120 10-10 17.320a10 4 120 1010-17.320',
    plume: 'M20 3c-8 0-13 5-13 12v3c8 0 13-6 13-15zM4 21L16 8M8 14h5M10 10.500h4.500',
    globe: 'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c-3 2.500-4 5.500-4 9s1 6.500 4 9c3-2.500 4-5.500 4-9s-1-6.500-4-9',
    athlete: 'M12 6a8 8 0 100 16 8 8 0 000-16zM12 14l3.500-3.500M9.500 2h5M12 2v4M18 7l1.500-1.500',
    present: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8.500 15l2.500 2.500 4.500-5',
    ovation: 'M7 3h10v6a5 5 0 01-10 0zM7 5H4a3 3 0 003.500 5M17 5h3a3 3 0 01-3.500 5M12 14v4M8 21h8M9.500 18h5M12 5.500l.8 1.700 1.700.2-1.300 1.200.4 1.800-1.600-.9-1.600.9.4-1.800-1.300-1.200 1.700-.2z',
  };
  const METAL = [['#5b6472', '#3a414c'], ['#ffc9a0', '#9a5228'], ['#f4f8fc', '#8794a5'], ['#ffe889', '#c18600']]; // verrouillée, bronze, argent, or
  const HEX = 'M21 3.700q3-1.700 6 0l14.500 8.400q3 1.700 3 5.200v17.400q0 3.500-3 5.200L27 48.300q-3 1.700-6 0L6.500 39.900q-3-1.700-3-5.200V17.300q0-3.500 3-5.200z';
  const INNER = 'translate(24 26) scale(.82) translate(-24 -26)';
  let gid = 0;
  const medal = (id, tier) => {
    const g = 'bulg' + ++gid, [hi, lo] = METAL[tier], pips = Array.from({ length: tier }, (_, i) => `<circle cx="${24 + (i - (tier - 1) / 2) * 5}" cy="41" r="1.600" fill="${hi}"/>`).join('');
    return `<svg class="bul-medal t${tier}" viewBox="0 0 48 52" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${lo}"/><stop offset="1" stop-color="${hi}"/></linearGradient></defs>
      <path d="${HEX}" fill="url(#${g})"/><path d="${HEX}" transform="${INNER}" fill="#141920" stroke="${lo}" stroke-width="1"/>
      <g transform="translate(13.200 ${tier ? 13.500 : 15.200}) scale(.9)" fill="none" stroke="${tier ? hi : '#8b95a3'}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[id]}"/></g>${pips}</svg>`;
  };

  // ----- Défi entre amis : un code compact, placé dans le lien (après #, il n'est jamais envoyé à un serveur) -----
  const b64 = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  function decode(text) {
    try {
      const raw = String(text).trim().split('#defi=').pop().split(/\s/)[0];
      if (raw.length > 900) return null;
      const [v, nom, periode, badges, moy, uid, reply] = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));
      if (v !== 1 || typeof nom !== 'string' || typeof periode !== 'string' || !Array.isArray(badges)) return null;
      const tiers = {};
      for (const [id, , , ] of BADGES) { const hit = badges.find((b) => Array.isArray(b) && b[0] === id); if (hit && [1, 2, 3].includes(hit[1])) tiers[id] = hit[1]; }
      const ok = (n) => (typeof n === 'number' && n >= 0 && n <= 20 ? n : null);
      return { uid: typeof uid === 'string' ? uid.slice(0, 16) : '', reply: reply === 1, nom: nom.slice(0, 20) || 'Ami', periode: periode.slice(0, 40), tiers, moy: Array.isArray(moy) ? [ok(moy[0]), ok(moy[1])] : null };
    } catch { return null; }
  }
  // Les amis, le nom et l'identifiant appartiennent au compte connecté (ils sont synchronisés avec lui).
  const acct = () => (account ? account() : S.eleve ? String(S.eleve.id) + (S.demo ? ':demo' : '') : '');
  const mine = (k) => k + ':' + acct();
  const friends = () => store.get(mine('ed-bul-amis'), []);
  const keyOf = (f) => (f.uid || f.nom) + '|' + f.periode;
  const tombs = () => store.get(mine('ed-bul-del'), {});
  const changed = () => { if (sync && !S.demo) sync(); };
  const addFriend = (f) => {
    const del = tombs(); delete del[keyOf(f)]; store.set(mine('ed-bul-del'), del);
    store.set(mine('ed-bul-amis'), [{ ...f, reply: false, t: Date.now() }, ...friends().filter((x) => keyOf(x) !== keyOf(f))].slice(0, 30));
    changed();
  };
  const removeFriend = (f) => {
    store.set(mine('ed-bul-del'), { ...tombs(), [keyOf(f)]: Date.now() });
    store.set(mine('ed-bul-amis'), friends().filter((x) => keyOf(x) !== keyOf(f)));
    changed();
  };
  const profile = (k, v) => { store.set(mine(k), v); store.set(mine('ed-bul-maj'), Date.now()); changed(); };

  // Ancien stockage commun à l'appareil : rattaché une fois au premier compte qui se connecte.
  function migrate() {
    if (S.demo || !acct()) return;
    for (const k of ['ed-bul-amis', 'ed-bul-uid', 'ed-bul-nom', 'ed-bul-moy']) {
      const old = store.get(k, null);
      if (old == null) continue;
      if (store.get(mine(k), null) == null) store.set(mine(k), old);
      store.set(k, null);
    }
  }

  // ----- Synchronisation : fusion de la copie distante et de l'appareil (le changement le plus récent gagne ; un retrait est mémorisé) -----
  function merge(remote) {
    if (!acct() || S.demo) return remote;
    migrate();
    const r = remote && typeof remote === 'object' ? remote : {}, time = (t) => (Number.isFinite(t) && t > 0 && t <= Date.now() + 864e5 ? t : 0);
    const theirs = (Array.isArray(r.amis) ? r.amis : []).slice(0, 60).map((f) => {
      if (!f || typeof f.tiers !== 'object') return null; // même vérification qu'une invitation
      const ok = decode(b64([1, f.nom, f.periode, Object.entries(f.tiers || {}), f.moy, f.uid, 0]));
      return ok && { ...ok, t: time(f.t) };
    }).filter(Boolean);
    const del = {}, limit = Date.now() - 180 * 864e5;
    for (const [k, t] of [...Object.entries(r.del && typeof r.del === 'object' ? r.del : {}), ...Object.entries(tombs())]) if (k.length < 80 && time(t) > limit) del[k] = Math.max(del[k] || 0, t);
    const byKey = new Map();
    for (const f of [...theirs, ...friends()]) { const k = keyOf(f), had = byKey.get(k); if (!had || (f.t || 0) > (had.t || 0)) byKey.set(k, f); }
    const amis = [...byKey.values()].filter((f) => !(del[keyOf(f)] >= (f.t || 0))).sort((a, b) => (b.t || 0) - (a.t || 0) || keyOf(a).localeCompare(keyOf(b))).slice(0, 30);
    const them = r.moi && typeof r.moi === 'object' ? r.moi : {}, mineT = store.get(mine('ed-bul-maj'), 0);
    // l'identifiant déjà enregistré en ligne l'emporte, pour que tous tes appareils soient la même personne chez tes amis
    if (/^[0-9a-f]{12}$/.test(them.uid)) store.set(mine('ed-bul-uid'), them.uid);
    if (time(them.t) > mineT) {
      if (typeof them.nom === 'string' && them.nom) store.set(mine('ed-bul-nom'), them.nom.slice(0, 20));
      store.set(mine('ed-bul-moy'), them.moy === true);
      store.set(mine('ed-bul-maj'), them.t);
    }
    const before = JSON.stringify(friends().map((f) => [keyOf(f), f.t]));
    store.set(mine('ed-bul-amis'), amis); store.set(mine('ed-bul-del'), del);
    if (before !== JSON.stringify(amis.map((f) => [keyOf(f), f.t]))) setTimeout(repaint, 0);
    const uid = store.get(mine('ed-bul-uid'), '');
    if (!amis.length && !Object.keys(del).length && !uid && !remote) return remote; // rien à enregistrer
    return { amis, del, moi: { uid, nom: store.get(mine('ed-bul-nom'), ''), moy: store.get(mine('ed-bul-moy'), false), t: store.get(mine('ed-bul-maj'), 0) } };
  }
  let shown = null;
  const repaint = () => { if (shown && S.tab === 'bulletin' && B.view === 'amis' && $('#bulCode') && !$('#bulCode').value) render(shown); };
  window.bulSocial = { merge, status: () => { if ($('#bulSyncText')) $('#bulSyncText').textContent = syncText(); } };
  const periodOf = (d) => `${d.titre} ${d.annee}`.trim();
  const score = (t) => Object.values(t).reduce((a, b) => a + b, 0);
  const myMoy = (d) => [['Tronc commun', 'Moyenne générale'], ['Spécialités']].map((names) => d.moyennes.find((m) => names.includes(m.n))?.eleve ?? null);

  // ----- Invitations : lien, QR code, réponse -----
  const myUid = () => { let u = store.get(mine('ed-bul-uid'), ''); if (!u) { u = Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join(''); store.set(mine('ed-bul-uid'), u); changed(); } return u; };
  const who = () => (firstName ? firstName() : (S.eleve && S.eleve.prenom) || '');
  const myName = () => store.get(mine('ed-bul-nom'), who()) || 'Un ami';
  const myLink = (d, reply) => location.origin + location.pathname + '#defi=' + b64([1, myName(), periodOf(d), earned(d).filter((b) => b.tier).map((b) => [b.id, b.tier]), store.get(mine('ed-bul-moy'), false) ? myMoy(d) : null, myUid(), reply ? 1 : 0]);
  const qr = async (text) => { await menuLoadScript('qr-gen.js?v=2'); qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8']; const q = qrcode(0, 'M'); q.addData(text); q.make(); return q; };

  async function invite(d, friend) {
    const link = myLink(d, !!friend), q = await qr(link);
    $('#mtitle').textContent = friend ? `${friend.nom} est dans ton classement` : 'Mon invitation';
    $('#mbody').innerHTML = `<p>${friend ? `Pour que <b>${esc(friend.nom)}</b> t’ait aussi, fais-lui scanner ce code ou envoie-lui ta réponse.` : 'Fais scanner ce code à un ami, ou envoie-lui le lien.'}</p>
      <img class="bul-qr" alt="QR code de ton invitation" src="${q.createDataURL(6, 24)}">
      <button type="button" id="bulSend">${friend ? 'Envoyer ma réponse' : 'Envoyer le lien'}</button>`;
    stat(friend ? 'invitation-reponse-affichee' : 'invitation-affichee');
    $('#bulSend').onclick = () => stat('invitation-envoyee') || openShare(link, friend ? `${myName()} a accepté ton défi ! Ouvre ce lien pour l’ajouter :` : `${myName()} te défie ! Compare tes récompenses sur EDUNOTA :`, friend ? 'Envoyer ma réponse' : 'Inviter un ami');
    modal.open(true);
  }

  // ----- Sauvegarde des amis (autre appareil, navigateur effacé) : tout tient dans un lien, rien n'est stocké sur un serveur -----
  const squeeze = async (bytes, Stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('deflate-raw'))).arrayBuffer());
  async function backupLink() {
    const data = [myUid(), store.get(mine('ed-bul-nom'), who()), store.get(mine('ed-bul-moy'), false) ? 1 : 0, friends().map((f) => [f.uid, f.nom, f.periode, Object.entries(f.tiers), f.moy])];
    const z = await squeeze(new TextEncoder().encode(JSON.stringify(data)), CompressionStream);
    return location.origin + location.pathname + '#amis=' + btoa(String.fromCharCode(...z)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  async function readBackup(text) {
    try {
      const raw = String(text).trim().split('#amis=').pop().split(/\s/)[0];
      if (raw.length > 20000) return null;
      const bytes = Uint8Array.from(atob(raw.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
      const [uid, nom, moy, list] = JSON.parse(new TextDecoder().decode(await squeeze(bytes, DecompressionStream)));
      // chaque ami repasse par la même vérification qu'une invitation
      const all = list.slice(0, 30).map((f) => decode(b64([1, f[1], f[2], f[3], f[4], f[0], 0]))).filter(Boolean);
      return { uid: /^[0-9a-f]{12}$/.test(uid) ? uid : '', nom: typeof nom === 'string' ? nom.slice(0, 20) : '', moy: moy === 1, friends: all };
    } catch { return null; }
  }

  async function backup() {
    const link = await backupLink();
    let code = '';
    try { code = `<img class="bul-qr" alt="QR code de sauvegarde" src="${(await qr(link)).createDataURL(5, 20)}">`; } catch { /* trop d'amis pour un QR code : le lien suffit */ }
    $('#mtitle').textContent = 'Sauvegarder mes amis';
    $('#mbody').innerHTML = `<p>Sur ton autre appareil, ${code ? 'scanne ce code depuis Bulletin, puis Entre amis, ou ' : ''}ouvre ce lien. Garde-le pour toi : il contient ta liste d’amis.</p>${code}
      <input id="bulBack" readonly aria-label="Lien de sauvegarde" value="${esc(link)}"><button type="button" id="bulCopy">Copier le lien</button>`;
    $('#bulCopy').onclick = async () => {
      try { await navigator.clipboard.writeText(link); $('#bulCopy').textContent = 'Lien copié'; }
      catch { $('#bulBack').select(); $('#bulCopy').textContent = 'Sélectionné : copie-le'; }
      stat('amis-sauvegarde-copiee');
    };
    stat('amis-sauvegarde-affichee');
    modal.open(true);
  }

  async function restore(text, res) {
    const data = await readBackup(text);
    if (!data) return 'Sauvegarde non reconnue : copie le lien en entier.';
    $('#mtitle').textContent = 'Restaurer mes amis';
    $('#mbody').innerHTML = `<p>Ajouter <b>${data.friends.length} ami${data.friends.length > 1 ? 's' : ''}</b> sur cet appareil ? Accepte seulement si cette sauvegarde vient de toi.</p><button type="button" id="bulRestore">Restaurer</button>`;
    $('#bulRestore').onclick = () => {
      [...data.friends].reverse().forEach(addFriend); // ajout sans rien effacer de ce qui est déjà là
      if (data.uid) store.set(mine('ed-bul-uid'), data.uid); // même identité : tes amis ne te voient pas en double
      if (data.nom) profile('ed-bul-nom', data.nom);
      profile('ed-bul-moy', data.moy);
      modal.open(false); B.view = 'amis'; stat('amis-restaures');
      if (S.tab === 'bulletin') render(res);
    };
    modal.open(true);
    return '';
  }

  // Un lien reçu (ouvert, collé ou scanné) : ajout, puis proposition de réponse pour que l'amitié soit réciproque.
  async function receive(text, res) {
    if (String(text).includes('#amis=')) return restore(text, res);
    const f = decode(text);
    if (!f) return 'Lien non reconnu : utilise le lien ou le QR code d’un ami.';
    if (f.uid && f.uid === myUid()) return 'C’est ta propre invitation.';
    addFriend(f); B.view = 'amis'; stat('ami-ajoute');
    if (S.tab === 'bulletin') render(res);
    if (!f.reply) await invite(res.data, f);
    else { $('#mtitle').textContent = 'Vous êtes amis'; $('#mbody').innerHTML = `<p><b>${esc(f.nom)}</b> t’a répondu : vous vous voyez maintenant tous les deux.</p>`; modal.open(true); }
    return '';
  }

  async function scan(res) {
    stat('qr-scan-lance');
    let stream;
    try {
      await menuLoadScript('pronote-jsqr.js');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    } catch { $('#bulMsg').textContent = 'Caméra indisponible : autorise-la, ou colle le lien.'; return; }
    $('#mtitle').textContent = 'Scanner un ami';
    $('#mbody').innerHTML = '<video class="bul-cam" playsinline muted></video><p class="mute">Vise le QR code de ton ami.</p>';
    modal.open(true);
    const v = $('.bul-cam'), cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const stop = () => stream.getTracks().forEach((t) => t.stop());
    v.srcObject = stream; await v.play();
    const tick = () => {
      if (!v.isConnected || !$('#modal').classList.contains('show')) return stop();
      if (v.videoWidth) {
        cv.width = v.videoWidth; cv.height = v.videoHeight; ctx.drawImage(v, 0, 0);
        const hit = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
        if (hit && (hit.data.includes('#amis=') || decode(hit.data))) { stop(); stat('qr-scan-reussi'); modal.open(false); receive(hit.data, res); return; }
      }
      setTimeout(tick, 200);
    };
    tick();
  }

  // ----- Mon wrapped : cartes 1080 × 1920 pour les stories (aucune appréciation ni nom de professeur) -----
  const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
  const title = (s) => s.toLowerCase().replace(/(^|[\s.-])\p{L}/gu, (c) => c.toUpperCase());
  function hex(c, x, y, r, color) { c.fillStyle = color; c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(x + r * Math.sin(i * Math.PI / 3), y - r * Math.cos(i * Math.PI / 3)); c.closePath(); c.fill(); }
  function text(c, s, y, size, color, { x = 90, max = 900, weight = 800, align = 'left' } = {}) {
    c.fillStyle = color; c.textAlign = align;
    do { c.font = `${weight} ${size}px ${FONT}`; } while (c.measureText(s).width > max && (size -= 4) > 20);
    c.fillText(s, x, y);
  }
  function medalOn(c, id, tier, x, y, r) {
    const [hi, lo] = METAL[tier], k = r / 24, shell = new Path2D(HEX);
    c.save(); c.translate(x - 24 * k, y - 26 * k); c.scale(k, k);
    const grad = c.createLinearGradient(4, 4, 44, 48); grad.addColorStop(0, hi); grad.addColorStop(.55, lo); grad.addColorStop(1, hi);
    c.fillStyle = grad; c.fill(shell);
    c.save(); c.translate(24, 26); c.scale(.82, .82); c.translate(-24, -26); c.fillStyle = '#141920'; c.fill(shell); c.strokeStyle = lo; c.lineWidth = 1; c.stroke(shell); c.restore();
    c.save(); c.translate(13.2, 13.5); c.scale(.9, .9); c.strokeStyle = hi; c.lineWidth = 1.7; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(ICONS[id])); c.restore();
    c.fillStyle = hi; for (let i = 0; i < tier; i++) { c.beginPath(); c.arc(24 + (i - (tier - 1) / 2) * 5, 41, 1.6, 0, 7); c.fill(); }
    c.restore();
  }
  async function cards(d, notes, withQr) {
    const got = earned(d).filter((b) => b.tier).sort((a, b) => b.tier - a.tier), g = graded(d), above = vsClass(d).filter((m) => m.eleve > m.classe).length;
    const top = [...g].sort((a, b) => b.eleve - a.eleve).slice(0, 3), lead = [...vsClass(d)].sort((a, b) => (b.eleve - b.classe) - (a.eleve - a.classe))[0];
    const points = got.reduce((t, b) => t + b.tier, 0), q = withQr ? await qr(myLink(d)) : null;
    const list = [], logo = new Image();
    logo.src = 'logo-dark.png';
    await logo.decode().catch(() => {});
    // charte EDUNOTA (thème sombre) : fond, halo doré, cartes, or et vert
    const INK = '#e6e8ea', GOLD = '#f0b90b', GREEN = '#0ecb81';
    const card = (hot, draw) => {
      const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
      const c = cv.getContext('2d');
      c.fillStyle = '#0b0e11'; c.fillRect(0, 0, 1080, 1920);
      const glow = c.createRadialGradient(540, 0, 0, 540, 0, 1100);
      glow.addColorStop(0, 'rgba(240,185,11,.2)'); glow.addColorStop(1, 'rgba(240,185,11,0)');
      c.fillStyle = glow; c.fillRect(0, 0, 1080, 1100);
      if (logo.naturalWidth) c.drawImage(logo, 90, 55, 134, 100);
      c.letterSpacing = '8px'; text(c, 'EDUNOTA', 122, 44, GOLD, { x: 250 }); c.letterSpacing = '0px';
      c.fillStyle = '#252b34'; c.fillRect(90, 1750, 900, 2);
      draw(c, INK, hot);
      text(c, 'edunota.fr', 1830, 40, '#848e9c', { x: 540, align: 'center', weight: 600 });
      list.push(cv);
    };
    card(GOLD, (c, ink, hot) => {
      medalOn(c, got[0]?.id || 'specialiste', 3, 540, 560, 250);
      text(c, 'Mon', 1110, 130, ink); text(c, d.titre.replace(/^1er/i, '1er'), 1270, 150, hot); text(c, 'en récap', 1420, 130, ink);
      text(c, `${myName()} · ${d.annee}`, 1530, 46, ink, { weight: 500 });
    });
    if (notes && d.moyennes.length) card(GOLD, (c, ink, hot) => {
      text(c, 'Mes moyennes', 260, 80, ink);
      d.moyennes.slice(0, 3).forEach((m, i) => { const y = 620 + i * 420; text(c, fr(m.eleve), y, 280, hot); text(c, m.n, y + 115, 56, ink); if (m.classe != null) text(c, `Classe : ${fr(m.classe)}`, y + 175, 42, ink, { weight: 500 }); });
    });
    card(GOLD, (c, ink, hot) => {
      text(c, 'Mon trio', 260, 110, ink); text(c, 'de tête', 380, 110, ink);
      top.forEach((m, i) => { const y = 650 + i * 340; text(c, String(i + 1), y + 40, 220, hot); text(c, title(m.nom), y - 40, 68, ink, { x: 290, max: 700 }); if (notes) text(c, `${fr(m.eleve)}/20`, y + 60, 80, hot, { x: 290 }); });
    });
    if (lead) card(GREEN, (c, ink, hot) => {
      text(c, 'Au-dessus de la classe', 300, 70, ink);
      text(c, `${above}/${vsClass(d).length}`, 720, 320, hot); text(c, 'matières', 830, 80, ink);
      if (lead.eleve > lead.classe) { text(c, 'Ma plus belle échappée', 1140, 56, ink, { weight: 500 }); text(c, title(lead.nom), 1260, 90, ink); if (notes) text(c, `+${fr(Math.round((lead.eleve - lead.classe) * 10) / 10)} points`, 1420, 130, hot); }
    });
    card(GOLD, (c, ink, hot) => {
      text(c, 'Mes récompenses', 250, 90, ink); text(c, `${points} points`, 370, 100, hot);
      got.slice(0, 10).forEach((b, i) => { const x = i === 9 ? 540 : 220 + (i % 3) * 320, y = 560 + Math.floor(i / 3) * 310; medalOn(c, b.id, b.tier, x, y, 100); text(c, b.nom, y + 145, 38, ink, { x, max: 290, align: 'center' }); text(c, TIERS[b.tier], y + 185, 30, '#848e9c', { x, align: 'center', weight: 500 }); });
    });
    card(GOLD, (c, ink, hot) => {
      text(c, q ? 'Tu fais mieux ?' : 'À ton tour', 300, 120, ink); text(c, `${points} points à battre`, 420, 70, hot);
      if (!q) { got.slice(0, 3).forEach((b, i) => medalOn(c, b.id, b.tier, 260 + i * 280, 900, 130)); return; }
      const n = q.getModuleCount(), cell = Math.floor(760 / n), size = cell * n, x = (1080 - size) / 2, y = 620;
      c.fillStyle = '#fff'; c.fillRect(x - 50, y - 50, size + 100, size + 100);
      c.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) c.fillRect(x + k * cell, y + r * cell, cell, cell);
      text(c, 'Scanne pour comparer', y + size + 170, 54, ink, { x: 540, align: 'center' });
    });
    return Promise.all(list.map((cv, i) => new Promise((ok) => cv.toBlob((b) => ok(new File([b], `edunota-recap-${i + 1}.png`, { type: 'image/png' })), 'image/png'))));
  }

  async function wrapped(d) {
    stat('story-ouverte');
    let files = [], urls = [], k = 0, run = 0;
    const box = document.createElement('dialog');
    box.className = 'bul-story';
    box.setAttribute('aria-label', 'Mon récap en story');
    box.innerHTML = `<div class="bul-prog"></div><img alt=""><div class="bul-nav"><button type="button" data-w="prev">Précédent</button><button type="button" data-w="next">Suivant</button></div>
      <label><input type="checkbox" data-w="notes" checked> Afficher mes notes</label><label><input type="checkbox" data-w="qr"> Ajouter mon QR code d’invitation</label>
      <div class="bul-nav"><button type="button" data-w="one">Partager cette carte</button><button type="button" data-w="all">Partager tout</button></div><p class="mute" role="status"></p><button type="button" data-w="close">Fermer</button>`;
    document.body.append(box);
    const show = () => { box.querySelector('img').src = urls[k]; box.querySelector('img').alt = `Carte ${k + 1} sur ${urls.length}`; box.querySelector('.bul-prog').innerHTML = urls.map((u, i) => `<i class="${i <= k ? 'on' : ''}"></i>`).join(''); };
    const clear = () => urls.forEach((u) => URL.revokeObjectURL(u));
    const build = async () => { // les images sont prêtes avant le clic : le partage du téléphone l'exige
      const id = ++run, made = await cards(d, box.querySelector('[data-w=notes]').checked, box.querySelector('[data-w=qr]').checked);
      if (id !== run) return;
      clear(); files = made; urls = made.map((f) => URL.createObjectURL(f)); k = Math.min(k, made.length - 1); show();
    };
    const send = async (list) => {
      const msg = box.querySelector('[role=status]');
      if (navigator.canShare?.({ files: list })) { try { await navigator.share({ files: list }); stat('story-partagee'); return; } catch (e) { if (e.name === 'AbortError') return; } }
      for (const f of list) { const a = document.createElement('a'); a.href = urls[files.indexOf(f)]; a.download = f.name; box.append(a); a.click(); a.remove(); }
      stat('story-enregistree');
      msg.textContent = 'Image enregistrée : ajoute-la à ta story depuis ta galerie.';
    };
    box.addEventListener('change', build);
    box.addEventListener('click', (e) => {
      const w = e.target.closest('[data-w]')?.dataset.w || (e.target.tagName === 'IMG' ? 'next' : '');
      if (w === 'close') box.close();
      if (!files.length) return;
      if (w === 'prev' || w === 'next') { k = (k + (w === 'next' ? 1 : -1) + urls.length) % urls.length; show(); }
      if (w === 'one') send([files[k]]);
      if (w === 'all') send(files);
    });
    box.addEventListener('close', () => { run++; clear(); box.remove(); });
    box.showModal();
    await build();
  }

  const UI = {
    prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', skip: 'M5 5l8 7-8 7zM18 5v14',
    pause: 'M9 5v14M15 5v14', play: 'M8 5l11 7-11 7z', close: 'M6 6l12 12M18 6L6 18',
  };
  const ico = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${UI[n]}"/></svg>`;
  const round = (act, icon, label) => `<button type="button" class="bul-rnd" data-s="${act}" aria-label="${label}" title="${label}">${ico(icon)}</button>`;

  // ----- Récap animé : les stats puis les récompenses arrivent au fur et à mesure -----
  function show(d) {
    const g = [...graded(d)].sort((a, b) => b.eleve - a.eleve), vs = vsClass(d), above = vs.filter((m) => m.eleve > m.classe).length;
    const lead = [...vs].sort((a, b) => (b.eleve - b.classe) - (a.eleve - a.classe))[0];
    const got = earned(d).filter((b) => b.tier).sort((a, b) => a.tier - b.tier); // l'or arrive en dernier
    const points = got.reduce((t, b) => t + b.tier, 0), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const at = (t, html, cls = '') => `<div class="in ${cls}" style="--d:${t}s">${html}</div>`;
    const count = (n, dec = 1) => `<b data-to="${n}" data-dec="${dec}">${fr(n)}</b>`;
    const slides = [
      [4, at(0, '<img src="logo-dark.png" alt="" width="150">') + at(.5, `<h2>Ton ${esc(d.titre)}<br>est arrivé</h2>`) + at(1.2, `<p>${esc(myName())}, voici ton récap.</p>`)],
    ];
    if (d.moyennes.length) slides.push([6, at(0, '<h2>Tes moyennes</h2>') + d.moyennes.map((m, i) => at(.5 + i * .9, `<span class="big">${count(m.eleve, 2)}</span><p>${esc(m.n)}${m.classe != null ? `, classe ${fr(m.classe)}` : ''}</p>`)).join('')]);
    if (g.length) slides.push([3 + g.length * .35, at(0, '<h2>Matière par matière</h2>') + g.map((m, i) => at(.4 + i * .3, `<span>${esc(title(m.nom))}</span><b>${fr(m.eleve)}</b><i style="--w:${m.eleve * 5}%"></i>`, 'row')).join('')]);
    if (vs.length) slides.push([6, at(0, '<h2>Face à la classe</h2>') + at(.5, `<span class="big green">${count(above, 0)}<small>/${vs.length}</small></span><p>matières au-dessus de la moyenne</p>`)
      + (lead && lead.eleve > lead.classe ? at(1.8, `<p>Ta plus belle échappée</p><h2>${esc(title(lead.nom))}</h2><span class="mid green">+${fr(Math.round((lead.eleve - lead.classe) * 10) / 10)} points</span>`) : '')]);
    if (d.absences != null && d.retards != null) slides.push([5, at(0, '<h2>Ta présence</h2>') + at(.5, `<span class="big">${count(d.absences, 0)}</span><p>${d.absUnit || 'demi-journées d’absence'}</p>`) + at(1.4, `<span class="big">${count(d.retards, 0)}</span><p>retards</p>`)]);
    for (let p = 0; p * 5 < got.length; p++) {
      const page = got.slice(p * 5, p * 5 + 5), total = Math.ceil(got.length / 5);
      slides.push([5 + page.length * 1.6, at(0, `<h2>Tes récompenses${total > 1 ? ` <small>${p + 1}/${total}</small>` : ''}</h2>`)
        + `<ul>${page.map((b, i) => `<li class="in" style="--d:${.5 + i * .9}s"><span class="in pop" style="--d:${.6 + i * .9}s">${medal(b.id, b.tier)}</span><div><b>${b.nom}<em class="t${b.tier}">${TIERS[b.tier]}</em></b><p>${esc(b.detail)}</p><small>${esc(b.next)}</small></div></li>`).join('')}</ul>`]);
    }
    slides.push([0, at(0, '<h2>Ton score</h2>') + at(.4, `<span class="big gold">${count(points, 0)}</span><p>points, avec ${got.length} récompense${got.length > 1 ? 's' : ''}</p>`)
      + at(1.6, '<button type="button" data-s="story">Partager en story</button><button type="button" data-s="friends">Me comparer à mes amis</button>')]);

    const box = document.createElement('dialog');
    box.className = 'bul-show' + (still ? ' still' : '');
    box.setAttribute('aria-label', 'Mon récap du trimestre');
    box.innerHTML = `<div class="bul-prog"></div><div class="bul-top">${round('pause', 'pause', 'Pause')}${round('close', 'close', 'Fermer')}</div>
      <div class="bul-slide" aria-live="polite"></div><div class="bul-nav">${round('prev', 'prev', 'Précédent')}${round('next', 'next', 'Suivant')}${round('skip', 'skip', 'Passer l’animation')}</div>`;
    document.body.append(box);
    let k = 0, finished = false;
    stat('recap-anime-lance');
    const pauseLook = (on) => { const b = box.querySelector('[data-s=pause]'), l = on ? 'Reprendre' : 'Pause'; b.innerHTML = ico(on ? 'play' : 'pause'); b.title = l; b.setAttribute('aria-label', l); };
    const el = (c) => box.querySelector(c);
    const go = (n, skip) => {
      const fixed = still || skip; // partie affichée d'un coup, sans défilement automatique
      box.classList.toggle('still', !!fixed);
      k = Math.max(0, Math.min(slides.length - 1, n));
      const [dur, html] = slides[k];
      if (k === slides.length - 1 && !finished) { finished = true; stat('recap-anime-termine'); }
      box.classList.remove('paused'); pauseLook(false);
      el('[data-s=pause]').hidden = fixed || !dur;
      el('[data-s=skip]').disabled = !!fixed;
      el('[data-s=prev]').disabled = k === 0; el('[data-s=next]').disabled = k === slides.length - 1;
      el('.bul-prog').innerHTML = slides.map((x, i) => `<i class="${i < k || (i === k && (fixed || !dur)) ? 'on' : ''}">${i === k && dur && !fixed ? `<b style="animation-duration:${dur}s"></b>` : ''}</i>`).join('');
      el('.bul-slide').innerHTML = html;
      if (!fixed) box.querySelectorAll('[data-to]').forEach((b) => {
        const to = +b.dataset.to, dec = +b.dataset.dec, start = +b.closest('.in').style.getPropertyValue('--d').replace('s', '') * 1000;
        let t = 0, last;
        b.textContent = '0';
        const step = (now) => {
          if (!b.isConnected) return;
          if (!box.classList.contains('paused')) t += now - (last ?? now);
          last = now;
          const p = Math.min(1, Math.max(0, (t - start) / 1200));
          b.textContent = fr(p === 1 ? to : +(to * (1 - (1 - p) ** 3)).toFixed(dec));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    };
    box.addEventListener('animationend', (e) => { if (e.target.parentElement?.parentElement?.classList.contains('bul-prog')) go(k + 1); });
    box.addEventListener('click', (e) => {
      const a = e.target.closest('[data-s]')?.dataset.s || (e.target.closest('.bul-slide') ? 'next' : '');
      if (a === 'next') { if (k < slides.length - 1) go(k + 1); }
      if (a === 'prev') go(k - 1);
      if (a === 'skip') { stat('recap-anime-passer'); go(k, true); }
      if (a === 'pause') pauseLook(box.classList.toggle('paused'));
      if (a === 'close' || a === 'story' || a === 'friends') box.close();
      if (a === 'story') wrapped(d);
      if (a === 'friends') { B.view = 'amis'; openTab('bulletin'); }
    });
    box.addEventListener('close', () => box.remove());
    box.showModal();
    go(0);
  }

  function promo(d) {
    const got = earned(d).filter((b) => b.tier).sort((a, b) => b.tier - a.tier), three = [got[1], got[0], got[2]].filter(Boolean);
    const box = document.createElement('dialog');
    box.className = 'bul-ad';
    box.setAttribute('aria-labelledby', 'bulAdTitle');
    box.innerHTML = `<button type="button" class="bul-x" data-a="close" aria-label="Fermer">×</button>
      <div class="bul-trio">${three.map((b, i) => `<span style="--d:${.15 + i * .18}s">${medal(b.id, b.tier)}</span>`).join('')}</div>
      <h2 id="bulAdTitle">${esc(myName())}, ton récap est là</h2>
      <p>Ton ${esc(d.titre)} en quelques écrans : ${got.length ? `<b>${got.length} récompense${got.length > 1 ? 's' : ''}</b> à découvrir, ` : ''}tes moyennes et ta place face à la classe.</p>
      <button type="button" class="bul-go" data-a="see">Découvrir mon récap</button>
      <button type="button" class="bul-later" data-a="close">Plus tard</button>`;
    document.body.append(box);
    stat('recap-popup-affichee');
    box.addEventListener('click', (e) => { const a = e.target.closest('[data-a]')?.dataset.a; if (a) { stat(a === 'see' ? 'recap-popup-ouverte' : 'recap-popup-fermee'); box.close(); } if (a === 'see') show(d); });
    box.addEventListener('close', () => box.remove());
    box.showModal();
  }

  // Pop-up sur l'accueil : une seule fois par bulletin, et seulement s'il est lisible.
  const announce = () => setTimeout(async () => {
    const doc = B.docs[0], seen = lsKey('ed-bul-vu2:' + B.key);
    if (!doc || S.tab !== 'home' || store.get(seen, null) === doc.id || store.get('ed-bul-attente', null)) return;
    try {
      const res = await read(doc);
      if (!res.data || S.tab !== 'home' || $('#modal').classList.contains('show') || document.querySelector('dialog[open]')) return;
      store.set(seen, doc.id);
      promo(res.data);
    } catch (e) { console.warn('Récap :', e.message); }
  }, 600);

  // ----- Affichage -----
  const bar = (m) => (m.eleve == null ? '' : `<div class="bul-bar" role="img" aria-label="Toi ${fr(m.eleve)} sur 20${m.classe != null ? ', classe ' + fr(m.classe) : ''}"><i style="width:${m.eleve * 5}%"></i>${m.classe != null ? `<u style="left:${m.classe * 5}%"></u>` : ''}</div>`);
  const gap = (m) => { if (m.eleve == null || m.classe == null) return ''; const g = Math.round((m.eleve - m.classe) * 10) / 10; return `<span class="bul-gap ${g >= 0 ? 'up' : 'down'}">${g >= 0 ? '+' : ''}${fr(g)}</span>`; };

  const viewBulletin = (d) => `
    ${d.moyennes.length ? `<div class="bul-tops">${d.moyennes.map((m) => `<div class="card"><span class="mute">${esc(m.n)}</span><b class="num">${fr(m.eleve)}</b><span class="mute">${m.classe != null ? 'Classe ' + fr(m.classe) : ''}</span></div>`).join('')}</div>` : ''}
    <div class="card bul-list"><p class="mute bul-key">La barre montre ta moyenne sur 20, le trait vertical celle de la classe.</p>
      ${d.matieres.map((m) => `<article><header><h3>${esc(m.nom)}<small>${esc(m.prof)}</small></h3><div class="bul-note">${gap(m)}<b class="num">${m.eleve == null ? 'Non évalué' : fr(m.eleve)}</b></div></header>${bar(m)}${m.texte ? `<p>${esc(m.texte)}</p>` : ''}</article>`).join('')}
    </div>
    ${(d.avis || []).map((a) => `<div class="card"><h3 class="bul-h">${esc(a.n)}</h3><p>${esc(a.v)}</p></div>`).join('')}
    ${d.pp ? `<div class="card"><h3 class="bul-h">Professeur principal</h3><p>${esc(d.pp)}</p></div>` : ''}
    ${d.conseil ? `<div class="card"><h3 class="bul-h">Conseil de classe</h3><p>${esc(d.conseil)}</p></div>` : ''}
    ${d.absences != null || d.retards != null ? `<div class="card"><h3 class="bul-h">Vie scolaire</h3><p>${d.absUnit ? 'Absences' : 'Absences (demi-journées)'} : <b>${d.absences ?? '–'}</b><br>Retards : <b>${d.retards ?? '–'}</b></p></div>` : ''}`;

  function viewRewards(d) {
    const all = earned(d).filter((b) => b.has), got = all.filter((b) => b.tier).sort((a, b) => b.tier - a.tier), g = graded(d);
    const best = [...g].sort((a, b) => b.eleve - a.eleve)[0], low = [...g].sort((a, b) => a.eleve - b.eleve)[0];
    const oral = d.matieres.filter((m) => /davantage|accentuer|trop discr|timidit/i.test(m.texte) && /particip|parole|oral|discr|timid/i.test(m.texte)).length;
    const item = (b) => `<li class="${b.tier ? '' : 'locked'}">${medal(b.id, b.tier)}<b>${b.nom}</b><span>${b.tier ? TIERS[b.tier] : 'À débloquer'}</span><p>${esc(b.detail || b.info)}</p><small>${esc(b.next)}</small></li>`;
    return `<div class="card bul-recap"><h2>Ton ${esc(d.titre.replace(/^1er/i, 'premier'))}</h2>
        <p><b>${got.length}</b> récompense${got.length > 1 ? 's' : ''} sur ${all.length}, ${score(Object.fromEntries(got.map((b) => [b.id, b.tier])))} points.</p>
        ${best ? `<p>Ton point fort : <b>${esc(best.nom)}</b> (${fr(best.eleve)}).</p>` : ''}
        ${low && low !== best ? `<p>Ton prochain défi : <b>${esc(low.nom)}</b> (${fr(low.eleve)}).</p>` : ''}
        ${oral ? `<p>Le conseil qui revient : participer davantage, dans <b>${oral} matière${oral > 1 ? 's' : ''}</b>.</p>` : ''}
        <button type="button" id="bulPlay">Voir mon récap animé</button> <button type="button" id="bulWrap">Créer mon récap en story</button>
        <ul class="bul-badges">${[...got, ...all.filter((b) => !b.tier)].map(item).join('')}</ul></div>`;
  }

  function viewFriends(d) {
    const me = { nom: 'Toi', periode: periodOf(d), tiers: Object.fromEntries(earned(d).filter((b) => b.tier).map((b) => [b.id, b.tier])), moy: myMoy(d), me: true };
    const list = friends(), rank = [me, ...list].sort((a, b) => score(b.tiers) - score(a.tiers));
    return `<div class="card"><h3 class="bul-h">Partager mon trimestre</h3>
        <label for="bulName">Nom affiché chez tes amis</label><input id="bulName" maxlength="20" value="${esc(store.get(mine('ed-bul-nom'), who()))}">
        <label class="keep"><input type="checkbox" id="bulAvg"${store.get(mine('ed-bul-moy'), false) ? ' checked' : ''}> Ajouter mes moyennes générales</label>
        <p class="mute">Le lien contient ce nom, le trimestre et tes récompenses. Jamais les appréciations ni les notes par matière.</p>
        <button type="button" id="bulShare">Inviter avec un lien ou un QR code</button> <button type="button" id="bulScan">Scanner un QR code</button></div>
      <div class="card"><h3 class="bul-h">Classement</h3>
        ${rank.map((f, k) => `<div class="bul-friend"><span class="num">${k + 1}</span><div><b>${esc(f.nom)}</b>${f.periode !== me.periode ? ` <small class="mute">${esc(f.periode)}</small>` : ''}
          <div class="bul-mini">${Object.entries(f.tiers).map(([id, t]) => `<span title="${BADGES.find((b) => b[0] === id)[1]} (${TIERS[t]})">${medal(id, t)}</span>`).join('')}</div>
          ${f.moy && f.moy.some((x) => x != null) ? `<small class="mute">Moyenne ${fr(f.moy[0])}${f.moy[1] != null ? `, spécialités ${fr(f.moy[1])}` : ''}</small>` : ''}</div>
          <b class="num">${score(f.tiers)} pts</b>${f.me ? '<span></span>' : `<button type="button" class="bul-del" data-i="${list.indexOf(f)}" aria-label="Retirer ${esc(f.nom)}">×</button>`}</div>`).join('')}
        ${list.length ? '' : '<p class="mute">Colle ci-dessous le message d’un ami pour vous comparer.</p>'}
        <label for="bulCode">Lien ou message reçu d’un ami</label><input id="bulCode" autocomplete="off"><button type="button" id="bulAdd">Ajouter</button><p class="mute" id="bulMsg" role="status"></p></div>
      <div class="card"><h3 class="bul-h">${syncText ? 'Synchronisation de mes amis' : 'Mes amis sur un autre appareil'}</h3><p class="mute" id="bulSyncText" role="status">${esc(!syncText ? 'Crée un lien à ouvrir sur ton autre appareil. Pour restaurer, tu peux aussi le coller ci-dessus.' : S.demo ? 'En démonstration, rien n’est synchronisé.' : syncText())}</p>
        <button type="button" id="bulSave">Créer un lien de sauvegarde</button></div>`;
  }

  function render(res) {
    shown = res;
    const d = res.data, doc = B.docs[B.cur];
    const head = `${B.docs.length > 1 ? `<select id="bulDoc" aria-label="Bulletin">${B.docs.map((x, k) => `<option value="${k}"${k === B.cur ? ' selected' : ''}>${esc(x.libelle || 'Bulletin ' + (k + 1))}</option>`).join('')}</select>` : ''}
      ${res.url ? `<a class="bul-pdf" href="${res.url}" download="${esc(doc.libelle || 'bulletin')}.pdf">Télécharger le PDF officiel</a>` : ''}`;
    $('#view').innerHTML = `<div class="bul-head">${head}</div>` + (d
      ? `<p class="mute">${esc(periodOf(d))}${S.demo ? ' (bulletin fictif)' : ''}</p><div class="subtabs">${[['bulletin', 'Bulletin'], ['prix', 'Récompenses'], ['amis', 'Entre amis']].map(([k, n]) => `<button type="button" data-bv="${k}" aria-pressed="${B.view === k}">${n}</button>`).join('')}</div>${({ bulletin: viewBulletin, prix: viewRewards, amis: viewFriends })[B.view](d)}`
      : '<div class="card"><p>La mise en page de ce document n’est pas reconnue. Ouvre le PDF officiel pour le consulter.</p></div>');
    if ($('.bul-pdf')) $('.bul-pdf').onclick = () => stat('bulletin-pdf');
    if ($('#bulDoc')) $('#bulDoc').onchange = (e) => { B.cur = +e.target.value; openTab('bulletin'); };
    document.querySelectorAll('[data-bv]').forEach((b) => (b.onclick = () => { B.view = b.dataset.bv; stat({ bulletin: 'bulletin-detail', prix: 'bulletin-recompenses', amis: 'bulletin-amis' }[B.view]); render(res); }));
    document.querySelectorAll('.bul-del').forEach((b) => (b.onclick = () => { stat('ami-retire'); removeFriend(friends()[+b.dataset.i]); render(res); }));
    if ($('#bulShare')) {
      $('#bulName').onchange = (e) => profile('ed-bul-nom', e.target.value.trim().slice(0, 20));
      $('#bulAvg').onchange = (e) => profile('ed-bul-moy', e.target.checked);
      $('#bulShare').onclick = () => invite(d);
      $('#bulSave').onclick = () => backup();
      $('#bulScan').onclick = () => scan(res);
      $('#bulAdd').onclick = async () => { const err = await receive($('#bulCode').value, res); if (err) $('#bulMsg').textContent = err; };
    }
    if ($('#bulPlay')) $('#bulPlay').onclick = () => show(d);
    if ($('#bulWrap')) $('#bulWrap').onclick = () => wrapped(d);
  }

  window.loadBul = async () => {
    await window.bulSync();
    const doc = B.docs[B.cur];
    if (!doc) { $('#view').innerHTML = '<div class="card"><p class="mute">Aucun bulletin disponible pour le moment.</p></div>'; return; }
    const res = await read(doc);
    if (S.tab !== 'bulletin' || B.docs[B.cur] !== doc) return;
    render(res);
  };

  // Invitation reçue par lien : traitée dès que le bulletin est connu, sans changer d'onglet (la démo ne la consomme pas).
  const openWaiting = () => setTimeout(async () => {
    const waiting = store.get('ed-bul-attente', null), doc = B.docs[B.cur];
    if (!waiting || !doc) return;
    try {
      const res = await read(doc);
      if (!res.data) return;
      if (!S.demo) store.set('ed-bul-attente', null);
      await receive(waiting, res);
    } catch (e) { console.warn('Invitation :', e.message); }
  }, 0);
  const catchLink = () => { if (/^#(defi|amis)=/.test(location.hash)) { store.set('ed-bul-attente', location.hash.slice(0, 20100)); history.replaceState(null, '', location.pathname + location.search); openWaiting(); } };
  addEventListener('hashchange', catchLink); catchLink();

  const M = (nom, prof, eleve, classe, texte) => ({ nom, prof, eleve, classe, texte });
  const DEMO_BUL = {
    titre: '1er Trimestre', annee: '2026-2027', absences: 0, retards: 1,
    matieres: [M('FRANCAIS', 'Mme Martin', 14.5, 12.8, 'Bon trimestre. Participez davantage à l’oral.'), M('HISTOIRE-GEOGRAPHIE', 'M. Durand', 11.2, 11.9, 'Des efforts à poursuivre sur la méthode.'), M('ANGLAIS LV1', 'Mme Smith', 17, 13.4, 'Très bon travail.'), M('ESPAGNOL LV2', 'Mme Lopez', 15.5, 13, 'Élève sérieux.'), M('MATHEMATIQUES', 'M. Petit', 18.2, 11.7, 'Excellent trimestre.'), M('PHYSIQUE-CHIMIE', 'Mme Roux', 16, 12.1, 'Très bon ensemble.'), M('ED.PHYSIQUE SPORT.', 'M. Blanc', 16.5, 14.8, 'Bel engagement.')],
    moyennes: [{ n: 'Tronc commun', eleve: 15.2, classe: 12.9 }, { n: 'Spécialités', eleve: 17.1, classe: 11.9 }],
    pp: 'Un trimestre solide, bravo.', conseil: 'Félicitations pour ce beau trimestre.',
  };
  window.bulParse = parse;
  if (!$('#app').classList.contains('hidden')) window.bulSync();
})(window.BulHost || { S, $, esc, store, modal, openTab, openShare, menuLoadScript, isParent, api, fileBlob,
  sync: () => cloud.push(800), // amis enregistrés dans edunota.json, sur le cloud personnel de l'élève (voir app.js)
  syncText: () => (cloud.st && cloud.st.state === 'err' ? `Cloud École Directe indisponible : tes amis restent sur cet appareil.` : 'Automatique, avec le fichier edunota.json de ton cloud École Directe (dossier EDUNOTA).'),
});
