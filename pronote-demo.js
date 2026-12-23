'use strict';
/* EDUNOTA · Pronote — session de démonstration. Élève, établissement, notes, cours, messages : tout est inventé.
   Aucun appel réseau : les mêmes opérations que le relais (pronote-api.js) sont simulées en mémoire. Un rechargement remet la démonstration à zéro. */
(() => {
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const wall = (d, h, m) => `${iso(d)}T${pad(h)}:${pad(m)}`;
  const add = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const noon = (d = new Date()) => { const x = new Date(d); x.setHours(12, 0, 0, 0); return x; };
  const TODAY = noon();
  const monday = (d) => add(noon(d), -((d.getDay() + 6) % 7));
  const dateOf = (s) => new Date(String(s) + 'T12:00:00');
  const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const G = (p, k = 0) => ({ k, p });

  const SCHOOL = 'Lycée Les Horizons', CLS = 'Seconde 4';
  const Y0 = TODAY.getMonth() >= 7 ? TODAY.getFullYear() : TODAY.getFullYear() - 1;
  const PER = [
    { id: 'T1', name: 'Trimestre 1', start: `${Y0}-09-01`, end: `${Y0}-11-30` },
    { id: 'T2', name: 'Trimestre 2', start: `${Y0}-12-01`, end: `${Y0 + 1}-03-15` },
    { id: 'T3', name: 'Trimestre 3', start: `${Y0 + 1}-03-16`, end: `${Y0 + 1}-06-30` },
  ];
  const curPer = (PER.find((p) => iso(TODAY) >= p.start && iso(TODAY) <= p.end) || PER[0]).id;

  // matière, enseignant, salle, couleur, coefficient, niveau moyen de l'élève, de la classe
  const SUBJ = [
    ['fr', 'Français', 'Mme Bertin', 'B12', '#c0392b', 4.5, 13.2, 12.1], ['ma', 'Mathématiques', 'M. Cordier', 'A21', '#2c6fbb', 4, 15.4, 11.8],
    ['hg', 'Histoire-Géographie', 'M. Lefèvre', 'B05', '#8e6c1f', 3, 14.1, 12.6], ['en', 'Anglais LV1', 'Mme Walker', 'C03', '#1f8a70', 3, 16.2, 13.4],
    ['es', 'Espagnol LV2', 'Mme Ortega', 'C07', '#b5543a', 2.5, 12.6, 12.9], ['pc', 'Physique-Chimie', 'M. Duval', 'L02', '#6a4bb5', 3, 13.8, 11.5],
    ['sv', 'SVT', 'Mme Roche', 'L05', '#3a8f3a', 2, 14.9, 12.7], ['eps', 'EPS', 'M. Garnier', 'Gymnase', '#d46a1a', 2, 15.6, 14.2],
    ['se', 'Sciences éco. et sociales', 'M. Aubert', 'B09', '#a02a74', 1.5, 12.2, 11.9], ['sn', 'Numérique et sciences informatiques', 'Mme Perrin', 'I01', '#0f7f8f', 1.5, 16.8, 14.6],
  ];
  const sub = (id) => SUBJ.find((s) => s[0] === id);

  // ---------- Notes ----------
  const GRADES = (() => {
    const r = rng(20260), out = []; let n = 0;
    for (const p of PER) {
      const a = dateOf(p.start), b = dateOf(p.end > iso(TODAY) ? iso(TODAY) : p.end);
      if (b < a) continue;
      for (const s of SUBJ) {
        const count = Math.max(0, Math.min(6, Math.round((b - a) / 864e5 / 14)));
        for (let i = 0; i < count; i++) {
          const day = new Date(+a + ((i + 0.5) / count) * (b - a)); if (day.getDay() === 0) day.setDate(day.getDate() + 1); if (day.getDay() === 6) day.setDate(day.getDate() - 1);
          const of = r() < 0.2 ? 10 : 20, coef = r() < 0.25 ? 2 : 1, v = Math.max(3, Math.min(of, Math.round(((s[6] + (r() - 0.5) * 6) / 20) * of * 4) / 4));
          const ca = Math.round(((s[7] + (r() - 0.5) * 3) / 20) * of * 100) / 100;
          out.push({ id: 'g' + ++n, per: p.id, subject: s[1], sid: s[0], date: iso(day), v: G(v), of: G(of), coef, avg: G(ca), min: G(Math.max(1, Math.round(ca * 0.3))), max: G(Math.min(of, Math.round(ca * 1.45))), comment: ['Devoir sur table', 'Interrogation', 'Contrôle', 'Travail à la maison', 'Évaluation de lecture'][Math.floor(r() * 5)], note: '', bonus: false, opt: false, on20: false, files: [] });
        }
      }
    }
    return out.sort((x, y) => x.date.localeCompare(y.date));
  })();
  const mean = (l, f = (x) => x) => { let w = 0, t = 0; for (const x of l) { w += x.w; t += f(x) * x.w; } return w ? t / w : null; };
  const overview = (pid) => {
    const list = GRADES.filter((g) => g.per === pid), bySub = (s) => list.filter((g) => g.sid === s[0]);
    const subjects = SUBJ.map((s) => {
      const gs = bySub(s), me = mean(gs.map((g) => ({ w: g.coef, v: (g.v.p / g.of.p) * 20 })), (x) => x.v), cl = mean(gs.map((g) => ({ w: g.coef, v: (g.avg.p / g.of.p) * 20 })), (x) => x.v);
      return { id: s[0], name: s[1], color: s[4], me: me == null ? null : G(Math.round(me * 100) / 100), cls: cl == null ? null : G(Math.round(cl * 100) / 100), min: cl == null ? null : G(Math.max(3, Math.round(cl - 5))), max: cl == null ? null : G(Math.min(20, Math.round(cl + 5))), outOf: G(20) };
    });
    const gen = (key) => { const l = subjects.filter((x) => x[key]).map((x) => ({ w: sub(x.id)[5], v: x[key].p })); return l.length ? G(Math.round(mean(l, (x) => x.v) * 100) / 100) : null; };
    return { avg: gen('me'), cls: gen('cls'), subjects, grades: clone(list).map(({ per, ...g }) => g) };
  };

  // ---------- Emploi du temps ----------
  const SLOTS = { 1: [['fr', 8, 0, 60], ['ma', 9, 0, 60], ['en', 10, 15, 60], ['hg', 11, 15, 60], ['sn', 14, 0, 60], ['eps', 15, 0, 120]], 2: [['pc', 8, 0, 120], ['ma', 10, 15, 60], ['fr', 11, 15, 60], ['es', 14, 0, 60], ['se', 15, 0, 60]],
    3: [['hg', 8, 0, 60], ['en', 9, 0, 60], ['sv', 10, 15, 60]], 4: [['ma', 8, 0, 60], ['pc', 9, 0, 60], ['fr', 10, 15, 60], ['es', 11, 15, 60], ['hg', 14, 0, 60], ['sv', 15, 0, 120]], 5: [['en', 8, 0, 60], ['fr', 9, 0, 60], ['ma', 10, 15, 60], ['se', 11, 15, 60], ['sn', 14, 0, 120]] };
  const lessons = (mon) => {
    const out = [], wk = iso(mon);
    for (let d = 1; d <= 5; d++) {
      const day = add(mon, d - 1);
      (SLOTS[d] || []).forEach(([sid, h, m, dur], i) => {
        const s = sub(sid), end = h * 60 + m + dur, c = { id: `${wk}-${d}-${i}`, is: 'lesson', start: wall(day, h, m), end: wall(day, Math.floor(end / 60), end % 60), color: s[4], notes: '', subject: s[1], teachers: [s[2]], rooms: [s[3]], groups: [], status: '', canceled: false, exempted: false, test: false, virtual: [], with: [] };
        if (wk === iso(monday(TODAY))) {
          if (d === 4 && sid === 'pc') { c.canceled = true; c.status = 'Cours annulé'; c.notes = 'Professeur absent'; }
          if (d === 2 && sid === 'se') { c.status = 'Salle modifiée'; c.rooms = ['B14']; c.notes = 'Changement de salle'; }
          if (d === 5 && sid === 'ma') { c.test = true; c.notes = 'Contrôle sur les fonctions'; }
          if (d === 3 && sid === 'sv') { c.status = 'Cours remplacé'; c.teachers = ['Mme Lambert']; }
        }
        out.push(c);
      });
    }
    return out;
  };

  // ---------- Devoirs, cours ----------
  const HW = [['fr', 1, 'Lire le chapitre 4 du roman étudié et préparer trois questions pour la discussion.', 30], ['ma', 2, 'Exercices 12, 14 et 18 p. 156 (fonctions affines).', 45], ['en', 3, 'Apprendre le vocabulaire de l\'unité 3 et écrire un paragraphe de 80 mots.', 40],
    ['hg', 5, 'Réviser la leçon sur l\'Antiquité grecque pour l\'interrogation écrite.', 25], ['pc', 6, 'Compte rendu du TP sur la dissolution (schéma légendé + conclusion).', 50], ['es', 7, 'Faire la fiche d\'exercices sur le passé composé.', 20], ['sv', 9, 'Dossier de deux pages : la photosynthèse.', 60], ['sn', 12, 'Terminer le mini-projet de programmation Python.', 60]];
  const ASSIGN = HW.map(([sid, off, d, len], i) => ({ id: 'a' + i, subject: sub(sid)[1], desc: `<p>${d}</p>`, color: sub(sid)[4], done: false, due: iso(add(TODAY, off)), files: i === 1 ? [{ n: 'Exercices-fonctions.pdf', k: 1, u: 'demo://exercices', id: 'f1' }] : i === 0 ? [{ n: 'Fiche de lecture', k: 0, u: 'https://www.education.gouv.fr/', id: 'f2' }] : [], diff: i % 3, len, ret: null }))
    .concat([{ id: 'a90', subject: 'Mathématiques', desc: '<p>Exercices 3 et 4 p. 140.</p>', color: sub('ma')[4], done: true, due: iso(add(TODAY, -3)), files: [], diff: 1, len: 20, ret: null }, { id: 'a91', subject: 'Français', desc: '<p>Rédiger l\'introduction du commentaire.</p>', color: sub('fr')[4], done: false, due: iso(add(TODAY, -1)), files: [], diff: 2, len: 30, ret: null }]);
  const CONTENT = { fr: ['Lecture analytique : le portrait', 'Étude du texte 3 : repérage des champs lexicaux, le point de vue du narrateur.'], ma: ['Fonctions affines', 'Rappel : une fonction affine s\'écrit f(x) = ax + b. Lecture graphique du coefficient directeur.'], en: ['Unit 3 : Talking about the past', 'Le prétérit simple, les verbes irréguliers. Activité orale en binômes.'], hg: ['La cité d\'Athènes', 'Citoyenneté et démocratie athénienne : documents 1 à 3 du manuel.'], pc: ['La dissolution', 'Solutions aqueuses, concentration massique. TP : préparer une solution.'], es: ['El pretérito perfecto', 'Conjugaison et emploi. Exercices de la fiche distribuée.'], sv: ['La photosynthèse', 'Schéma bilan, rôle de la lumière, du dioxyde de carbone et de l\'eau.'], se: ['Les besoins et la rareté', 'Définitions, exemples de la vie quotidienne.'], sn: ['Python : les boucles', 'Boucles for et while, exercices sur Capytale.'], eps: ['Course de durée', 'Allure cible et échauffement.'] };

  // ---------- Vie scolaire ----------
  const NOTE = {
    absences: [{ id: 'ab1', from: wall(add(TODAY, -19), 8, 0), to: wall(add(TODAY, -19), 17, 0), ok: true, open: false, d: 1, h: 0, m: 0, toJustify: false, fixed: true, reason: 'Maladie' }, { id: 'ab2', from: wall(add(TODAY, -6), 10, 15), to: wall(add(TODAY, -6), 12, 15), ok: false, open: true, d: 0, h: 2, m: 0, toJustify: true, fixed: false, reason: '' }],
    delays: [{ id: 'dl1', date: wall(add(TODAY, -9), 8, 12), min: 12, ok: true, why: 'Transport en retard', toJustify: false, fixed: true, reason: 'Transport' }],
    punishments: [{ id: 'pu1', title: 'Travail supplémentaire', reasons: ['Travail non fait'], giver: 'M. Duval', date: iso(add(TODAY, -12)), min: 0, work: 'Refaire l\'exercice 5 p. 87.', circ: '', excl: false, files: [] }],
    observations: [{ id: 'ob1', date: iso(add(TODAY, -4)), name: 'Encouragements', kind: 2, subject: 'Mathématiques', reason: 'Très bonne participation en classe.', open: true }, { id: 'ob2', date: iso(add(TODAY, -15)), name: 'Observation', kind: 1, subject: 'Histoire-Géographie', reason: 'Matériel oublié.', open: true }],
    measures: [],
  };

  // ---------- Messagerie ----------
  const DISC = [
    { id: 'd1', subject: 'Sortie au musée jeudi', from: 'Mme Bertin', to: 'Lucas MARTIN', date: iso(add(TODAY, -1)), unread: 1, closed: false, folders: ['reception'], msgs: [{ id: 'm1', html: '<p>Bonjour,</p><p>La sortie au musée aura lieu jeudi : rendez-vous à 8 h devant le lycée avec l\'autorisation signée.</p><p>Cordialement,<br>Mme Bertin</p>', date: wall(add(TODAY, -1), 16, 40), from: 'Mme Bertin', to: 'Lucas MARTIN', files: [{ n: 'Autorisation-sortie.pdf', k: 1, u: 'demo://autorisation', id: 'f3' }] }] },
    { id: 'd2', subject: 'Résultats du contrôle', from: 'M. Cordier', to: 'Lucas MARTIN', date: iso(add(TODAY, -5)), unread: 0, closed: false, folders: ['reception'], msgs: [{ id: 'm2', html: '<p>Bravo pour ton dernier contrôle, continue ainsi !</p>', date: wall(add(TODAY, -5), 18, 5), from: 'M. Cordier', to: 'Lucas MARTIN', files: [] }] },
    { id: 'd3', subject: 'Réunion parents-professeurs', from: 'Vie scolaire', to: 'Lucas MARTIN', date: iso(add(TODAY, -8)), unread: 0, closed: true, folders: ['reception'], msgs: [{ id: 'm3', html: '<p>La réunion parents-professeurs se tiendra le mois prochain. Les créneaux seront ouverts bientôt.</p>', date: wall(add(TODAY, -8), 10, 0), from: 'Vie scolaire', to: 'Lucas MARTIN', files: [] }] },
  ];

  const NEWS = [
    { id: 'n1', title: 'Fermeture exceptionnelle de la cantine', cat: 'Restauration', date: iso(add(TODAY, -2)), start: iso(add(TODAY, -2)), end: iso(add(TODAY, 10)), author: 'Direction', read: false, html: '<p>La cantine sera fermée vendredi en raison de travaux. Pensez à prévoir un repas froid.</p>', files: [] },
    { id: 'n2', title: 'Journée portes ouvertes', cat: 'Établissement', date: iso(add(TODAY, -7)), start: iso(add(TODAY, -7)), end: iso(add(TODAY, 20)), author: 'Direction', read: true, html: '<p>Le lycée ouvre ses portes aux futurs élèves samedi prochain. Les volontaires peuvent s\'inscrire auprès de la vie scolaire.</p>', files: [] },
    { id: 'n3', title: 'Vaccination : information aux familles', cat: 'Santé', date: iso(add(TODAY, -14)), start: iso(add(TODAY, -14)), end: iso(add(TODAY, 30)), author: 'Infirmerie', read: true, html: '<p>Une campagne d\'information est organisée par l\'infirmerie du lycée.</p>', files: [] },
  ];

  const EVALS = [{ id: 'e1', name: 'Compétences orales en anglais', teacher: 'Mme Walker', coef: 1, desc: 'Expression orale en continu', subject: 'Anglais LV1', date: iso(add(TODAY, -10)), levels: ['A+', 'A', 'VA', 'NA'], skills: [{ level: 'A+', ab: 'A+', domain: 'Parler en continu', item: 'S\'exprimer clairement', pillar: 'Langues vivantes', coef: 1 }, { level: 'A', ab: 'A', domain: 'Parler en interaction', item: 'Répondre à des questions', pillar: 'Langues vivantes', coef: 1 }] },
    { id: 'e2', name: 'Démarche scientifique', teacher: 'M. Duval', coef: 1, desc: 'TP de chimie', subject: 'Physique-Chimie', date: iso(add(TODAY, -16)), levels: ['A+', 'A', 'VA', 'NA'], skills: [{ level: 'A', ab: 'A', domain: 'Pratiquer une démarche', item: 'Formuler une hypothèse', pillar: 'Sciences', coef: 1 }, { level: 'VA', ab: 'VA', domain: 'Mesurer', item: 'Réaliser une mesure', pillar: 'Sciences', coef: 1 }] }];

  // ---------- Cantine ----------
  const MENUS = [
    { lunch: { entry: ['Salade de carottes râpées'], main: ['Poulet rôti'], side: ['Riz pilaf', 'Haricots verts'], fromage: ['Yaourt nature'], dessert: ['Pomme'] } },
    { lunch: { entry: ['Velouté de potimarron'], main: ['Filet de colin sauce citron'], side: ['Purée maison'], fromage: ['Camembert'], dessert: ['Compote de poire'] } },
    { lunch: { entry: ['Betteraves vinaigrette'], main: ['Lasagnes bolognaise'], side: ['Salade verte'], fromage: ['Fromage blanc'], dessert: ['Orange'] } },
    { lunch: { entry: ['Taboulé'], main: ['Omelette aux fines herbes'], side: ['Ratatouille', 'Blé'], fromage: ['Emmental'], dessert: ['Flan vanille'] } },
    { lunch: { entry: ['Salade de concombre'], main: ['Pizza margherita'], side: ['Salade de tomates'], fromage: ['Yaourt aux fruits'], dessert: ['Banane'] } },
  ];

  // ---------- Interface identique à celle du relais ----------
  const periods = (ids) => ({ def: curPer, list: PER.filter((p) => ids.includes(p.id)).map((p) => ({ id: p.id, name: p.name, start: p.start, end: p.end })) });
  const USER = () => ({ name: 'Lucas MARTIN', kind: 6, resources: [{ i: 0, id: 'demo', name: 'Lucas MARTIN', cls: CLS, school: SCHOOL }], res: 0, school: SCHOOL, cls: CLS, tabs: [13, 198, 201, 16, 88, 89, 19, 131, 10, 8], can: { discuss: true, read: true },
    periods: { 13: periods(['T1', 'T2', 'T3']), 198: periods(['T1', 'T2', 'T3']), 201: periods(['T1', 'T2', 'T3']), 19: periods(['T1', 'T2', 'T3']) }, year: { start: `${Y0}-09-01`, end: `${Y0 + 1}-06-30`, firstMonday: iso(monday(new Date(Y0, 8, 1))) } });
  const inRange = (d, a, b) => d >= a && d <= b;
  const OPS = {
    overview: (p) => overview(p.period),
    gradebook: (p) => {
      if (p.period !== 'T1') return { ok: false };
      const s = (name, teacher, me, cls, text) => ({ name, teachers: [teacher], me, cls, text });
      return { ok: true, overall: [{ n: 'Appréciation du conseil de classe', v: 'Très bon trimestre, félicitations.' }], subjects: [
        s('FRANCAIS', 'Mme MARTIN', 14.5, 12.8, 'Bon trimestre. Participez davantage à l’oral.'), s('HISTOIRE-GEOGRAPHIE', 'M. PERRIN', 11.2, 11.9, 'Des efforts à poursuivre.'),
        s('ANGLAIS LV1', 'Mme SMITH', 17, 13.4, 'Très bon travail.'), s('ESPAGNOL LV2', 'Mme MORENO', 15.5, 13, 'Élève sérieux.'),
        s('MATHEMATIQUES', 'M. PETIT', 18.2, 11.7, 'Excellent trimestre.'), s('PHYSIQUE-CHIMIE', 'Mme ROUX', 16, 12.1, 'Très bon ensemble.'), s('ED.PHYSIQUE & SPORT.', 'M. BLANC', 16.5, 14.8, 'Bel engagement.')] };
    },
    evaluations: (p) => clone(EVALS).filter((e) => { const q = PER.find((x) => x.id === p.period); return q && inRange(e.date, q.start, q.end); }),
    timetable: (p) => ({ week: 1, classes: lessons(monday(dateOf(p.date))) }),
    assignments: (p) => clone(ASSIGN).filter((a) => inRange(a.due, p.from, p.to)),
    done: (p) => { const a = ASSIGN.find((x) => x.id === p.id); if (!a) throw new Error('Devoir introuvable'); a.done = !!p.done; return { ok: true }; },
    resources: (p) => {
      const out = [];
      for (let d = dateOf(p.from); d <= dateOf(p.to); d = add(d, 1)) {
        if (d > TODAY || d.getDay() === 0 || d.getDay() === 6) continue;
        lessons(monday(d)).filter((c) => c.start.slice(0, 10) === iso(d) && !c.canceled).forEach((c) => { const sid = SUBJ.find((s) => s[1] === c.subject)[0], t = CONTENT[sid]; out.push({ id: c.id, start: c.start, end: c.end, subject: c.subject, teachers: c.teachers, groups: [], color: c.color, due: null, contents: [{ title: t[0], desc: `<p>${t[1]}</p>`, cat: 'Cours', files: sid === 'ma' ? [{ n: 'Cours-fonctions.pdf', k: 1, u: 'demo://cours', id: 'f4' }] : [] }] }); });
      }
      return out;
    },
    notebook: (p) => { const q = PER.find((x) => x.id === p.period) || PER[0], d10 = (s) => s.slice(0, 10), f = (l, key) => clone(l).filter((x) => inRange(d10(x[key]), q.start, q.end)); return { absences: f(NOTE.absences, 'from'), delays: f(NOTE.delays, 'date'), punishments: f(NOTE.punishments, 'date'), observations: f(NOTE.observations, 'date'), measures: [] }; },
    discussions: () => ({ folders: [{ id: 'reception', name: 'Boîte de réception', kind: 1 }], items: DISC.map((d) => ({ id: d.id, subject: d.subject, from: d.from, to: d.to, date: d.date, n: d.msgs.length, unread: d.unread, closed: d.closed, folders: d.folders })) }),
    messages: (p) => { const d = DISC.find((x) => x.id === p.id); if (!d) throw new Error('Conversation introuvable'); d.unread = 0; return { canReply: !d.closed, messages: clone(d.msgs).reverse() }; },
    reply: (p) => { const d = DISC.find((x) => x.id === p.id); if (!d || d.closed) throw new Error('Réponse impossible'); const t = String(p.text || '').trim(); if (!t) throw new Error('Message vide'); const n = new Date(); d.msgs.unshift({ id: 'm' + Date.now(), html: '<p>' + t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\n/g, '<br>') + '</p>', date: wall(n, n.getHours(), n.getMinutes()), from: 'Moi', to: d.from, files: [] }); d.msgs.sort((a, b) => a.date.localeCompare(b.date)); return { ok: true }; },
    menus: (p) => { const mon = monday(dateOf(p.date)); return { days: MENUS.map((m, i) => ({ date: iso(add(mon, i)), lunch: Object.fromEntries(Object.entries(m.lunch).map(([k, v]) => [k, v.map((n) => ({ n, a: [], l: [] }))])), dinner: null })) }; },
    news: () => clone(NEWS),
  };
  window.PronoteDemo = {
    user: USER,
    use: () => USER(),
    async data(op, params) { await wait(120); if (!Object.hasOwn(OPS, op)) throw new Error('Opération inconnue'); return OPS[op](params || {}); },
    async file(a) { await wait(150); return new Blob(['Document de démonstration EDUNOTA : ' + (a && a.n) + '\n\nAucune donnée réelle.'], { type: 'text/plain' }); },
  };
})();
