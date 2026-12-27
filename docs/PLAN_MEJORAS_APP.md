# Plan único — Mejoras de la app (calidad, seguridad, rendimiento, UX y tiempo real)

> **Fecha:** 2026-12-20
> **Estado base (2026-12-20):** commit `f4e0782` en `main` y publicado; Apps Script **v361** en el despliegue activo (`AKfycbw4_…`) y en el nuevo (`AKfycbyew_…`); `CACHE_NAME = gn-encuestas-v1007`; 60 archivos de test y 556 pruebas en verde; auditoría local UI/UX: 141 vistas, 5 roles, 0 avisos.
> **Estado vigente (2026-12-23):** la Parte I está cerrada y la Parte II (tiempo real) está desplegada; backend activo **v387**, frontend publicado en `main` (commit `b9a04a9`) y caché publicada **`gn-encuestas-v1057`** (commit `708bcd9`: vídeos en la galería de publicaciones); el commit `1b6fed3` publicó **`gn-encuestas-v1061`** (adopciones simplificadas: 5 fases, entrega al salir de Contrato y Seguimiento opcional con clase Adaptación/rutinario; incluye v1058–v1060 de Final feliz y topbar; los vídeos de Final feliz requieren desplegar backend); `gn-encuestas-v1062` corrige el alto del campo de búsqueda de la topbar; `gn-encuestas-v1063` añade iconos propios en Herramientas, pestañas Usuarios/Roles y la nueva vista de Roles (desplegada); `gn-encuestas-v1064` añade el paso opcional de galería en el alta de animal. Quedan pendientes operativos de la Parte II (medición semanal, cola `RTDB_OUTBOX`, trigger diario de salud) y la prueba manual con sesión admin real. Ver `docs/ESTADO_GENERAL.md`. El antiguo `PLAN_SIN_REALTIME.md` (Plan A) se retiró por estar terminado.
> **Alcance:** un solo plan para todo lo pendiente. La ejecución se hace en este orden: primero todo lo que **no** es tiempo real (Parte I); cuando esté cerrado y verificado, la sincronización en tiempo real (Parte II). Todo lo de `sync`, poll, cuotas de Apps Script y Firebase Realtime Database vive en la Parte II.
> **Reglas:** repositorio público (sin secretos, emails reales ni IDs de hojas); pruebas con datos `ZZ TEST` o fixtures; al tocar `src/js` o `src/css`, subir `CACHE_NAME` y actualizar los tests de caché y la auditoría local.

## 0. Orden de ejecución

1. **Parte I — Calidad, seguridad, rendimiento y UX** (Fases 0 a 3). Se cierra por completo antes de tocar tiempo real.
2. **Parte II — Tiempo real** (Fases 0 a 4), solo cuando la Parte I esté en producción y verificada.
3. La Parte II depende de la fuente única de permisos de la Parte I (C04). No empezar la Parte II hasta resolver C04.

---

# Parte I — Calidad, seguridad, rendimiento y UX (fuera de tiempo real)

## 1. Resumen ejecutivo

La aplicación está en buen estado funcional: el Plan A está cerrado y en producción, las pruebas pasan y la auditoría automática de UI no da avisos. Los problemas que quedan no son de funcionalidad rota, sino de **protección de datos, permisos, copias, rendimiento y mantenimiento**.

Los cinco puntos más importantes:

1. **C01 (crítico) — El rol `consulta` puede leer casi cualquier dato por API.** En `apps-script/SyncComun.gs`, `_canReadEndpoint` devuelve `true` para `consulta` después de bloquear solo unos pocos endpoints. Como `DataFilter` devuelve todo si las filas no tienen `userId`, una cuenta `consulta` puede pedir `blacklist`, `contratos`, `socios`, `donaciones`, `gastos`, `documentos`, etc. El frontend oculta los menús, pero el backend no lo impide. Debe corregirse en la **Fase 0**.
2. **C02 (alto) — Riesgo de perder trabajo escrito en el navegador.** La recarga automática del service worker (`src/js/pwa.js:_puedeRecargar`) solo mira si hay un modal abierto o un campo con foco. Si el formulario está sucio pero sin foco, o la pestaña está oculta, se recarga y se pierde lo escrito.
3. **C03 (alto) — La cola offline reintenta para siempre los errores permanentes.** `flushPendingOps` vuelve a guardar en cola cualquier error (incluidos 409 y validaciones), no muestra cuáles quedaron pendientes y no caduca. Además guarda operaciones con datos personales en `localStorage` sin caducidad.
4. **C04 (alto) — Permisos de roles repartidos y cambios de rol sin control de concurrencia.** Hay tres fuentes (`ROLES_USUARIOS` en `Acceso.gs`, `ADMIN_EMAILS` en `Config.gs` y `_paginasPorRol` + `_canReadEndpoint`/`_canWriteEndpoint`). Dos admins pueden pisarse los cambios de rol (no hay `LockService` ni versión) y esos cambios no quedan en la hoja `Auditoria` ni entran en el backup.
5. **C05 (alto) — Carga inicial pesada y código muy grande.** `index.html` carga 33 scripts (~2,46 MB sin comprimir); `dashboard.js` tiene 26k líneas (1,6 MB) y `styles.css` 21k líneas. El service worker precachea 51 recursos (~4,24 MB) y lo vuelve a bajar completo con cada cambio de `CACHE_NAME`.

## 2. Evidencias y método

Revisión manual del código versionado, del backend local (`apps-script/`), de los flujos de CI y de la producción publicada, más la ejecución de:

