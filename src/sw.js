const CACHE_NAME = 'gn-encuestas-v1081';
const OFFLINE_URL = './offline.html';
const STATIC_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './publico.html',
  './portal.html',
  './css/publico.css',
  './css/portal.css',
  './css/styles.css',
  './js/config.js',
  './js/theme.js',
  './js/push.js',
  './js/icons.js',
  './js/pwa.js',
  './js/auth.js',
  './js/realtime.js',
  './js/api.js',
  './js/subidas.js',
  './js/utils.js',
  './js/contrato-textos.js',
  './js/contrato-modelo.js',
  './js/acogida-textos.js',
  './js/encuestas-obligatorias.js',
  './js/encuestas-secciones.js',
  './js/crop-utils.js',
  './js/excel-export.js',
  './js/dashboard.js',
  './js/dashboard-actividad.js',
  './js/dashboard-finanzas.js',
  './js/dashboard-apadrinamientos.js',
  './js/dashboard-blacklist.js',
  './js/dashboard-web.js',
  './js/dashboard-push.js',
  './js/dashboard-backups.js',
  './js/dashboard-papelera.js',
  './js/dashboard-usuarios.js',
  './js/dashboard-auditoria.js',
  './js/portal.js',
  './js/ficha-config.js',
  './js/publico-embed.js',
  './js/publico-compartir.js',
  './js/publico.js',
  './js/carnet-generator.js',
  './js/contrato-paginar.js',
  './js/vendor/pdf-lib.min.js',
  './js/app.js',
  './manifest.webmanifest',
  './assets/icons/icon-180.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/badge-96.png',
  './assets/icons/icon-maskable-192.png',
  './assets/icons/icon-maskable-512.png',
  './assets/icons/logo-nebak.jpg'
];

// FCM en segundo plano. Si gstatic no esta disponible, el SW sigue funcionando
// para el resto de la PWA (offline/cache) y simplemente no recibe push.
//
// Iconos absolutos contra el scope del SW: con una ruta relativa la
// notificacion puede quedarse sin icono si el SW no esta en la raiz del sitio.
function urlIconoPush(ruta) {
  try { return new URL(ruta, self.registration.scope).href; }
  catch (e) { return './' + ruta; }
}

function opcionesNotificacion(data) {
  data = data || {};
  return {
    body: data.body || '',
    icon: urlIconoPush('assets/icons/icon-192.png'),
    badge: urlIconoPush('assets/icons/badge-96.png'),
    tag: data.tag || 'gn-push',
    timestamp: Date.now(),
    actions: [{ action: 'abrir', title: 'Abrir' }],
    data: { url: data.url || './' }
  };
}
try {
  importScripts('./js/config.js');
  importScripts(
    'https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js',
    'https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js'
  );
  if (typeof firebase !== 'undefined' && CONFIG && CONFIG.firebase) {
    if (!firebase.apps.length) firebase.initializeApp(CONFIG.firebase);
    firebase.messaging().onBackgroundMessage(payload => {
      // El backend manda data-only para que esta notificación sea la única.
      const data = (payload && payload.data) || {};
      return self.registration.showNotification(data.title || 'Grupo Nebak', opcionesNotificacion(data));
    });
  }
} catch (err) {
  console.warn('FCM no disponible en el service worker:', err && err.message);
}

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

// Click en una notificacion: reutiliza la ventana abierta, navega al destino y
// avisa a la app por postMessage. `navigate()` solo cambia el hash en algunos
// navegadores y puede fallar si la ventana no esta controlada; el mensaje
// cubre ese caso y, si no hay sesion, la app guarda el destino para despues
// del login en vez de mandar al dashboard.
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const destino = (event.notification.data && event.notification.data.url) || './';
  let url;
  try {
    const parsed = new URL(destino, self.registration.scope);
    // Si el enlace apunta a otro origen (p. ej. la web pública), se abre el
    // gestor en el mismo hash/ruta: evita que la alerta abra gruponebak.net.
    if (parsed.origin !== self.location.origin) {
      url = new URL(self.location.origin + '/admin-dashboard/' + (parsed.hash || '')).href;
    } else {
      url = parsed.href;
    }
  } catch (e) {
    url = new URL('./', self.registration.scope).href;
  }
  event.waitUntil((async () => {
    const ventanas = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const ventana of ventanas) {
      if (new URL(ventana.url).origin !== self.location.origin) continue;
      try { ventana.postMessage({ type: 'GN_NAVEGAR', url }); } catch (e) {}
      try { await ventana.focus(); } catch (e) {}
      try {
        if (ventana.url !== url && typeof ventana.navigate === 'function') await ventana.navigate(url);
      } catch (e) {}
      return;
    }
    await clients.openWindow(url);
  })());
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

  // `config.js` se genera en cada despliegue (p. ej. `REALTIME_ENABLED=false`
  // para apagar RTDB): red primero para que el cambio llegue en la siguiente
  // carga, con la copia cacheada como respaldo sin conexión.
  if (url.pathname.endsWith('/js/config.js')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => caches.match(event.request).then(m => m || Response.error()))
    );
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


