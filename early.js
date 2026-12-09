'use strict';
/* Accès anticipé : le code n'est stocké que sous forme d'empreinte. Ce n'est pas une protection forte (tout se passe dans le navigateur) : elle réserve l'accès aux personnes qui connaissent le code. */
(function () {
  var KEY = 'edunota-early', SHA = '5942d94f524882e0f29bf0a1e5a6dcc952eea1c0c21dd3588a3fc7db9716db0c', FAST = '4e7klskujp';
  var fast = function (s) { var h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (var i = 0; i < s.length; i++) { var k = s.charCodeAt(i); h1 = Math.imul(h1 ^ k, 2654435761); h2 = Math.imul(h2 ^ k, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
  var has = function () { try { return localStorage.getItem(KEY) === SHA; } catch (e) { return false; } };
  var unlock = function (code) {
    var c = String(code || '').trim().toLowerCase();
    var done = function (ok) { if (ok) { try { localStorage.setItem(KEY, SHA); } catch (e) {} } return ok; };
    if (window.crypto && crypto.subtle) {
      return crypto.subtle.digest('SHA-256', new TextEncoder().encode(c)).then(function (b) { return done(Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('') === SHA); });
    }
    return Promise.resolve(done(fast(c) === FAST));
  };
  window.EdunotaEarly = { has: has, unlock: unlock };
  if (document.documentElement.hasAttribute('data-early-gate') && !has()) { document.documentElement.style.visibility = 'hidden'; location.replace('index.html?acces=pronote'); }
})();