- `npm test`: 60 archivos, 556/556 (una pasada completa con un timeout aislado de `firma-online.test.js` que pasó al repetirlo solo; ver C21).
- `node scripts/tests-de-cambios.mjs --estricto`: 251/251.
- `node scripts/auditoria-local-ui.mjs`: 141 vistas, 5 roles, 0 avisos.
- Comprobaciones de producción: `health` 200, configuración publicada con `pushVapidKey`, service worker `gn-encuestas-v1007`, login con cuenta de prueba `tesoreria`, KPIs clicables de Apadrinamientos y rechazo 403 de endpoints admin con rol no admin.
- Medida de tamaños: 33 scripts en `index.html` = 2.462 KB; recursos de `STATIC_ASSETS` de `sw.js` = 51 archivos y 4.240 KB; `pdf-lib.min.js` = 513 KB; `web.js` = 420 KB; `dashboard.js` = 1,6 MB; `styles.css` = 21.447 líneas.
- Recuento de código: 198 `catch` vacíos o silenciosos en `src/js/*.js`; 12 de los 60 tests usan Playwright.

## 3. Catálogo de defectos y riesgos

| ID | Sev. | Evidencia | Defecto / riesgo | Cambio sugerido |
|---|---|---|---|---|
| **C01** | Crítica | `SyncComun.gs:10-54` (`_canReadEndpoint` devuelve `true` para `consulta`); `Acceso.gs:534-558` (`filterDataByRole` devuelve todo sin `userId`) | El rol `consulta` puede leer por API datos sensibles (`blacklist`, `contratos`, `socios`, `donaciones`, `gastos`, `documentos`, `familias`, `acogidas`, `adopciones`, `actividad`…). Solo se le bloquean unos pocos endpoints. | Lista blanca explícita para `consulta` (solo `user-profile`, `inicio`, `sync`, `listas`, `animales`, `grupos`, encuestas si el producto lo exige). Test de matriz rol→endpoint en `SyncComun`/`Code.gs`. Revisar también la lista de `voluntario` (`encuestas-datos`, `documentos`) con el equipo. |
| **C02** | Alta | `pwa.js:209-225`; `sw.js:98-110` (`skipWaiting` automático); `app.js:44-70` (registro SW duplicado de reserva) | La actualización automática puede recargar con un formulario sucio sin foco o en pestaña oculta y perder datos. Hay dos mecanismos de registro/recarga distintos (uno sin comprobación de formularios). | Registrar formularios sucios (`data-dirty`) y comprobar también `gn_pending_ops`, `[data-guardando]`, modales y foco. Si hay trabajo sin guardar: mostrar aviso «Actualizar cuando termine» y no recargar. Unificar en `Pwa` y eliminar el registro muerto de `app.js`. |
| **C03** | Alta | `dashboard.js:10047-10090`; `dashboard-finanzas.js:280`; `auth.js:87` | `flushPendingOps` reencola cualquier error indefinidamente (409, validación, permiso); no hay estado fallido visible, ni reintento manual, ni caducidad. Las operaciones en cola pueden contener datos personales. | Clasificar error transitorio (red/timeout) y permanente (4xx/validación/conflicto). Los permanentes van a una bandeja «pendientes con error» visible, con Reintentar / Descartar. Añadir TTL y reducir el payload guardado. Tests de ambos caminos. |
| **C04** | Alta | `Acceso.gs:243-291` (`usuarioRolGuardar`/`Eliminar`), `Acceso.gs:40-70`; `Config.gs` (`ADMIN_EMAILS`); `dashboard.js:818-830` (`_paginasPorRol`); `Code.gs:101-150` (`_canWriteEndpoint`) | Permisos duplicados en backend y frontend (riesgo de que diverjan). Dos admins pueden sobrescribirse el mapa `ROLES_USUARIOS_UI` (último gana). Los cambios de rol no se registran en `Auditoria`. | `LockService` + revisión (`rev`) en `ROLES_USUARIOS_UI` y conflicto 409. Registrar cada cambio/revocación en `Auditoria`. Que `user-profile`/`inicio` devuelvan las páginas/capacidades efectivas y que el frontend deje de tener su propia copia (o al menos un test de paridad rol→página). |
| **C05** | Alta | `index.html:765-796`; `src/js/dashboard.js` (1,6 MB); `src/js/web.js` (420 KB); `src/css/styles.css` (21.447 líneas); `sw.js:3-55` | Carga inicial muy pesada para un panel interno: 33 scripts y 2,46 MB de JS; se descargan `web.js`, módulos PDF y todo el CSS aunque el rol no los use. El SW precachea 51 recursos (~4,24 MB) y re-descarga todo al cambiar la versión. | Extraer `dashboard.js` por dominios con el patrón de mixin ya usado (`dashboard-usuarios.js`, `dashboard-apadrinamientos.js`). Cargar bajo demanda `web.js`, `pdf-export.js`, `contrato-pdf.js` y `pdf-lib.min.js` solo al abrir su pantalla/rol. Cachear en runtime los módulos pesados y mantener en precache solo el arranque. Medir antes/después. |
| **C06** | Alta | `Mantenimiento.gs:1133-1160` (manifiesto), `Mantenimiento.gs:565-680` (`backupValidarRestauracion_`), `RUNBOOK_RECUPERACION_BACKUP.md` | El backup no incluye `ScriptProperties` (`ROLES_USUARIOS_UI`, versiones `dv_*`, `animales_version`, estado de triggers/jobs) ni el código/`Config.gs`. La simulación comprueba manifiesto, existencia de partes, tamaño mínimo y cobertura, pero no hashes ni contenido. El runbook no restaura propiedades. | Añadir al backup un `propiedades.json` sin secretos y hashes SHA-256 por parte; validarlos en `backup-probar-restauracion`. Documentar en el runbook cómo restaurar código y `ROLES_USUARIOS_UI`. Hacer una prueba de restauración real en copia/sandbox con periodicidad definida. |
| **C07** | Alta | `dashboard-auditoria.js:153-168` y `:70`; `Code.gs:1146-1162` (`auditoriaListar`) | Al escribir en el buscador de auditoría se re-renderiza toda la lista con `innerHTML`, incluido el propio `<input>`: se pierde el foco y el cursor en cada tecla. En backend, `auditoriaListar` lee la hoja entera, ordena y corta. La hoja `Auditoria` no tiene retención. | Separar filtros y tabla: actualizar solo el `<tbody>` al filtrar y conservar foco/selección. En backend, paginar/filtrar por fecha/acción y aplicar retención/archivado (por ejemplo, mover a histórico anual). |
| **C08** | Media | `Code.gs:79` (`detail: err.message`), `Code.gs:64-68` | Los errores internos devuelven `detail` con el mensaje crudo al cliente; puede filtrar nombres de hojas, rutas o detalles internos. | Registrar el detalle en el servidor con un id de correlación y devolver un mensaje genérico al cliente (mantener los mensajes de validación conocidos). |
| **C09** | Media | `Code.gs:64` (caché de token solo para `sync`); `Acceso.gs:300+` (`verifyFirebaseToken`) | Salvo `sync`, todas las lecturas y escrituras validan el token contra Firebase en cada petición; suma latencia y consumo. El rol se resuelve en cada petición (correcto para revocaciones). | Medir latencia y consumo. Si duele, extender la caché de verificación 30-60 s a lecturas (con invalidación al cambiar rol) y nunca a escrituras sensibles; documentar la ventana de revocación. |
| **C10** | Media | `Code.gs:248-256` y `:3005-3023` (paginación opt-in); frontend no envía `page`/`pageSize`; `_cargarArranque` / `listas` en `dashboard.js:342-390` y `:214-294` | La paginación existe pero no se usa; `encuestas-datos`, `inicio` y `listas` pueden crecer mucho (varias hojas en serie). El riesgo crece con los años. | Medir tamaños y tiempos actuales. Activar paginación en listados grandes, cargar encuestas bajo demanda y añadir endpoints de resumen para el home. |
| **C11** | Media | `api.js:95-99`, `:230-291`; `index.html:14-30` (CSP con `style-src 'unsafe-inline'`) | El token Firebase viaja en la URL (`?token=`), con la mitigación de `no-referrer`; es una limitación conocida de CORS en Apps Script. La CSP permite estilos en línea; se cargan scripts de `gstatic`. | Mantener la mitigación actual y documentar el riesgo. Si Apps Script/CORS lo permite, migrar a cabecera `Authorization` (`CONFIG.useAuthorizationHeader` ya está preparado). Reducir estilos en línea y valorar SRI/versión fijada del SDK. |
| **C12** | Media | `dashboard.js:1363-1380` (`saveLocal` guarda listas completas: contratos, blacklist, socios, acogidas…); `dashboard.js:10055` (`gn_pending_ops`) | Datos personales en `localStorage` en claro, sin caducidad, hasta cerrar sesión. En un dispositivo compartido quedan expuestos si no se cierra sesión. | Evitar cachear listas sensibles que no hagan falta para el modo offline; añadir TTL y limpieza por inactividad; no guardar más campos de los necesarios. No se propone «cifrar» en localStorage sin gestión de claves (no aporta seguridad real). |
| **C13** | Media | 198 `catch {}` / `catch (e) {}` en `src/js/*.js` (p. ej. `dashboard.js:10080`, `app.js:67`, `api.js:266`) | Fallos silenciosos de red, almacenamiento o inicialización; es difícil detectar problemas en producción. | No tocar los 198: priorizar escrituras, cola offline, carga inicial y `localStorage`. Añadir un contador/registro mínimo de errores de cliente (sin datos personales) y avisos visibles cuando se pierda un guardado. |
| **C14** | Media | `scripts/auditoria-local-ui.mjs` (desbordes, textos < 11 px, controles < 24 px, consola y roles); `scripts/verificar-ui.mjs`; `tests/diseno.test.js` | La auditoría automática no comprueba accesibilidad semántica (axe-core: nombres accesibles, etiquetas, contraste real, jerarquía), navegación completa por teclado ni estados de foco de modales. | Añadir axe-core al arnés local (sin nuevos datos reales) y pruebas de teclado: abrir/cerrar modal, Tab atrapado, Escape, filtros (incluido C07), foco al cerrar. Revisar contraste en tema claro y oscuro. |
| **C15** | Media | `package.json` (`lint` es un `echo`); `tests/*.test.js` (12 de 60 con Playwright); `firma-online.test.js` | No hay linter ni comprobación estática (`node --check`, variables sin usar, etc.). La suite completa incluye navegador y puede tardar 80-250 s; `firma-online.test.js` agotó 120 s una vez y luego pasó en 3 s. El deploy ejecuta toda la suite y puede bloquearse por un fallo intermitente. | Añadir un linter mínimo (ESLint o `node --check` + reglas básicas) y separar tests unitarios de los de navegador. Investigar el timeout de `firma-online.test.js` (esperas de red/carga) y hacer la suite de CI estable; cachear Chromium en Actions. |
| **C16** | Media | `docs/ESTADO_GENERAL.md:4` (v987, backend 331); `docs/PLAN_SIN_REALTIME.md:68` (dice que el activo es v357 y que falta publicar); `docs/PRUEBA_MANUAL_USUARIOS_ROLES.md:48-52` | Documentación desincronizada con la producción actual (v361 / v1007 / commit `f4e0782`): puede llevar a decisiones equivocadas o pruebas contra versiones viejas. | Actualizar los tres documentos y añadir una comprobación sencilla de coherencia (versión de `CACHE_NAME` citada, estado del backend, fecha). Hacer de `ESTADO_GENERAL.md` la única fuente de estado. |
| **C17** | Baja | `dashboard-auditoria.js` (tabla móvil y filtros); `dashboard-usuarios.js` | Nuevas pantallas tienen buena base, pero conviene completar pruebas de UI (filtros, error, reintentar, foco) y revisar en móvil con la auditoría local. | Añadir casos al arnés local/fase5 y revisar en móvil. Mantener estáticos los KPIs del hub de Encuestas (no tienen lista única de destino) y «Altas este mes» de Adopciones. |
| **C18** | Baja | `pwa.js` / `app.js` (dos gestiones del SW); `dashboard.js` (HTML en plantillas + estilos en línea) | Duplicación de lógica de service worker y muchos estilos en línea; dificulta mantener CSP y estilos. | Unificar en `Pwa`; migrar estilos en línea a clases al tocar cada pantalla; no hacer un barrido masivo. |

