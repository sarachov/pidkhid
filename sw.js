// Сторінка — спершу з мережі (щоб оновлення приходили одразу).
// Картинки, анімації й код мають хеш у назві й ніколи не змінюються — їх беремо з кешу миттєво.
const C = 'nextset-v10';
const ASSETS = 'forma-assets-v1';
self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const c = await caches.open(C);
      const html = await (await fetch('./index.html', { cache: 'reload' })).text();
      const js = [...html.matchAll(/src="(\.\/[^"]+)"/g)].map((m) => m[1]);
      await c.addAll(['./', './index.html', './manifest.webmanifest', './icon-192.png']);
      const a = await caches.open(ASSETS);
      await a.addAll(js);
      self.skipWaiting();
    })().catch(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== C && k !== ASSETS) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
const immutable = (u) => /\/(assets|_expo\/static)\//.test(u.pathname);
self.addEventListener('fetch', (e) => {
  const r = e.request;
  const u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (immutable(u)) {
    e.respondWith(
      caches.open(ASSETS).then((c) =>
        c.match(r, { ignoreSearch: true }).then(
          (hit) =>
            hit ||
            fetch(r).then((res) => {
              if (res.ok) c.put(r, res.clone()).catch(() => {});
              return res;
            }),
        ),
      ),
    );
    return;
  }
  e.respondWith(
    fetch(r)
      .then((res) => {
        const copy = res.clone();
        caches.open(C).then((c) => c.put(r, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(r, { ignoreSearch: true }).then((m) => m || caches.match('./index.html'))),
  );
});
