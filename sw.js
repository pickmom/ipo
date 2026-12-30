/* 공개 사이트를 앱처럼 쓰게 하는 서비스 워커.
   항상 인터넷에서 새 파일을 먼저 받고, 받지 못할 때만 마지막으로 받아 둔 파일을 쓴다. */
const CACHE = 'gongmoju-v1';
const CORE = ['./', 'style.css', 'logic.js', 'store.js', 'prices.js', 'lockprices.js', 'lockstats.js', 'sectors.js', 'trends.js', 'ranges.js', 'returns.js', 'recent.js', 'qna.js', 'news.js', 'posts.js', 'guide.js', 'image.js', 'app.js', 'logo.png', 'profile.png', 'cover.png', 'schedule.json', 'dart.json', 'dart-past.json', 'rights.json', 'prices.json', 'last-prices.json', 'sectors.json', 'icon-192.png', 'manifest.webmanifest'];
const key = u => { const x = new URL(u); x.search = ''; x.hash = ''; if (x.pathname.endsWith('/index.html')) x.pathname = x.pathname.slice(0, -10); return x.href; };

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(async f => { const r = await fetch(f, { cache: 'no-cache' }); if (r.ok) await c.put(key(new URL(f, self.registration.scope)), r); }))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('gongmoju-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || !q.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), k = key(q.url);
    try {
      const r = await fetch(q.url, { cache: 'no-cache', signal: AbortSignal.timeout(8000) });
      if (r.ok) e.waitUntil(c.put(k, r.clone()));
      return r;
    } catch (err) {
      const old = await c.match(k);
      if (!old) throw err;
      if (/\/(schedule|dart|dart-past)\.json$/.test(k)) (await self.clients.get(e.clientId))?.postMessage({ offline: old.headers.get('date') });
      return old;
    }
  })());
});
