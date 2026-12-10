/* 오늘 밤 여기 — 오프라인용 (한 번 본 화면·자료를 휴대폰에 저장) */
const V = 'chabak-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
const TILE_MAX = 800;   // 지도 그림은 본 곳만, 최대 800장

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => !k.startsWith(V)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimTiles() {
  const c = await caches.open(V + '-tiles'), ks = await c.keys();
  for (let i = 0; i < ks.length - TILE_MAX; i++) await c.delete(ks[i]);
}
async function networkFirst(req, name) {
  const c = await caches.open(name);
  try { const r = await fetch(req); if (r && r.ok) c.put(req, r.clone()); return r; }
  catch (e) { const m = await c.match(req, { ignoreSearch: req.mode === 'navigate' }); if (m) return m; throw e; }
}
async function cacheFirst(req, name, after) {
  const c = await caches.open(name), m = await c.match(req);
  if (m) return m;
  const r = await fetch(req);
  if (r && (r.ok || r.type === 'opaque')) { c.put(req, r.clone()); if (after) after(); }
  return r;
}
async function staleWhileRevalidate(req, name) {
  const c = await caches.open(name), m = await c.match(req);
  const net = fetch(req).then(r => { if (r && r.ok) c.put(req, r.clone()); return r; }).catch(() => m);
  return m || net;
}

self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (req.mode === 'navigate') { e.respondWith(networkFirst(req, V)); return; }
  if (u.origin === location.origin) {
    if (/version\.txt$/.test(u.pathname)) return;   // 새 판 확인은 늘 인터넷에서 (저장 안 함)
    if (/\/data\//.test(u.pathname) || /\.(png|webmanifest)$/.test(u.pathname)) { e.respondWith(staleWhileRevalidate(req, V)); return; }
    e.respondWith(networkFirst(req, V)); return;
  }
  if (u.hostname === 'tile.openstreetmap.org') { e.respondWith(cacheFirst(req, V + '-tiles', trimTiles)); return; }
  if (/cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.(googleapis|gstatic)\.com/.test(u.hostname)) { e.respondWith(cacheFirst(req, V + '-lib')); return; }
  if (u.hostname === 'script.google.com' && u.searchParams.get('list')) { e.respondWith(networkFirst(req, V + '-api')); return; }
  // 그 밖의 실시간 조회(위치·날씨·충전소·후기·경로)는 저장하지 않음
});
