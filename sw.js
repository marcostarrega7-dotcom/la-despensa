// «Service worker»: guarda una copia de la app y del catálogo en el móvil para que
// se abra al instante y funcione aunque no haya cobertura (por ejemplo, dentro del súper).
// Estrategia: se responde con la copia guardada y, a la vez, se descarga la versión nueva
// para la próxima vez.

const CACHE = 'despensa-v1';
const BASICOS = ['./', 'index.html', 'styles.css', 'app.js', 'config.js', 'data.js',
  'manifest.json', 'icon-180.png', 'icon-192.png', 'catalogo.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(BASICOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Solo los archivos de la propia app; Supabase, Open Food Facts y las fotos van directos a internet
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const clave = url.pathname.endsWith('/') ? './' : url.pathname.split('/').pop();
    const guardada = await cache.match(clave === './' ? './' : clave, { ignoreSearch: true });
    const nueva = fetch(e.request).then(r => { if (r.ok) cache.put(clave, r.clone()); return r; });
    if (guardada) { e.waitUntil(nueva.catch(() => {})); return guardada; }
    return nueva;
  }));
});
