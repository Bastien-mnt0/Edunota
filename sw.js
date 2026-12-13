'use strict';
/* Service worker minimal : rend l'application installable. Il ne met rien en cache (les données
   scolaires ne doivent jamais être stockées ici, et chaque mise à jour du site est prise en compte tout de suite). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* réseau direct */ });
