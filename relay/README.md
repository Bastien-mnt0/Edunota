# Relais EDUNOTA auto-hébergé (voie C)

Remplace le Cloudflare Worker : mêmes routes (`/api/gtk`, `/api/ed`, `/api/ed-file`, `/api/ed-upload`, `/api/ed-upload-file`), mêmes garde-fous (origine unique, liste blanche, limite de débit, tailles). Les identifiants ne passent plus que par ton serveur.

## Lancer
```
ALLOWED_ORIGIN=https://bastien-mnt0.github.io node relay.js        # Node 18+
# ou
docker build -t edunota-relay . && docker run -d --restart=always -p 127.0.0.1:8787:8787 -e ALLOWED_ORIGIN=https://bastien-mnt0.github.io edunota-relay
```
Place un proxy HTTPS devant (`Caddyfile` fourni). Variables : `ALLOWED_ORIGIN` (obligatoire), `PORT`, `HOST`, `TRUST_PROXY=1` (derrière un proxy), `ED_USER_AGENT`, `ED_VERSION`, `ED_CLOUD_VERSION`.

## Ensuite dans le site
1. `app.js` : mets l'URL du relais dans `WORKER_URL` (ex. `https://relais.example.org`).
2. `ecoledirecte.html` : même hôte dans `connect-src` (CSP) et dans le `preconnect`.
3. Quand tout fonctionne : `wrangler delete`, puis supprime `worker.js` et `wrangler.toml`.
4. Mets à jour `confidentialite.html` (sous-traitant : ton hébergeur remplace Cloudflare) et le README racine.

## Limite à connaître
Ce relais **n'emprunte pas** les en-têtes du site officiel (`Origin`, `Referer`, `User-Agent` de Chrome), contrairement à `worker.js` et `server.js`. Si EcoleDirecte refuse les relais (403), il sera refusé aussi : seule une autorisation d'EcoleDirecte (voie A) change cela. Teste d'abord avec un compte de test.

## Déployer sur Render (gratuit)
1. Pousse le projet sur GitHub (avec `render.yaml` à la racine et le dossier `relay/`).
2. Sur render.com : **New → Blueprint**, choisis le dépôt, valide. Le service `edunota-relay` (offre Free, région Frankfurt) se crée.
3. Note l'adresse obtenue (`https://edunota-relay-xxxx.onrender.com`).
4. Mets cette adresse dans `WORKER_URL` (`app.js`) et dans `connect-src` + `preconnect` (`ecoledirecte.html`), puis pousse.
5. L'offre gratuite s'endort après inactivité : la première requête peut mettre ~1 min à répondre.
