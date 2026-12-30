/* Service worker Tokoku (PWA).
 * Aturan penting: data API TIDAK pernah disimpan di cache supaya stok,
 * penjualan, dan pembelian selalu data terbaru dari server.
 * Yang disimpan hanya tampilan aplikasi (file JS/CSS/gambar) agar cepat terbuka.
 * Naikkan VERSION jika ingin memaksa cache lama dibuang. */
const VERSION = 'tokoku-v1';
const SHELL_CACHE = `fg-shell-${VERSION}`;
const ASSET_CACHE = `fg-assets-${VERSION}`;
const PRECACHE = [
  '/offline.html',
  '/logo-tokoku.png',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('fg-') && k !== SHELL_CACHE && k !== ASSET_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // API, R2, dan domain lain: langsung ke jaringan, jangan disentuh.
  if (url.origin !== self.location.origin) return;

  // Buka halaman: utamakan jaringan, cadangan dari cache, terakhir halaman offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL_CACHE).then((c) => c.put('/index.html', copy));
          return res;
        })
        .catch(async () => {
          const cached = await caches.match('/index.html');
          return cached || caches.match('/offline.html');
        }),
    );
    return;
  }

  // File build (nama berhash): cache dulu, aman karena nama berubah tiap build.
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      caches.open(ASSET_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  // Gambar/ikon statis lain: tampilkan cache, perbarui di belakang layar.
  if (/\.(png|jpe?g|svg|webp|ico|webmanifest)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(req);
        const fresh = fetch(req)
          .then((res) => {
            if (res.ok) cache.put(req, res.clone());
            return res;
          })
          .catch(() => hit);
        return hit || fresh;
      }),
    );
  }
});
