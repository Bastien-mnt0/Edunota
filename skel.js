'use strict';
/* Skeletons de chargement : une forme par page. skel() = quelques lignes ; skel('notes') = page Notes. */
(() => {
  const n = (k, h) => h.repeat(k);
  const i = (c = '') => `<i class="${c}"></i>`;
  const lines = i() + i() + i('m');
  const box = (body, c = '') => `<div class="sk-card ${c}">${body}</div>`;
  const card = (body) => box(i('t') + body);
  const kpis = (k) => `<div class="sk-kpis">${n(k, box(i('s') + i('big') + i('s')))}</div>`;
  const pills = (k) => `<div class="sk-bar">${n(k, i('pill'))}</div>`;
  const tabs = `<div class="sk-tabs">${i()}${i()}</div>`;
  // ligne : texte à gauche, boutons ou montant à droite
  const rows = (k, right = 0) => n(k, `<div class="sk-row"><div>${i('s')}${i('m')}</div>${n(right, i('btn'))}</div>`);
  const day = card(n(5, `<div class="sk-kv">${i()}${i('s')}</div>`));
  const two = (body) => `<div class="sk-grid two">${body}</div>`;
  const PAGES = {
    home: () => i('title') + i('date') + kpis(4) + two(card(n(7, i('course'))) + card(n(5, i('s') + i()))) + two(n(2, card(lines))),
    viescolaire: () => kpis(5) + card(rows(2)) + card(rows(3)) + card(rows(1)) + card(rows(2)),
    dash: () => pills(2) + kpis(5) + card(i('chart')) + card(i('chart')),
    notes: () => tabs + pills(2) + box(n(11, `<div class="sk-tr">${i('m')}${i('s')}${i('s')}${i('m')}</div>`)),
    competences: () => pills(2) + n(3, card(rows(3, 1))),
    edt: () => tabs + box(i('t') + `<div class="sk-week">${[2, 3, 2, 3, 2].map((k) => `<div>${n(k, i('course'))}${n(1, i('gap'))}${n(2, i('course'))}</div>`).join('')}</div>`),
    edtweek: () => `<div class="sk-week">${[2, 3, 2, 3, 2].map((k) => `<div>${n(k, i('course'))}${i('gap')}${n(2, i('course'))}</div>`).join('')}</div>`,
    edtday: () => n(3, i('course')) + i('gap') + n(2, i('course')),
    devoirs: () => box(pills(4)) + n(3, card(rows(1) + pills(3))),
    messages: () => box(pills(3)) + box(rows(9, 1)),
    cours: () => n(3, card(rows(2, 1))),
    infos: () => box(rows(6, 1)),
    espaces: () => box(rows(4, 1)),
    cloud: () => box(i('s')) + box(i('s') + pills(3)) + box(rows(6, 3), 'compact'),
    menu: () => box(i('select') + pills(2)) + n(3, day),
    bulletin: () => box(i('s') + i('big')) + card(rows(6, 1)),
    pm: () => box(i('s') + i('big') + i('s')) + card(rows(6, 1)),
  };
  // Pronote : certaines pages sont mises en page différemment.
  if (location.pathname.endsWith('pronote.html')) Object.assign(PAGES, {
    viescolaire: () => pills(3) + kpis(4) + n(4, card(rows(1))),
    competences: () => pills(3) + card(rows(2)),
    messages: () => box(i('select')) + box(rows(3)),
    devoirs: () => pills(3) + box(rows(2) + i('s') + rows(2)),
    infos: () => box(rows(3)),
    menu: () => box(i('select')) + box(n(3, i('s') + n(5, `<div class="sk-kv">${i()}${i('s')}</div>`))),
  });
  window.skel = (page) => `<div class="sk" role="status"><span class="sk-t">Chargement…</span>${PAGES[page] ? PAGES[page]() : lines}</div>`;
  // En cas d'erreur, aucun skeleton ne doit rester affiché.
  const err = document.querySelector('#appErr');
  if (err) new MutationObserver(() => { if (err.textContent.trim()) document.querySelectorAll('.sk').forEach((x) => x.remove()); }).observe(err, { childList: true, subtree: true, characterData: true });
})();
