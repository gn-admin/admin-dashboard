const CACHE_NAME = 'gn-encuestas-v417';
const OFFLINE_URL = './offline.html';
const STATIC_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './publico.html',
  './css/publico.css',
  './css/styles.css',
  './js/config.js',
  './js/theme.js',
  './js/icons.js',
  './js/pwa.js',
  './js/auth.js',
  './js/api.js',
  './js/utils.js',
  './js/contrato-textos.js',
  './js/contrato-modelo.js',
  './js/acogida-textos.js',
  './js/dashboard.js',
  './js/dashboard-actividad.js',
  './js/dashboard-finanzas.js',
  './js/dashboard-apadrinamientos.js',
  './js/dashboard-blacklist.js',
  './js/dashboard-web.js',
  './js/web.js',
  './js/ficha-config.js',
  './js/publico-embed.js',
  './js/publico-compartir.js',
  './js/publico.js',
  './js/carnet-generator.js',
  './js/pdf-export.js',
  './js/app.js',
  './manifest.webmanifest',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-192.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/logo-nebak.jpg'
];

// Install: cache assets estaticos
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache:'reload' evita precachear una version vieja servida por la cache HTTP.
      .then(cache => cache.addAll(STATIC_ASSETS.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

// Activate: limpiar caches antiguos
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

// La pagina puede pedir activar la version nueva sin cerrar la app.
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// Fetch: cache-first para assets estaticos, network-first para API y
// navegacion (con pagina offline de reserva).
self.addEventListener('fetch', event => {
  // Solo GET se cachea/lee de cache; POST/PUT/etc pasan directo a la red
  // (caches.match con un POST devolveria undefined y romperia el flujo).
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);

  // API calls: network-first (no cachear datos de usuario)
  if (url.searchParams.has('endpoint') || url.pathname.includes('/api/')) {
    event.respondWith(
      fetch(event.request).catch(() =>
        caches.match(event.request).then(m => m || Response.error())
      )
    );
    return;
  }

  // Índice del prerender: red primero para no dejar la canónica congelada
  // (cache-first lo serviría viejo tras publicar o retirar una ficha).
  if (url.pathname.endsWith('/publicaciones/index.json')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request).then(m => m || Response.error()))
    );
    return;
  }

  // Navegacion: red primero; si no hay conexion, shell cacheada u offline.html
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .catch(() => caches.match(event.request)
          .then(m => m || caches.match(OFFLINE_URL)))
        .then(res => res || Response.error())
    );
    return;
  }

  // CDN de terceros (Firebase/gstatic): network-first, NUNCA cachear.
  // Si firebase-app se cacheara pero firebase-auth no, `firebase` existe
  // pero `firebase.auth` no -> error "firebase.auth is not a function".
  if (url.hostname.endsWith('gstatic.com') || url.pathname.includes('/firebasejs/')) {
    event.respondWith(fetch(event.request));
    return;
  }

  // Assets estaticos: cache-first
  event.respondWith(
    caches.match(event.request)
      .then(cached => {
        if (cached) return cached;
        return fetch(event.request)
          .then(response => {
            // Cachear nuevos assets
            if (response.status === 200) {
              const clone = response.clone();
              caches.open(CACHE_NAME)
                .then(cache => cache.put(event.request, clone));
            }
            return response;
          });
      })
  );
});


