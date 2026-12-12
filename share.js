/* Panneau de partage commun à EcoleDirecte et Pronote. Seuls le texte d'invitation et le lien sont partagés. */
window.openShare = (url, text) => {
  const full = text + ' ' + url, enc = encodeURIComponent;
  // Sur mobile, « Insta » passe par le partage du téléphone, qui transmet le message à Instagram.
  const mobile = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const instaNative = mobile && !!navigator.share;
  const sms = (/iPhone|iPad|iPod/.test(navigator.userAgent) ? 'sms:&body=' : 'sms:?body=') + enc(full);
  const icon = (d) => `<span class="shico">${d.startsWith('logo:') ? `<i class="shlogo ${d.slice(5)}" aria-hidden="true"></i>` : `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`}</span>`;
  const item = (id, label, d, href) => href
    ? `<a class="shitem" data-sh="${id}" href="${href.replace(/&/g, '&amp;')}"${href.startsWith('https:') ? ' target="_blank" rel="noopener noreferrer"' : ''}>${icon(d)}<span>${label}</span></a>`
    : `<button type="button" class="shitem" data-sh="${id}">${icon(d)}<span>${label}</span></button>`;

  document.getElementById('shsheet')?.remove();
  const box = document.createElement('dialog');
  box.id = 'shsheet';
  box.className = 'shsheet';
  box.autofocus = true; // évite l'anneau de focus sur la croix à l'ouverture
  box.setAttribute('aria-labelledby', 'shtitle');
  box.innerHTML = `<div class="shhead"><b id="shtitle">Inviter un ami</b><button type="button" class="shclose" data-sh="close" aria-label="Fermer">✕</button></div>
    <div class="shrow">${
      item('copy', 'Copier le lien', '<path d="M10 14a4 4 0 0 0 6 0l3-3a4.2 4.2 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4.2 4.2 0 0 0 6 6l1-1"/>') +
      item('sms', 'SMS', '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10.5h.01M12 10.5h.01M16 10.5h.01"/>', sms) +
      item('insta', 'Insta', 'logo:instagram', instaNative ? '' : 'https://www.instagram.com/direct/inbox/') +
      item('wa', 'WhatsApp', 'logo:whatsapp', 'https://wa.me/?text=' + enc(full)) +
      item('mail', 'E-mail', '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', 'mailto:?subject=' + enc('EDUNOTA') + '&body=' + enc(full)) +
      (navigator.share ? item('all', 'Voir tout', '<path d="M14 5l7 7-7 7v-4c-6 0-9 1.500-11 5 0-6 3-11 11-11z"/>') : '')
    }</div><p class="shmsg" role="status"></p>`;
  document.body.append(box);
  const msg = box.querySelector('.shmsg');
  const copy = (done) => navigator.clipboard.writeText(url).then(() => { msg.textContent = done; }, () => { msg.textContent = url; });

  box.addEventListener('click', async (e) => {
    const id = e.target.closest('[data-sh]')?.dataset.sh;
    if (e.target === box || id === 'close') return box.close(); // clic sur le voile ou la croix
    if (id === 'copy') copy('Lien copié.');
    // Instagram n'accepte pas de message pré-rempli depuis le web : on copie le lien, puis Instagram s'ouvre.
    if (id === 'insta' && instaNative) {
      copy('Choisis Instagram. Le lien est aussi copié.'); // secours si le message n'est pas repris
      try { await navigator.share({ text: full }); box.close(); }
      catch (err) { if (err.name !== 'AbortError') msg.textContent = url; }
    } else if (id === 'insta') copy('Lien copié : colle-le dans un message Instagram.');
    if (id === 'all') {
      try { await navigator.share({ title: 'EDUNOTA', text, url }); box.close(); }
      catch (err) { if (err.name !== 'AbortError') msg.textContent = url; }
    }
  });
  box.addEventListener('close', () => box.remove());
  box.showModal();
};