## 4. Plan por fases (Parte I)

Cada fase se puede entregar por separado. Orden recomendado: primero lo que protege datos, después rendimiento y calidad.

### Fase 0 — Correcciones urgentes (1-2 días)

- [x] **C01:** lista blanca de lectura para `consulta` en `SyncComun.gs`; tests por rol y endpoint (incluir que `blacklist`, `contratos`, `socios`, `donaciones`, `gastos`, `documentos` deniegan a `consulta`). Hecho y probado (matriz rol→endpoint).
- [x] **C07 (parte cliente):** el filtro de auditoría actualiza solo la tabla; prueba de que el foco se mantiene al escribir.
- [x] **C08:** sanear `detail` en errores 500 y respuestas de auth; conservar los mensajes de validación. Hecho (detalle solo en servidor).
- [x] Verificación: tests dirigidos + `auditoria-local-ui.mjs`; backend subido (v366) y despliegue activo actualizado; comprobado con token real de prueba admin y de `consulta`.
- [ ] **Rollback:** volver el despliegue activo a la versión anterior si falla; el frontend no cambia salvo el filtro de auditoría (subir `CACHE_NAME`).

### Fase 1 — Protección de datos y permisos (1 semana)

- [x] **C02:** marcar formularios sucios, bloquear recarga automática con trabajo pendiente y unificar el registro del SW.
- [x] **C03:** estados de error en la cola offline, reintento manual/descarte y caducidad; limitar datos personales guardados.
- [x] **C04:** lock + versión en `ROLES_USUARIOS_UI`, auditoría de cambios de rol y capacidades de página desde backend (o test de paridad como paso intermedio).
- [x] **C06:** propiedades y hashes en backup; validación en dry-run; actualizar runbook y hacer una prueba de restauración en copia. Hecho el dry-run de producción (`ok: true`, 4 partes, 389 entradas); la prueba real en sandbox queda pospuesta y el botón/endpoint/lógica de probar restauración se dejan comentados (restaurar desde Drive cambia IDs referenciados por `Config.gs`).
- [x] **C12:** revisar qué listas se guardan en `localStorage`, añadir caducidad/limpieza y no guardar listas sensibles innecesarias.
- [x] Verificación: tests de SW/recarga (formulario sucio y pestaña oculta), cola offline, roles concurrentes (dos guardados → 409), backup con manifiesto y hash, revisión de privacidad. La prueba de restauración real en sandbox queda pospuesta y la restauración está comentada (decisión del 2026-12-20).

