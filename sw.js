// «Service worker»: guarda una copia de la app y del catálogo en el móvil para que
// funcione aunque no haya cobertura (por ejemplo, dentro del súper).
// Estrategia: SIEMPRE se intenta primero la versión nueva de internet. Solo si no hay
// conexión, o tarda más de 3 segundos, se usa la copia guardada.

const CACHE = 'despensa-v3';
const BASICOS = ['./', 'index.html', 'styles.css', 'app.js', 'config.js', 'data.js', 'nutricion.js',
  'manifest.json', 'icon-180.png', 'icon-192.png', 'catalogo.json'];
const ESPERA_MAX = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(BASICOS.map(u => new Request(u, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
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
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const clave = url.pathname.endsWith('/') ? './' : url.pathname.split('/').pop();
    // «no-cache»: pregunta siempre al servidor si hay versión nueva
    const red = fetch(url.origin + url.pathname, { cache: 'no-cache' })
      .then(r => { if (r.ok) cache.put(clave, r.clone()); return r; });
    const guardada = await cache.match(clave);
    if (!guardada) return red;
    const tarde = new Promise(res => setTimeout(() => res(null), ESPERA_MAX));
    try {
      const r = await Promise.race([red, tarde]);
      if (r && r.ok) return r;
    } catch { /* sin conexión */ }
    e.waitUntil(red.catch(() => {}));   // sigue descargando para la próxima vez
    return guardada;
  })());
});
