'use strict';
/* Installation de l'application (PWA) : service worker, bouton « Installer », fin de l'écran de lancement. */
(() => {
  const standalone = () => matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  /* Écran de lancement : retiré quand la page est chargée (durée minimale pour éviter un flash) */
  const splash = document.getElementById('splash');
  if (splash) {
    const t0 = performance.now();
    const hide = () => setTimeout(() => { splash.classList.add('done'); setTimeout(() => splash.remove(), 500); }, Math.max(0, 700 - (performance.now() - t0)));
    if (document.readyState === 'complete') hide(); else addEventListener('load', hide, { once: true });
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  const btns = [...document.querySelectorAll('[data-install]')];
  if (!btns.length || standalone()) return;
  let deferred = null;
  const show = () => btns.forEach((b) => b.classList.remove('hidden'));
  const hideBtn = () => btns.forEach((b) => b.classList.add('hidden'));

  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; show(); });
  addEventListener('appinstalled', () => { deferred = null; hideBtn(); });

  /* iPhone / iPad : pas d'invite système, on explique le geste */
  const help = () => {
    const back = document.createElement('div');
    back.className = 'inst-back';
    back.innerHTML = '<div class="inst-box" role="dialog" aria-modal="true" aria-labelledby="instT"><h3 id="instT">Installer EDUNOTA</h3><ol><li>Touche le bouton <b>Partager</b> (le carré avec une flèche) de ton navigateur.</li><li>Choisis <b>Sur l\u2019écran d\u2019accueil</b>.</li><li>Valide avec <b>Ajouter</b>.</li></ol><button type="button">Compris</button></div>';
    const close = () => back.remove();
    back.addEventListener('click', (e) => { if (e.target === back || e.target.tagName === 'BUTTON') close(); });
    document.addEventListener('keydown', function k(e) { if (e.key === 'Escape') { close(); document.removeEventListener('keydown', k); } });
    document.body.append(back);
    back.querySelector('button').focus();
  };
  if (ios) show();

  btns.forEach((b) => b.addEventListener('click', async () => {
    if (deferred) {
      const p = deferred; deferred = null;
      p.prompt();
      /* Une invite ne sert qu'une fois : le navigateur en redonnera une au prochain chargement */
      try { await p.userChoice; } catch {}
      hideBtn();
      return;
    }
    if (ios) help();
  }));
})();