### Fase 2 — Rendimiento y mantenibilidad (2-4 semanas)

- [x] **C05:** dividir `dashboard.js` por dominios (empezar por pantallas grandes y autocontenidas); cargar `web.js`, `pdf-export.js`, `contrato-pdf.js` y `pdf-lib.min.js` solo al usarlos; ajustar precache del SW. Medir peso inicial y tiempo de arranque antes/después.
- [x] **C10:** medir respuestas (`inicio`, `listas`, `encuestas-datos`, `auditoria`); activar paginación en listados grandes y carga diferida de encuestas; endpoint de resumen si hace falta.
- [x] **C07 (servidor):** paginación/filtros en `auditoriaListar` y retención de `Auditoria`. Hecho: filtros `accion`/`desde`/`hasta`/`q`, `auditoriaAplicarRetencion()` y trigger semanal instalado el 2026-12-20 (lunes 03:00).
- [x] **C09:** medir; si procede, ampliar caché de verificación de token solo en lecturas.
- [ ] **C15 (parte mant.):** acordar límites de tamaño y estilo de módulos nuevos.
- [x] Verificación: presupuesto de rendimiento (web.js y módulos PDF bajo demanda, ~506 KB fuera del arranque), auditoría local y pruebas de regresión por módulo extraído.

### Fase 3 — Calidad, accesibilidad, CI y documentación (paralelo a Fase 2)

- [x] **C14:** axe-core en el arnés local y pruebas de teclado/foco; corregir los avisos que salgan.
- [x] **C15:** linter y `node --check` en CI; separar unitarios/navegador; investigar y estabilizar el timeout de `firma-online.test.js`; cachear Chromium en el workflow.
- [x] **C16:** actualizar `ESTADO_GENERAL.md`, nota de `PLAN_SIN_REALTIME.md` y `PRUEBA_MANUAL_USUARIOS_ROLES.md`; comprobación de coherencia de versiones.
- [ ] **Operación:** definir cómo se guardan y rotan las credenciales de prueba (fuera del repo; p. ej. gestor de contraseñas o secretos de Actions) y completar la prueba manual de producción con una cuenta admin de prueba.
- [x] Verificación: `npm run lint`, `tests-de-cambios --estricto` (288/288), `auditar:local` y axe. Quedan fallos preexistentes de `npm test` ajenos a la Parte I (tests de backend local/contratos/recordatorios/web).

