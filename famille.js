'use strict';
(() => {
  const KEY = 'fam-links', SYS = { ed: { page: 'ecoledirecte.html', label: 'École Directe' }, pn: { page: 'pronote.html', label: 'Pronote' } };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };
  const write = (o) => { try { if (Object.keys(o).length) localStorage.setItem(KEY, JSON.stringify(o)); else localStorage.removeItem(KEY); } catch {} };
  const set = (sys, kids) => { if (!SYS[sys]) return; const o = read(); o[sys] = kids.slice(0, 12).map((k) => ({ n: String(k.n || '').slice(0, 80), c: String(k.c || '').slice(0, 40) })); write(o); };
  const clear = (sys) => { const o = read(); if (sys in o) { delete o[sys]; write(o); } };
  const takeHash = () => {
    const m = /^#c=(\d{1,2})$/.exec(location.hash);
    if (!m) return null;
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    return Number(m[1]);
  };
  const wantsAdd = () => {
    if (location.hash !== '#add') return false;
    try { history.replaceState(null, '', location.pathname + location.search); } catch {}
    return true;
  };
  const opt = (value, text) => { const o = document.createElement('option'); o.value = value; o.textContent = text; return o; };
  const refresh = ({ sys, on, cur, pick }) => {
    const el = document.getElementById('fam'), other = sys === 'ed' ? 'pn' : 'ed';
    if (!el || !SYS[sys]) return;
    const links = read(), mine = links[sys] || [], theirs = links[other] || [];
    document.body.classList.toggle('fam', !!on);
    el.classList.toggle('hidden', !on);
    if (!on) return;
    el.replaceChildren();
    // Liste personnalisée : ce bouton permet de couper un nom long avec « … » sans masquer la flèche
    if (window.CSS && CSS.supports('appearance', 'base-select')) {
      const b = document.createElement('button');
      b.appendChild(document.createElement('selectedcontent'));
      el.appendChild(b);
    }
    // Nom et prénom seuls ; l'école d'origine sert de titre de groupe dans la liste ouverte
    const group = (s, kids) => {
      const g = document.createElement('optgroup');
      g.label = SYS[s].label;
      kids.forEach((k, i) => g.appendChild(opt(s + ':' + i, k.n)));
      el.appendChild(g);
    };
    if (mine.length) group(sys, mine);
    if (theirs.length) group(other, theirs);
    else el.appendChild(opt('add:' + other, '+ Enfant sur ' + SYS[other].label));
    el.value = sys + ':' + cur;
    el.onchange = () => {
      const [s, i] = el.value.split(':');
      if (s === sys) { pick(Number(i)); return; }
      el.value = sys + ':' + cur;
      location.href = SYS[s === 'add' ? i : s].page + (s === 'add' ? '#add' : '#c=' + i);
    };
  };
  window.Fam = { set, clear, refresh, takeHash, wantsAdd };
})();
