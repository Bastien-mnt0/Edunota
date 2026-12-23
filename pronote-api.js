'use strict';
/* EDUNOTA · Pronote — couche réseau : relais, session, reconnexion par jeton, mode démonstration.
   Aucun mot de passe n'est conservé : seul le jeton de reconnexion fourni par Pronote peut l'être, et uniquement si l'utilisateur le demande. */
(() => {
  const RELAY = ['localhost', '127.0.0.1'].includes(location.hostname) ? '' : 'https://edunota-relay.onrender.com'; // en local : server.js (même adresse) ; en ligne : relais
  // Réveil du relais (hébergement gratuit : il s'endort après quelques minutes sans visite et met ~50 s à redémarrer) : dès l'arrivée sur la page,
  // au retour sur l'onglet, et avant chaque requête (on attend son réveil au lieu d'échouer).
  let relayUp = 0, relayWake = null;
  function wakeRelay() {
    if (PN.demo) return Promise.resolve();
    if (Date.now() - relayUp < 4 * 60e3) return Promise.resolve();
    if (!relayWake) relayWake = fetch(RELAY + '/healthz', { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(70000) }).then((r) => { if (r.ok) relayUp = Date.now(); }).catch(() => {}).finally(() => { relayWake = null; });
    return relayWake;
  }
  const KEEP = 'pn-refresh', DEVICE = 'pn-device', SID = 'pn-sid', RES = 'pn-res', CHILD = 'pn-child'; // CHILD : rang du dernier enfant consulté (compte parent), sur cet appareil
  const jget = (st, k) => { try { const v = st.getItem(k); return v == null ? null : JSON.parse(v); } catch { return null; } };
  const jset = (st, k, v) => { try { st.setItem(k, JSON.stringify(v)); } catch {} };
  const jdel = (st, k) => { try { st.removeItem(k); } catch {} };

  class PNError extends Error { constructor(message, code, status) { super(message); this.code = code; this.status = status; } }
  const PN = { demo: false, sid: null, user: null, refresh: null, keep: false, memo: new Map(), denied: new Set(), onExpired: () => {} };
  wakeRelay();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeRelay(); });

  const device = () => { let d = jget(localStorage, DEVICE); if (typeof d !== 'string' || !/^[0-9a-f-]{36}$/i.test(d)) { d = crypto.randomUUID(); jset(localStorage, DEVICE, d); } return d; };

  async function post(path, body, { blob = false, timeout = 90e3 } = {}) {
    await wakeRelay();
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
    let res;
    try { res = await fetch(RELAY + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal, cache: 'no-store', credentials: 'omit' }); }
    catch (e) { throw new PNError(e.name === 'AbortError' ? 'Le relais met trop de temps à répondre : réessaie dans un instant.' : 'Relais EDUNOTA injoignable : vérifie ta connexion, puis réessaie.', 'net'); }
    finally { clearTimeout(t); }
    if (blob && res.ok) return res.blob();
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new PNError(j.error || 'Erreur du relais (' + res.status + ')', j.code, res.status);
    return j;
  }

  function setUser(u) { PN.user = u; jset(sessionStorage, RES, u.res || 0); return u; }
  function remember(r) {
    PN.refresh = { url: r.url, username: r.username, token: r.token, kind: r.kind };
    if (PN.keep) jset(localStorage, KEEP, PN.refresh); else jdel(localStorage, KEEP);
  }
  async function login(mode, f, keep, restore = true) {
    PN.demo = false; PN.memo.clear(); PN.keep = !!keep;
    if (mode !== 'token') PN.denied.clear();
    if (mode !== 'token') jdel(localStorage, CHILD); // nouvelle connexion : on ne reprend pas l'enfant d'un autre compte
    const body = { mode, deviceUUID: device(), kind: Number(f.kind) || 6 };
    if (mode === 'qr') Object.assign(body, { qr: f.qr, pin: f.pin });
    else if (mode === 'credentials') Object.assign(body, { url: f.url, username: f.username, password: f.password });
    else Object.assign(body, { url: f.url, username: f.username, token: f.token });
    const r = await post('/api/pn/login', body);
    PN.sid = r.sid; jset(sessionStorage, SID, r.sid); remember(r.refresh);
    let u = setUser(r.user);
    // Compte parent : on rouvre l'enfant consulté en dernier
    const i = jget(localStorage, CHILD);
    if (restore && Number.isInteger(i) && i > 0 && i < u.resources.length && i !== u.res) { try { u = setUser(await post('/api/pn/use', { sid: PN.sid, index: i })); } catch { /* on reste sur le premier enfant */ } }
    return u;
  }
  const stored = () => { const r = jget(localStorage, KEEP); return r && typeof r.url === 'string' && typeof r.username === 'string' && typeof r.token === 'string' ? r : null; };
  async function resume() { // 1) session du relais encore ouverte  2) jeton enregistré sur l'appareil
    const sid = jget(sessionStorage, SID);
    if (sid && !PN.demo) { try { PN.sid = sid; PN.keep = !!stored(); const u = await post('/api/pn/use', { sid, index: jget(sessionStorage, RES) || 0 }); PN.refresh = stored(); return setUser(u); } catch { PN.sid = null; jdel(sessionStorage, SID); } }
    const r = stored(); if (!r) return null;
    return login('token', { url: r.url, username: r.username, token: r.token, kind: r.kind }, true);
  }
  let reloginP = null;
  async function relogin() {
    if (!PN.refresh) throw new PNError('Session expirée : reconnecte-toi.', 'expired', 401);
    const idx = PN.user ? PN.user.res : 0, r = PN.refresh;
    reloginP ||= login('token', { url: r.url, username: r.username, token: r.token, kind: r.kind }, PN.keep, false).then(async (u) => { if (idx) setUser(await post('/api/pn/use', { sid: PN.sid, index: idx })); return u; }).finally(() => { reloginP = null; });
    return reloginP;
  }
  let lastRelogin = 0;
  async function secured(fn) {
    const sid0 = PN.sid; // session utilisée au départ de cette requête
    try { return await fn(); }
    catch (e) {
      if (e.code !== 'expired' || PN.demo) throw e;
      // Le relais a perdu la session (redémarrage, mise en veille) : plusieurs requêtes échouent en même temps. Si une autre a déjà rétabli la session,
      // celle-ci n'a pas à déconnecter : on attend la reconnexion en cours puis on rejoue simplement avec la nouvelle session.
      if (reloginP) { try { await reloginP; } catch { PN.onExpired(); throw new PNError('Session expirée : reconnecte-toi.', 'expired', 401); } }
      if (PN.sid && PN.sid !== sid0) {
        try { return await fn(); }
        catch (e3) { if (e3.code === 'expired') { PN.onExpired(); throw new PNError('Session expirée : reconnecte-toi.', 'expired', 401); } throw e3; }
      }
      // Une reconnexion toute récente n'a pas rétabli la session : on s'arrête (retour à l'écran de connexion) au lieu de boucler et d'épuiser les tentatives autorisées.
      if (Date.now() - lastRelogin < 20e3 && !reloginP) { PN.onExpired(); throw new PNError('Session expirée : reconnecte-toi.', 'expired', 401); }
      if (!reloginP) lastRelogin = Date.now();
      try { await relogin(); } catch (er) { console.warn('EDUNOTA : reconnexion automatique impossible —', er && er.message); PN.onExpired(); throw new PNError('Session expirée : reconnecte-toi.', 'expired', 401); }
      try { return await fn(); }
      catch (e2) { if (e2.code === 'expired') { PN.onExpired(); throw new PNError('Session expirée : reconnecte-toi.', 'expired', 401); } throw e2; }
    }
  }
  async function call(op, params = {}, ttl = 45e3) {
    const key = op + JSON.stringify(params), hit = PN.memo.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.v;
    if (PN.denied.has(op)) throw new PNError('Pronote refuse l\'accès à cette information avec ce compte.', 'denied', 403);
    let v;
    try { v = PN.demo ? await window.PronoteDemo.data(op, params) : await secured(() => post('/api/pn/data', { sid: PN.sid, op, ...params })); }
    catch (e) { // Pronote ferme la session après un refus d'accès : on ne redemande pas la même opération (sinon boucle de reconnexions)
      if (e.status === 403 && !e.code && /^Pronote refuse/.test(e.message)) { PN.denied.add(op); console.warn('EDUNOTA : Pronote refuse l\'opération', op); }
      throw e;
    }
    PN.memo.set(key, { v, at: Date.now() });
    return v;
  }
  const forget = (op) => { for (const k of [...PN.memo.keys()]) if (!op || k.startsWith(op)) PN.memo.delete(k); };
  async function use(index) {
    PN.memo.clear(); PN.denied.clear();
    if (PN.demo) return setUser(window.PronoteDemo.use(index));
    const u = setUser(await secured(() => post('/api/pn/use', { sid: PN.sid, index })));
    if (u.res > 0) jset(localStorage, CHILD, u.res); else jdel(localStorage, CHILD);
    return u;
  }
  async function file(a) {
    if (PN.demo) return window.PronoteDemo.file(a);
    return secured(() => post('/api/pn/file', { sid: PN.sid, url: a.u }, { blob: true }));
  }
  async function logout() { // déconnexion complète : relais, jeton, identifiant d'appareil, caches
    const sid = PN.sid; PN.sid = null; PN.user = null; PN.refresh = null; PN.keep = false; PN.memo.clear(); PN.denied.clear(); PN.demo = false;
    jdel(localStorage, KEEP); jdel(localStorage, DEVICE); jdel(localStorage, CHILD); jdel(sessionStorage, SID); jdel(sessionStorage, RES);
    if (sid) { try { await post('/api/pn/logout', { sid }, { timeout: 8e3 }); } catch {} }
  }
  async function startDemo() {
    if (!window.PronoteDemo) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'pronote-demo.js?v=3'; s.onload = ok; s.onerror = () => ko(new PNError('Démonstration indisponible : réessaie dans un instant.')); document.head.appendChild(s); });
    PN.sid = null; PN.refresh = null; PN.keep = false; PN.memo.clear(); PN.demo = true;
    jdel(sessionStorage, SID);
    return setUser(window.PronoteDemo.user());
  }
  Object.assign(PN, { PNError, login, resume, call, forget, use, file, logout, startDemo, stored,
    instance: (url) => post('/api/pn/instance', { url }), geo: (lat, lon) => post('/api/pn/geo', { lat, lon }) });
  window.PN = PN;
})();