### Criterios de salida de la Parte I

- Ningún rol sin permiso puede leer datos sensibles por API (matriz de permisos probada automáticamente).
- Ninguna recarga automática ni cierre de pestaña puede perder un formulario sucio o una operación pendiente (probado).
- Una copia de seguridad permite reconstruir hojas, archivos, propiedades y roles; el dry-run lo verifica con hashes.
- El JS inicial baja de forma medible; el arranque no descarga módulos de pantallas que el rol no usa.
- `npm test`, linter, axe y auditoría local en verde en CI; versión y estado documentados coinciden con producción.

---

# Parte II — Sincronización en tiempo real (solo después de la Parte I)

> **Estado (2026-12-21):** Fases 1–4 desplegadas y verificadas en producción (backend v369, frontend v1024 → v1028/v1029; caché actual `gn-encuestas-v1038`). Fases 3 y 4: poll 60/120 s con RTDB conectada, presencia por pestaña, monitorización con alerta por correo y apagado de emergencia; reglas `presence` en `docs/RTDB_REGLAS.json` y `realtime.habilitado: true` en producción. Pendientes operativos: subir `Salud.gs` e instalar el trigger diario `alertasRealtimeDiaria`, medir ejecuciones/día tras 7 días en producción y revisar la cola `RTDB_OUTBOX` tras esa semana. Fase 0 parcial: falta confirmar en producción el pico de conexiones simultáneas. Ver `docs/cambios/2026-12-20-realtime-fase1.md`, `docs/cambios/2026-12-20-realtime-fase2.md`, `docs/cambios/2026-12-20-realtime-fase3-4.md` y `docs/RTDB_OPERACION.md`.

## 5. Hallazgos de la revisión (2026-12-20)

Lo que ya existe y lo que pesa hoy:

- **Poll actual (`src/js/dashboard.js:13858-14015`):** `sync` se llama cada **5 s** durante 30 s después de un cambio propio o ajeno, **10 s** con actividad reciente (< 2 min), **30 s** (< 10 min) y **60 s** en reposo; con modal abierto o ventana sin foco, 60 s. Al volver el foco, la pestaña o la conexión se comprueba al instante. Los cambios se reciben casi en tiempo real, pero cada llamada es una **ejecución de Apps Script**.
- **Coste del poll:** el `sync` es barato (lee una propiedad de ScriptProperties y, si cambia la versión global, el mapa de versiones por dominio), y reutiliza la verificación del token 60 s (`Code.gs:64`). Aun así, con varios usuarios activos durante horas puede acercarse a los límites diarios de ejecuciones de Apps Script. **No hay medición actual de ejecuciones/día**: hay que medirla antes de decidir.
- **Invalidación por dominio:** `sync_versions` por dominio (22 dominios en `SyncComun.gs`) y `_cambiosPendientes`/`_refrescarListaVisible` ya permiten refrescar solo la lista visible; los eventos de RTDB pueden reutilizar ese mismo camino.
- **Escrituras propias:** `_marcarGuardadoPropio` ya silencia la versión que este usuario acaba de guardar; sirve para ignorar eventos propios.
- **Alternativa a considerar primero (B0):** si la medición muestra que las ejecuciones de Apps Script están lejos del límite y los usuarios no piden más inmediatez, **no hace falta RTDB**: basta subir el poll con actividad a 20-30 s y en reposo a 60-120 s, y mantener la comprobación al volver el foco. RTDB solo se justifica si el poll duele en cuota o de latencia.
- **Dependencia de permisos (Parte I, C04):** hoy los roles viven en Sheets/`ScriptProperties` (`ROLES_USUARIOS_UI`), no en custom claims de Firebase. Las reglas de RTDB no pueden leer Sheets: o se emiten **custom claims** al cambiar el rol y se renuevan los tokens, o se hace fan-out por rol desde el backend. Si un rol se revoca, su token/claim puede tardar hasta 1 h en caducar; hay que decidir si es aceptable y cómo forzar la salida (p. ej. whitelist en reglas + refresh).
- **Privacidad:** los eventos no deben llevar datos personales (nombres, DNIs, importes, notas); solo `dominio`, `id`, `accion`, `version`, `timestamp`, `actor_uid` y, como mucho, `entidad`. El cliente refresca la lista por la API autorizada (Sheets) cuando recibe el evento.
- **Apps Script no permite SSE ni WebSockets.** Las opciones reales son: RTDB (o Firestore) con bus de eventos, o seguir con poll.

## Fase 0 — Decisión y preparación (coste bajo)

- [x] Confirmar que el Plan A está completo (2026-12-20: v361 activo, frontend v1007 publicado).
- [x] **Medido** (2026-12-20, panel de Apps Script + 12 muestras en producción): **63.227 ejecuciones en 7 días ≈ 9.030/día** (0,19 % de error); `sync` con mediana **≈ 1,75 s** (12 muestras, rango 1,45-2,31 s) en v1024; un panel abierto en reposo hace 2 `doGet`/min; cuota de propiedades estimada ~54 %, cerca del umbral del plan. Umbral definido: superar el 50-60 % de la cuota diaria o notar el `sync` en los tiempos de guardado. Resultado: se justifica RTDB con fan-out por uid (Fases 1 y 2), no B0.
- [ ] Confirmar usuarios simultáneos (< 100 en Spark) y quién puede leer cada dominio. Lectura por dominio resuelta con fan-out por uid (`_realtimeUidsPorDominio_`) y monitorización de presencia en Fase 4; falta la medición real de conexiones simultáneas tras desplegar.
- [x] Esquema de eventos implementado: `/events/{uid}` con `{id, v, ts, accion, actor_uid}` (fan-out por usuario), sin datos personales; la primera lectura solo siembra la versión.
- [x] Reglas de seguridad publicadas: solo el usuario autenticado lee `events/{su uid}`; solo el backend escribe (secreto en Propiedades del script).
- [x] Plan de facturación: Spark en Bélgica (`europe-west1`); paso a Blaze documentado en la Fase 4.
- [x] No se eligió B0: se implementó RTDB (Fases 1 y 2).

