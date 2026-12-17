// מאפשר לפתוח את האפליקציה גם בלי אינטרנט. כשיש רשת, תמיד נטענת הגרסה החדשה.
const CACHE = 'my-tasks-v3';
const FILES = ['./', 'index.html', 'css/style.css', 'manifest.webmanifest', 'fonts/assistant-hebrew.woff2', 'fonts/assistant-latin.woff2', 'icons/icon-192.png', 'icons/icon-180.png',
  ...['utils', 'platform', 'store', 'calendar', 'views', 'editor', 'files', 'gcal', 'help', 'app'].map(n => `js/${n}.js`)];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('my-tasks-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await fetch(e.request, { cache: 'no-cache', signal: AbortSignal.timeout(5000) });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch { return (await c.match(e.request, { ignoreSearch: true })) || (e.request.mode === 'navigate' ? c.match('./') : Response.error()); }
  })());
});
