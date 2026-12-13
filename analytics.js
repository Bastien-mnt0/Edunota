'use strict';
// Statistiques Umami : uniquement des noms d'actions fixes, jamais de donnée saisie ni de donnée scolaire
(() => {
  const send = (name) => { try { if (window.umami) window.umami.track(name); } catch {} };
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-install],[data-tab],#demo');
    if (!t) return;
    if (t.matches('[data-install]')) send('clic-installer');
    else if (t.id === 'demo') send('demo-lancee');
    else if (/^[a-z]+$/.test(t.dataset.tab)) send('onglet-' + t.dataset.tab);
  }, true);
  addEventListener('appinstalled', () => send('app-installee'));
  // Refus des statistiques (bouton de la politique de confidentialité) : le script Umami lit « umami.disabled »
  const off = document.getElementById('noStats');
  if (!off) return;
  const isOff = () => { try { return !!localStorage.getItem('umami.disabled'); } catch { return false; } };
  const label = () => { off.textContent = isOff() ? 'Réactiver les statistiques sur cet appareil' : 'Refuser les statistiques sur cet appareil'; };
  off.addEventListener('click', () => { try { if (isOff()) localStorage.removeItem('umami.disabled'); else localStorage.setItem('umami.disabled', '1'); } catch {} label(); });
  label();
})();