## Fase 1 — Bus de eventos en el backend (coste medio)

- [x] URL y secreto de RTDB en Propiedades del script (`RTDB_URL`, `RTDB_SECRET`); `apps-script/Config.gs` los consume sin versionarlos.
- [x] Tras cada escritura exitosa en `handlePost` (dominios de `DATA_DOMINIOS_POR_ENDPOINT`), se publica un evento con `dominio`, `id`, `version`, `accion`, `actor_uid` y `timestamp` (reutiliza `sync_versions`).
- [x] Idempotencia y orden: id único por escritura; la versión del dominio permite descartar eventos viejos; no se publican eventos de operaciones fallidas.
- [x] Outbox/reintentos: si RTDB falla, la cola se guarda y reintenta con el trigger `reintentarEventosRealtime` cada 5 min; el fallo de RTDB no falla el guardado en Sheets.
- [x] Minimización de datos: los eventos no llevan PII; solo `dominio`, `id`, `accion`, `version`, `timestamp`, `actor_uid`.
- [x] Pruebas locales: `tests/realtime-fase1.test.js` (16/16) con cliente falso, cola de reintentos, evento tras POST correcto y no tras error, sin secretos.

## Fase 2 — Suscripción en el frontend (coste medio)

- [x] Cargar el SDK de Firebase Database **solo tras login** y con carga diferida (no en `index.html` ni en el precache del SW si no se usa; ver Parte I, C05).
- [x] Suscribirse a `/events` (o al nodo permitido por el rol) al iniciar sesión; cancelar la suscripción al cerrar sesión y al cambiar de usuario (`Auth._syncUserStorage`/logout).
- [x] Al recibir un evento, ignorar eventos del propio usuario (`_marcarGuardadoPropio`/`actor_uid`) y reutilizar la invalidación del Plan A (`_refrescarListaVisible`/`_cambiosPendientes`) para refrescar solo el dominio afectado si la pantalla visible lo muestra. Los eventos de otros dominios solo marcan la caché como sucia; no recargan todo.
- [x] No pisar formularios abiertos: si hay un modal o formulario sucio, encolar el refresco hasta que se cierre (misma regla que `_refrescarListaVisible`).
- [x] **Offline y reconexión:** si RTDB se desconecta, mostrar un estado discreto «sin conexión / actualizando por sondeo» y mantener el poll como red de seguridad. Al reconectar, pedir un snapshot o fiarse del `sync` periódico; evitar tormenta de refrescos con debounce por dominio.
- [x] **Multi-pestaña:** una sola suscripción por pestaña; reutilizar el evento `storage` ya existente para invalidar las demás. Al ocultar la pestaña no hace falta cerrar la conexión, pero sí pausar repintados.
- [x] **Feature flag:** `CONFIG.realtime` (o ajuste local/remoto) para activar/desactivar RTDB sin desplegar; si falla el SDK o la conexión, seguir funcionando exactamente como hoy (poll).
- [x] Pruebas: con el emulador de Firebase o un doble del SDK, probar evento propio ignorado, evento ajeno refresca solo su dominio, modal abierto no pisa datos, logout cancela la suscripción, caída de RTDB no rompe la app.

## Fase 3 — Reducción del poll (coste bajo-medio)

- [x] Con RTDB activa y conectada, el poll de `sync` baja a **60 s** con actividad reciente y **120 s** en reposo, con modal abierto o ventana sin foco (sin RTDB o desconectada se conserva 5/10/30/60 s y la comprobación inmediata al volver el foco, la pestaña o la conexión). Pendiente operativo: medir la reducción real de ejecuciones/día tras 7 días en producción (procedimiento en `docs/RTDB_OPERACION.md`).
- [x] Eliminado el refresco rápido de 5 s cuando RTDB está conectada (`_marcarSyncRapido` es no-op y `_reprogramarSyncRealtime` reajusta el temporizador pendiente); se mantiene el botón «Actualizar» (`refreshData`) para forzar red.
- [ ] No aplica: se implantó RTDB (B0 descartado).

## Fase 4 — Monitorización y salida (coste bajo)

- [x] `Salud.gs` incorpora `auditarRealtime()` (solo lectura: conexiones por `presence`, cuentas potenciales, almacenamiento de `/events` y cola `RTDB_OUTBOX`), `alertasRealtimeDiaria()` (correo a administración solo con alertas) y el trigger diario en `instalarTriggersSalud()`/`estadoTriggersSalud()`; umbrales por defecto al 80 % de Spark (`ALERTA_RTDB_CONEXIONES`, `ALERTA_RTDB_BYTES`, `ALERTA_RTDB_COLA`). Pendiente operativo: desplegar `Salud.gs`, publicar las reglas `presence` e instalar el trigger.
- [x] Paso a Blaze y apagado de emergencia documentados en `docs/RTDB_OPERACION.md`: flag `REALTIME_ENABLED=false`/`CONFIG.realtime.habilitado` con `config.js` servido red primero en `src/sw.js`, retirada de `RTDB_URL`/`RTDB_SECRET` y cola, y vuelta a activar.
- [ ] Revisar eventos pendientes/reintentos y tamaño de la cola `RTDB_OUTBOX` tras una semana en producción (pendiente operativo; procedimiento en `docs/RTDB_OPERACION.md`).

