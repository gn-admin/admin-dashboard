# Parte II · Fase 2: suscripción del frontend a Firebase Realtime Database — 2026-12-20

## Estado

**Desplegado y verificado en producción el 2026-12-20** (commit `5351a1d`, `CACHE_NAME` `gn-encuestas-v1024`, backend v369). Continúa la Fase 1 ya desplegada (RTDB en Bélgica, reglas publicadas y trigger de reintentos cada 5 min).

## Qué hace

- Nuevo módulo `src/js/realtime.js`. Tras el login (`Dashboard.init`) carga **de forma diferida** el SDK compat de Database (`firebase-database-compat.js` de gstatic; `index.html` no lo incluye) y escucha `/events/{uid}`.
- Cada dominio de `/events/{uid}` guarda el último aviso `{id, v, ts, accion, actor_uid}`. La primera lectura solo siembra; las siguientes comparan versiones.
- **Ignora avisos propios**: `actor_uid` igual al uid actual, o versión marcada por `_marcarGuardadoPropio` (`_versionPropia`).
- **Agrupa por dominio** (debounce de 400 ms, queda la última versión) y llama a `Dashboard._realtimeAplicar(eventos)`.
- `Dashboard._realtimeAplicar`:
  - Pestaña oculta: guarda los avisos en `_realtimePendientes` y no repinta; al volver la pestaña se aplican.
  - Dominio que no muestra la pantalla visible: marca su lista como no cargada (`_loaded[k] = false`) sin repintar; se recargará al entrar.
  - Dominio visible: reutiliza `_refrescarListaVisible(dominios)` (solo refresca el dominio afectado, respeta formularios y modales abiertos). Si no se pudo refrescar, no confirma la versión y el sondeo lo reintenta. Al aplicar, confirma `_syncVersions`, limpia pendientes y avisa del refresco rápido.
- **Offline y reconexión**: escucha `.info/connected`. Si se cae después de haber conectado, muestra un aviso discreto «Sin conexión en tiempo real. Actualizando por sondeo.» (`#realtime-offline-banner`, clase `.realtime-offline-banner`). El sondeo (`sync`) sigue activo como red de seguridad.
- **Logout y cambio de cuenta**: `Dashboard.resetUserState` (lo llama `setUser` en login/logout) cancela la suscripción con `Realtime.detener()` y limpia los pendientes.
- **Multi-pestaña**: una suscripción por pestaña; el evento `storage` existente sigue invalidando las demás.
- **Interruptor**: `CONFIG.realtime.habilitado` (generado desde `REALTIME_ENABLED`, por defecto `true`). Si es `false`, o falta `CONFIG.firebase.databaseURL`, o falla el SDK o la conexión, no se suscribe nada y la app funciona igual que antes (sondeo).

## Configuración

- `scripts/gen-config.js`: añade `firebase.databaseURL` (desde `FIREBASE_DATABASE_URL`) y `realtime.habilitado` (desde `REALTIME_ENABLED`, `false` solo si vale exactamente `false`).
- `.github/workflows/deploy.yml`: inyecta `FIREBASE_DATABASE_URL` (variable/secreto o, por defecto, la URL pública de la base de producción) y `REALTIME_ENABLED`.
- `.env` local: `FIREBASE_DATABASE_URL=https://grupo-nebak-default-rtdb.europe-west1.firebasedatabase.app` y `REALTIME_ENABLED=true`. La URL es pública; el secreto sigue solo en Propiedades del script.
- `src/index.html`: la CSP `connect-src` permite `https://*.firebasedatabase.app` y `wss://*.firebasedatabase.app`; se carga `js/realtime.js` con `defer`.
- `src/sw.js`: `CACHE_NAME` sube a **gn-encuestas-v1024** y se precachea `./js/realtime.js`.
- `src/css/styles.css`: estilo del aviso `.realtime-offline-banner` (mismo patrón que `.sync-live-banner`).

## Pruebas

- `tests/realtime-fase2.test.js` (27 pruebas): interruptor y requisitos, primera lectura, avisos ajenos/propios/repetidos, agrupación con debounce, `iniciar`/`detener` con SDK simulado, SDK caído sin romper la app, cambio de cuenta durante la carga, aviso de desconexión, `_realtimeAplicar` (visible, otro dominio, versión propia, modal abierto, pestaña oculta y flush) y comprobaciones estáticas (CSP, script diferido, SW v1024, gen-config y workflow).
- Tests de caché actualizados a `gn-encuestas-v1024` (7 archivos).
- Dirigidos: 324/324 en local (realtime fase 1 y 2, sync, refresco, diseño, configuración y caché). `npm run auditar:local`: 138 vistas / 6 roles / 0 avisos, sin peticiones externas reales (la auditoría usa una config sin `databaseURL`, así que RTDB queda apagado ahí).

## Verificado en producción (2026-12-20)

- Workflows **Deploy a GitHub Pages** y **Auditoría local UI/UX** en verde para `5351a1d`.
- `https://gn-admin.github.io/admin-dashboard/` sirve `gn-encuestas-v1024`, `CONFIG.firebase.databaseURL` con la URL de RTDB y `CONFIG.realtime.habilitado: true`.
- Con login real de administración (Playwright, solo lectura): `Realtime.estado()` = `activo`, `_conectado` = `true`, `_ref` abierto sobre `events/{uid}`, SDK de Database cargado tras el login y **0 errores de consola**.
- No se escribió ningún dato real ni de prueba durante la comprobación.

## Pendiente

- Fase 3 (reducir el sondeo con RTDB activo) y Fase 4 (monitorización y apagado de emergencia) del plan.
