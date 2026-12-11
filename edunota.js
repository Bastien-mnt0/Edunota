'use strict';
/* ------------------------------------------------------------------
   Registre des environnements scolaires.
   Un environnement est activé en passant status à 'available' et en renseignant href (page d'entrée de son application).
   ------------------------------------------------------------------ */
const PLATFORMS = [
  {
    id: 'ecoledirecte',
    name: 'École Directe',
    desc: 'Notes, analyse, emploi du temps, cahier de texte, vie scolaire, messagerie, cloud, menu de la cantine et porte-monnaie.',
    status: 'available',
    href: 'ecoledirecte.html',
    cta: 'Accéder',
    logo: 'ED',
  },
  {
    id: 'pronote',
    name: 'Pronote',
    desc: 'Notes, analyse, emploi du temps, cahier de texte, cours, vie scolaire, messagerie, compétences et menu de la cantine.',
    status: 'early',
    href: 'pronote.html',
    cta: 'Accéder',
    logo: 'P',
  },
];

const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

/* Accès anticipé : fenêtre de saisie du code */
function askCode(p) {
  const d = document.createElement('dialog'); d.className = 'early';
  d.innerHTML = '<form method="dialog"><h3></h3><p>Cet environnement est en accès anticipé. Saisis le code que tu as reçu.</p><input id="ecode" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Code d\'accès anticipé" placeholder="Code d\'accès"><div id="eerr" class="eerr" role="alert"></div><div class="erow"><button type="button" class="ghost" id="ecancel">Annuler</button><button type="submit" id="eok">Valider</button></div></form>';
  d.querySelector('h3').textContent = p.name + ' · accès anticipé';
  document.body.append(d); d.showModal(); d.querySelector('#ecode').focus();
  const close = () => { d.close(); d.remove(); };
  d.querySelector('#ecancel').onclick = close; d.addEventListener('cancel', () => d.remove());
  d.querySelector('form').onsubmit = async (e) => { e.preventDefault(); const ok = await EdunotaEarly.unlock(d.querySelector('#ecode').value); if (ok) location.href = p.href; else { d.querySelector('#eerr').textContent = 'Code incorrect.'; d.querySelector('#ecode').select(); } };
}

function renderPlatform(p) {
  const early = p.status === 'early', ok = p.status === 'available' || early;
  const card = el(ok ? 'a' : 'div', 'pcard ' + (ok ? 'is-on' : 'is-soon'));
  card.dataset.platform = p.id;
  if (ok) card.href = p.href; else card.setAttribute('aria-disabled', 'true');
  if (early) card.addEventListener('click', (e) => { if (window.EdunotaEarly && EdunotaEarly.has()) return; e.preventDefault(); askCode(p); });

  const top = el('div', 'ptop');
  top.append(el('span', 'plogo', p.logo), el('span', early ? 'badge early' : ok ? 'badge on' : 'badge', early ? 'Accès anticipé' : ok ? 'Disponible' : 'Bientôt disponible'));
  const foot = el('span', 'pcta', ok ? p.cta + ' →' : p.cta);
  card.append(top, el('h3', '', p.name), el('p', '', p.desc), foot);
  return card;
}

const host = document.getElementById('platforms');
PLATFORMS.forEach(p => host.append(renderPlatform(p)));

/* Thème : même clé que l'application pour rester synchronisé */
const root = document.documentElement;
document.getElementById('theme').onclick = () => {
  const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
  root.dataset.theme = t;
  try { localStorage.setItem('ed-theme', JSON.stringify(t)); } catch {}
};
/* Redirigé depuis une page protégée : ouvre directement la saisie du code */
if (/[?&]acces=pronote\b/.test(location.search) && !EdunotaEarly.has()) askCode(PLATFORMS.find((x) => x.id === 'pronote'));