## Criterio de salida de la Parte II

- Los clientes reciben cambios en tiempo real sin depender del poll (o, si se elige B0, el poll reducido cumple cuota y latencia con medición).
- Las cuotas de RTDB y de Apps Script no se superan.
- El poll de `sync` es solo red de seguridad y su frecuencia está justificada con datos.
- Ningún evento contiene datos personales; los permisos por rol están probados (custom claims o fan-out).
- Apagar RTDB (flag) deja la app funcionando como hoy.

## Tareas que el Plan A ya resuelve (no repetir)

| Tarea de la Parte II | Ya resuelta por el Plan A |
|---|---|
| Versiones por registro | Fase 1 del Plan A |
| Conflicto `409` al guardar | Fase 1 del Plan A |
| Invalidación por versión en caché | Fase 3 del Plan A |
| Paginación en backend | Fase 2 del Plan A |
| Ignorar el guardado propio | `_marcarGuardadoPropio` |
| Refresco de solo la pantalla visible | `_refrescarListaVisible` / `sync_versions` |

## Riesgos específicos de la Parte II

- **Cupo de conexiones (Spark, 100):** si se superan, el servicio se corta; medir antes y tener plan de paso a Blaze.
- **Doble sistema de datos (Sheets + eventos):** hay que mantener la consistencia; por eso el evento solo avisa y el cliente relee de Sheets.
- **Fallo al publicar el evento:** Sheets guarda pero RTDB falla; requiere cola de reintentos y aceptar un `aviso` al usuario.
- **Seguridad por rol:** las reglas de RTDB no ven `ROLES_USUARIOS_UI`; sin custom claims o fan-out por rol, cualquier autenticado podría leer eventos de dominios sensibles.
- **Revocación de rol:** un claim/token viejo puede seguir leyendo hasta 1 h; definir política (expulsión al cambiar rol, escucha de `revocado` o TTL corto de claims).
- **Privacidad:** no meter PII en eventos; el `actor_uid` y la entidad pueden ser sensibles en algunos dominios.
- **Dependencias del frontend:** añadir SDK de Firebase Database aumenta el peso inicial si se carga siempre; cargarlo bajo demanda y fuera del precache.
- **Coste de mantenimiento:** un sistema más que operar (reglas, emulador, cuotas, cola). Solo se justifica con medición.

---

## 6. Revisión con ojos frescos (segunda pasada del plan)

Al releer el borrador con ojos nuevos se hicieron estos cambios:

1. **Se subió C01 a Fase 0.** Al principio estaba como «revisar DataFilter»; al seguir la cadena `_canReadEndpoint` → `filterDataByRole` se comprobó que `consulta` lee datos sensibles reales. No es una mejora, es un fallo de permisos y va primero.
2. **Se movieron a la Parte II todos los puntos de `sync`, poll, cuotas y eventos.** Así la Parte I no duplica trabajo ni mezcla decisiones de arquitectura.
3. **Se añadieron tres defectos que faltaban en el primer borrador:** C07 (pérdida de foco al filtrar auditoría), C06 (propiedades y hashes en backup) y C04 (cambios de rol sin auditoría ni bloqueo). También se documentó el `detail` de error (C08).
4. **Se separaron los arreglos rápidos de las refactorizaciones.** El primer borrador proponía dividir `dashboard.js` antes de resolver pérdidas de datos; se corrigió el orden: Fase 0/1 primero, Fases 2 y 3 después.
5. **Se retiraron ideas poco justificadas:** «cifrar localStorage» (sin gestión de claves no aporta seguridad real; se cambia por TTL, limpieza y reducir datos), «migrar de framework» (no aporta valor inmediato con este tamaño y riesgo) y «rediseñar KPIs de Encuestas» (no hay pantalla de destino).
6. **Se añadieron criterios de verificación y rollback por fase**, y la dependencia de **C04 con la Parte II**: para reglas de RTDB por rol hacen falta claims/capacidades de usuario; conviene resolver antes la fuente única de permisos.
7. **Se incorporó la deuda ya conocida** (pendientes manuales de `ESTADO_GENERAL.md`) como referencia, sin repetirla en el plan: B5 push Android, firma real, cámara QR, E2E de publicación real, metadatos de recorte, correo de contrato de acogida, impresora, MFA/App Check y la web externa `main`.
8. **Se unificaron los dos planes en uno solo.** La ejecución va primero por la Parte I (no tiempo real) y después por la Parte II (tiempo real).

## 7. Deuda conocida fuera de este plan

- Pendientes manuales y de producto: ver [`ESTADO_GENERAL.md`](ESTADO_GENERAL.md) §1 y §4 (B5 push, firma online real, QR con cámara, E2E de publicación, media web, contrato de acogida por correo, impresora, MFA/App Check, web externa).
- El backend local y sus pruebas no se versionan; las comprobaciones con datos reales se hacen con `ZZ TEST` y se limpian.

## 8. Primeras mejoras sin el historial sanitario del animal (v1076, local)

De la lista «Las 5 que haría primero» quedan implementadas cuatro (sin el historial sanitario):

