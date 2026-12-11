'use strict';
// Diagnostic de connexion Pronote, sans navigateur ni relais :
//   node diag.js                                   (serveur de démonstration officiel : demonstration / pronotevs)
//   node diag.js https://XXXX.index-education.net/pronote/ identifiant motdepasse [6|7]
// Affiche l'étape atteinte et le nom exact de l'erreur Pawnote (le mot de passe n'est jamais affiché).
const { _t } = require('./pronote.js'), P = _t.P;
const [url = 'https://demo.index-education.net/pronote/', username = 'demonstration', password = 'pronotevs', kind = '6'] = process.argv.slice(2);
(async () => {
  const s = P.createSessionHandle(_t.makeFetcher());
  console.log('1) lecture de la page d\'accueil et connexion…', url);
  try {
    const r = await P.loginCredentials(s, { url, kind: Number(kind) === 7 ? P.AccountKind.PARENT : P.AccountKind.STUDENT, username, password, deviceUUID: require('crypto').randomUUID() });
    console.log('2) CONNEXION RÉUSSIE · version Pronote', (s.instance.version || []).join('.'), '· compte :', s.user.name, '· jeton de reconnexion reçu :', !!r.token);
    P.clearPresenceInterval && P.clearPresenceInterval(s);
  } catch (e) {
    console.log('ÉCHEC :', e.name, '-', String(e.message).slice(0, 200));
    console.log('Pronote version vue :', s.instance && s.instance.version ? s.instance.version.join('.') : '(page non lue)');
  }
  process.exit(0);
})();
