/* offline cache for the TOEIC app */
// Keep this equal to VERSION in app.js and raise both on every release, so phones pick up the new files.
const CACHE = 'toeic-v1.3.0';
const FILES = ['./', 'index.html', 'app.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'fonts/pretendard.woff2', 'fonts/sourceserif.woff2',
  'data/vocab.json', 'data/p5.json', 'data/p6.json', 'data/p7.json', 'data/lc.json', 'data/cf.json', 'data/mock1.json', 'data/mock2.json', 'data/grammar.json'];
// cache: 'reload' skips the browser's HTTP cache, so a new version never stores old files
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'toeic-meta').map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(hit => {
    const net = fetch(e.request).then(r => { if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(e.request, cp)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});
// daily reminder: the push has no payload, so the message is fixed here
// The app saves its review dates in the 'toeic-meta' cache; the icon number is counted from them for today.
const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
async function setBadge() {
  try {
    if (!self.navigator || !self.navigator.setAppBadge) return;
    const r = await (await caches.open('toeic-meta')).match('badge'); if (!r) return;
    const td = ymd(new Date()), b = await r.json(), due = l => (l || []).filter(d => d && d <= td).length;
    // 1.2.0+: wrong words all count, right words up to the day's cap; older versions saved a plain list
    const n = Array.isArray(b) ? due(b) : due(b.w) + Math.min(b.day === td ? b.left : b.cap, due(b.k));
    if (n) await self.navigator.setAppBadge(n); else if (self.navigator.clearAppBadge) await self.navigator.clearAppBadge();
  } catch (e) { }
}
self.addEventListener('push', e => {
  e.waitUntil(Promise.all([setBadge(), self.registration.showNotification('오늘의 토익', { body: '오늘 할 단어와 문제가 준비됐어요. 눌러서 시작해요.', icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'daily', lang: 'ko' })]));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(ws => {
    // an open app is told to go to today's study (it leaves a question on screen alone); otherwise open it there
    const w = ws.find(c => 'focus' in c);
    if (w) { w.postMessage({ t: 'today' }); return w.focus(); }
    return self.clients.openWindow('./?go=today');
  }));
});