- **Subidas reanudables:** sesión por huella en IndexedDB, reanudación al reelegir el archivo, pausa sin cancelar, velocidad/ETA y panel flotante global de subidas (`src/js/subidas.js`, `dashboard.js`, `web.js`).
- **Paginación cliente:** animales (24), socios, voluntarios y donaciones (25) sin tocar el backend (`src/js/dashboard.js`, `dashboard-finanzas.js`). La «Paginación en backend» de la tabla de la Parte II sigue pendiente como tal.
- **Pantalla «Hoy»:** bandeja de tareas urgentes con acción directa para todos los roles (`#hoy`).
- **Portal de familia:** página pública `portal.html` con token por caso y backend local `PortalFamilia.gs` (enlace, contacto, fotos de seguimiento y firma). Backend desplegado en producción (v394) y probado; falta publicar el frontend (v1076) para que la página y el botón estén accesibles. Detalle: [`docs/cambios/2026-12-25-primeras-mejoras-sin-historial.md`](cambios/2026-12-25-primeras-mejoras-sin-historial.md).
- **Mejora v1082 (2026-12-26):** el contador de «Sugerencias para hoy» pasa a ámbar (no rojo) y la Lista negra se hace más intuitiva: tarjetas con iniciales, contacto, motivo, notas y fecha; acciones Editar/Eliminar visibles; una sola píldora de total; búsqueda por nombre, email, teléfono, motivo y notas con contador y «Limpiar búsqueda»; alta y edición en modal con validación y aviso de duplicados. `CACHE_NAME` **gn-encuestas-v1082**, publicada en `main` (commit `43cd1b5`). Detalle: [`docs/cambios/2026-12-26-lista-negra-intuitiva-hoy-ambar-v1082.md`](cambios/2026-12-26-lista-negra-intuitiva-hoy-ambar-v1082.md).
- **Mejora v1084 (2026-12-26, en desarrollo local, sin publicar):** restauración de backup en sitio por pasos desde Copias de seguridad: preflight con plan de hojas, confirmación, copia previa de cada libro, verificación SHA-256 de partes, conversión xlsx y escritura de pestañas configuradas, reanudación tras recargar, auditoría `backup_restaurar` y aviso de versiones/caché/tiempo real. No restaura archivos de Drive ni propiedades del proyecto. `CACHE_NAME` local **gn-encuestas-v1084**; pendiente de desplegar y probar. Detalle: [`docs/cambios/2026-12-26-restaurar-backup-v1084.md`](cambios/2026-12-26-restaurar-backup-v1084.md).
- **Mejora v1093 (2026-12-27, en local, sin publicar):** revisión UI/UX de Copias de seguridad y de la restauración en escritorio, tablet y móvil: pie sticky del modal visible en móvil, chevrones en los desplegables, color de estado solo en el título del resultado, tarjetas con archivo a la izquierda y acciones en rejilla, plurales correctos y textos más cortos. `CACHE_NAME` local **gn-encuestas-v1093**. Detalle: [`docs/cambios/2026-12-27-restaurar-backup-ui-v1093.md`](cambios/2026-12-27-restaurar-backup-ui-v1093.md).
- **Mejora v1083 (2026-12-26):** la Lista negra vuelve a mostrar y buscar el origen (`Manual` / `Solicitud`); las altas desde una solicitud (individual o en lote) guardan `origen: 'solicitud'`. `CACHE_NAME` **gn-encuestas-v1083**, publicada en `main` (commit `476ae3b`). Detalle: [`docs/cambios/2026-12-26-blacklist-origen-solicitudes-v1083.md`](cambios/2026-12-26-blacklist-origen-solicitudes-v1083.md).
- **Fix v1081 (2026-12-26):** la búsqueda de la barra superior ya no se solapa con «Actualizado ahora» en tableta/móvil, el aviso «Actualizando…» baja sobre la navegación inferior en móvil y Publicaciones elimina su CLS de 0,446 reservando el bloque «Salud del contenido» durante la carga; incluye el modal de «Hoy» v1080. Detalle: [`docs/cambios/2026-12-26-fix-barra-superior-web-v1081.md`](cambios/2026-12-26-fix-barra-superior-web-v1081.md).
- **Cambio v1080 (2026-12-25):** «Hoy» deja de ser pantalla y pasa a modal de sugerencias (`#hoy-modal`), con apertura automática una vez al día al entrar si hay tareas y botón con contador en la barra superior. Detalle: [`docs/cambios/2026-12-25-hoy-modal-sugerencias-v1080.md`](cambios/2026-12-25-hoy-modal-sugerencias-v1080.md).
- **Fix v1079 (2026-12-25):** «Hoy» marca el recordatorio como hecho al instante y protege el cambio local frente a un refresco en segundo plano que traiga la fila antigua. Detalle: [`docs/cambios/2026-12-25-hoy-toggle-inmediato-v1079.md`](cambios/2026-12-25-hoy-toggle-inmediato-v1079.md).
- **Fix v1078 (2026-12-25):** la velocidad del panel no se calculaba porque la rama del `308` reiniciaba `ultimaMuestra` antes de `progreso()`, y `formatoEta(null)` mostraba «1 s»; corregido en `src/js/subidas.js` con pruebas de velocidad/ETA. Detalle: [`docs/cambios/2026-12-25-fix-velocidad-eta-subidas-v1078.md`](cambios/2026-12-25-fix-velocidad-eta-subidas-v1078.md).
- **Fix v1077 (2026-12-25):** el panel global de subidas volvía a quedarse congelado en el primer estado porque `montarPanel()` devolvía `null` tras el primer pintado; ahora devuelve el panel existente y repinta progreso, velocidad, ETA, pausa y «Completado». Detalle: [`docs/cambios/2026-12-25-fix-panel-subidas-v1077.md`](cambios/2026-12-25-fix-panel-subidas-v1077.md).
