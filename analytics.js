'use strict';
// Statistiques Umami : uniquement des noms d'actions fixes, jamais de donnée saisie ni de donnée scolaire
(() => {
  const send = (name) => { try { if (window.umami) window.umami.track(name); } catch {} };
  // Clic sur un lien Instagram d'EDUNOTA : un seul nom d'action, avec l'emplacement du lien (valeur fixe, jamais de donnée saisie)
  const where = (a) => a.closest('.side') ? 'menu-app' : a.closest('.lf') ? 'pied-app' : a.closest('.nav') ? 'en-tete'
    : a.closest('#reseaux') ? 'section-reseaux' : a.closest('.social-band') ? 'bandeau' : a.closest('.foot') ? 'pied-de-page' : 'autre';
  document.addEventListener('click', (e) => {
    const ig = e.target.closest && e.target.closest('a[href^="https://www.instagram.com/edunota.fr"]');
    if (ig) { try { if (window.umami) window.umami.track('clic-instagram', { emplacement: where(ig) }); } catch {} return; }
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
