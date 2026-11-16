/* Talaia · service worker: amb xarxa, l'app es comprova sempre contra el servidor (les actualitzacions arriben soles)
   i, sense xarxa, obre l'última versió guardada. Les fonts es guarden a la memòria cau.
   - «no-cache» revalida amb el servidor: si l'app no ha canviat respon 304 i no es tornen a baixar els 2,4 MB.
   - Només es guarda com a còpia fora de línia una resposta correcta (abans un error 404/500 la podia substituir). */
var CACHE = 'talaia-v3';
self.addEventListener('install', function (e) { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
function offlineCopy() { return caches.open(CACHE).then(function (c) { return c.match('index.html'); }); }
self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  var isPage = req.mode === 'navigate' || (url.origin === location.origin && /(\/|index\.html)$/.test(url.pathname));
  var isFont = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (isPage) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(function (r) {
      if (r && r.ok) { var cp = r.clone(); caches.open(CACHE).then(function (c) { return c.put('index.html', cp); }).catch(function () {}); return r; }
      /* el servidor ha respost amb error: millor l'última versió bona que una pàgina d'error */
      return offlineCopy().then(function (hit) { return hit || r; });
    }).catch(function () {
      return offlineCopy().then(function (hit) { return hit || new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Talaia</title><body style="font-family:system-ui,sans-serif;padding:32px;background:#4a1223;color:#f8ecc9"><h1>Talaia</h1><p>No hi ha connexió i encara no hi ha cap còpia guardada de l\'app. Torna-ho a provar quan tinguis xarxa.</p></body>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }); });
    }));
  } else if (isFont) {
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        var net = fetch(req).then(function (r) { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()).catch(function () {}); return r; }).catch(function () { return hit; });
        return hit || net;
      });
    }));
  }
});
