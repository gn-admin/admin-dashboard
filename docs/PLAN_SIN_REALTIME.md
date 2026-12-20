# Plan A — Mejoras sin Firebase Realtime Database

> Objetivo: mejorar seguridad, concurrencia y rendimiento sin añadir Firebase Realtime Database.  
> Alcance: frontend + backend Apps Script + Sheets/Drive. Sin coste.  
> Orden: de menor a mayor coste/esfuerzo.

## Fase 1 — Coste bajo (sin cambios de datos)

- [x] `REQUIRE_EMAIL_VERIFIED`: de momento `false` en local y en producción (decisión 2026-12-20; local `Config.gs` y `.env` alineados con el `Config.gs` desplegado). Usuarios de prueba en Firebase sin verificar pueden entrar con `REQUIRE_EMAIL_VERIFIED: false`; ponerlo en `true` cuando se quiera exigir el email verificado.
- [x] `ALLOW_ORIGIN_EMPTY: false` en `apps-script/Config.gs` (ya estaba). **Corregido 2026-12-20:** Apps Script no entrega la cabecera `Origin` y el frontend no envía el parámetro `origin`, así que con `false` todas las llamadas daban 403 «Origen no permitido» (perfil nulo → todos como consulta). Se dejó `ALLOW_ORIGIN_EMPTY: true` en local, `.env` y cloud (versión 356).
- [x] Inyectar `pushVapidKey` real: clave pública VAPID copiada del certificado del proyecto en Firebase, escrita en `.env` (`PUSH_VAPID_KEY`, 87 caracteres) y generada en `src/js/config.js` con `npm run build`. Falta añadir `PUSH_VAPID_KEY` como secret/variable en GitHub Actions y redesplegar para el panel publicado.
- [x] Confirmado: `apps-script/` sigue ignorado por git (`.gitignore`).
- [x] Endpoint de salud: `GET ?endpoint=health` responde `{ status: 'success', ok: true }` en `apps-script/Code.gs` (verificado en el despliegue v352).
- [x] Runbook de recuperación desde backup: `docs/RUNBOOK_RECUPERACION_BACKUP.md`.
- [x] Verificar triggers de encuestas: `estadoTriggersEncuestasFormulario()` mostró 0 de 3 instalados (faltaban las tres hojas: Pre-Adopción Perros, Pre-Adopción Gatos y Solicitud de Acogida); `instalarTriggersEncuestasFormulario()` creó los 3 triggers `onFormSubmitEncuestas` (creados: 3, ya: 0).
- [x] Prompt de instalación PWA optimizado (`src/js/pwa.js`).

## Fase 2 — Coste bajo-medio (cambios de código pequeños)

- [x] Validar datos en el backend: `_registroValido_` en `appendToSheet`/`actualizar` rechaza registros inválidos (no objeto, claves reservadas, lotes enormes).
- [x] Evitar `readSheet` completo cuando solo se necesita una fila: `updateSheetRow` lee cabecera, columna id y la fila objetivo.
- [x] Poll de `sync` en reposo ya a 30 s (hasta 10 min) y 60 s (más de 10 min); sin cambios.
- [x] Alertas automáticas de cuota: `alertasCuotaDiaria()` en `apps-script/Salud.gs`.
- [x] Validación de integridad semanal: `auditarIntegridad()` / `auditarIntegridadSemanal()` en `apps-script/Salud.gs`.
- [x] Instalar los triggers de salud en el proyecto de Apps Script: `instalarTriggersSalud()` ejecutado en el editor (activadores `alertasCuotaDiaria` y `auditarIntegridadSemanal` visibles en Activadores).

## Fase 3 — Coste medio (cambios de datos y concurrencia)

- [x] `LockService` en `appendToSheet` y `actualizar` (reentrante, 30 s de espera).
- [x] `actualizar` escribe por lotes con `setValues`.
- [x] Columna `version` en hojas: se añade automáticamente al primer guardado de cada hoja y las filas nuevas nacen con `version = 1`.
- [x] Comprobación de versión al guardar: si no coincide, devuelve `status: 'error'`, `code: 409` y aviso.
- [x] Paginar `animales` y `encuestas-datos` (opt-in con `page`/`pageSize`; sin parámetros devuelve todo).
- [x] Papelera de reciclaje (`eliminado` + restaurar): `deleteSheetRow` marca `eliminado`/`eliminado_en`/`eliminado_por` (añade las columnas si faltan) en las hojas admitidas (`PAPELERA_HOJAS`: animales, familias, socios, candidaturas, grupos, acogidas, apadrinamientos, gastos, recordatorios, donaciones, seguimientos, historial de fases, inventario, voluntarios); `readSheet` oculta las filas eliminadas salvo `incluirEliminados`; endpoints nuevos GET `papelera` y POST `restaurar` (solo admin, auditado); pantalla **Herramientas → Papelera de reciclaje** (`#papelera`, solo admin) con listado y botón Restaurar. Las hojas con borrado/cierre propios (encuestas, blacklist, contratos, documentos, adopciones, acogidas cerradas) mantienen su lógica. Desplegado en la versión 354; prueba real con un socio ZZ TEST en el editor: guardar → borrar lógico (oculto en el listado) → aparece en la papelera → restaurar (visible y fuera de la papelera) → fila de prueba eliminada. Pantalla `#papelera` revisada en navegador con harnees local (sesión admin simulada y API falsa, sin datos reales): listado, confirmación, restaurar, Recargar, error con Reintentar y estado vacío; en móvil la tabla se apila en tarjetas y el botón Restaurar queda visible (corregido envolviendo la tabla en `.card`); el enlace del menú solo se muestra a admin y otros roles son redirigidos a `#dashboard`. Caché `v1003`.
- [x] Historial de cambios por registro: cada `actualizar` guarda en la hoja `Auditoria` quién cambió cada campo, con valor anterior y nuevo (máx. 200 caracteres por valor). Desplegado en la versión 353.
- [x] Archivo automático de casos cerrados (2026-12-20): en `apps-script/Code.gs`, `_casoArchivar_(body)` marca `archivado = '1'` y `archivado_en` (fecha de cierre) cuando `update-adopcion` o `update-acogida` reciben un desenlace de cierre (`finalizada`, `anulado`/`anulada`, `devuelto`, `cancelada`). Las columnas se crean solas al primer guardado (mecanismo habitual de `updateSheetRow`). No cambia los listados: el panel ya separa activas e históricas por `desenlace`.

## Fase 4 — Coste medio (frontend)

- [x] Partición por usuario en `localStorage` (ya existía: `_clearUserData` + `gn_data_uid`).
- [x] Invalidar caché por versión recibida de `sync` (ya existía: `_syncVersions` / `_cambiosPendientes`).
- [x] No sobrescribir datos locales con formulario abierto (ya existía en `_refrescarListaVisible`).
- [x] Búsqueda con índices por campo (ya existía: búsqueda global).
- [x] Exportación CSV/Excel por entidad (ya existía: `src/js/excel-export.js`).
- [x] Visor de auditoría en la UI (solo admin) (2026-12-20): endpoint GET `auditoria` (solo admin en `_canReadEndpoint` y `handleGet`; `auditoriaListar(limit)` lee la hoja `Auditoria` con las más recientes primero, 200 por defecto y 500 como máximo). Pantalla **Herramientas → Visor de auditoría** (`#auditoria`, solo admin, `src/js/dashboard-auditoria.js`) con tabla (fecha, usuario, acción, entidad, detalle), filtro por texto, filtro por acción y Recargar; `API.getAuditoria()` en `src/js/api.js`. Caché `gn-encuestas-v1006`. Backend subido al proyecto (v361, despliegue nuevo); falta cambiar `API_URL` y publicar el frontend.

## Fase 5 — Coste medio-alto

- [x] Gestión de usuarios y roles desde la UI (2026-12-20): `Acceso.gs` guarda los cambios del panel en la propiedad `ROLES_USUARIOS_UI` (se aplica antes que `ROLES_USUARIOS` en `resolverRolUsuario`), valida email y rol e impide quedarse sin ningún administrador activo. Endpoints `usuarios-roles` (GET), `usuario-rol-guardar` y `usuario-rol-eliminar` (POST, solo admin, excluidos de versiones `sync`). Pantalla **Herramientas → Usuarios y roles** (`#usuarios`, solo admin, `src/js/dashboard-usuarios.js`) con listado, alta/edición, revocar y quitar cambios. Caché `gn-encuestas-v1005`. Pendiente para producción: cambiar `API_URL` al despliegue nuevo (v360) y publicar el frontend; el despliegue activo (v357) sigue siendo el del panel.
- [x] Detección de duplicados de fotos (hash al subir) (2026-12-20): `uploadFotoAnimal` calcula SHA-256, busca la misma foto en `foto_hash`/`foto_original_hash` de otros animales no eliminados y rechaza con `code: 'FOTO_DUPLICADA'`; devuelve `hash` y, si hay `animal_id`, lo guarda en la fila. El formulario del animal guarda `foto_hash` y `foto_original_hash`. Backend subido al proyecto (v360, despliegue nuevo); falta cambiar `API_URL`.
- [x] Etiquetado automático de animales con Groq (2026-12-20): `webEtiquetarAnimal` (POST `etiquetar-animal`, permitido a admin/coordinador/voluntariado, sin escritura en hojas) reutiliza la clave/modelo de Groq del backend, pide solo JSON y normaliza 2–24 caracteres, sin duplicados y máximo 8 etiquetas. Formulario del animal: campo `an-etiquetas` y botón «Sugerir etiquetas con IA»; `saveAnimal` guarda `etiquetas`. Backend subido (v360, despliegue nuevo); falta cambiar `API_URL` y probar con la clave real desde el panel.
- [x] Cola de escrituras offline (`gn_pending_ops`) (revisada 2026-12-20): ya estaba implementada en `dashboard.js` (`_queueOps`, `_enqueueOp`, `flushPendingOps`, `_renderPendingBadge`; hooks `online`/`beforeunload`/`visibilitychange`; badge en `index.html`; limpieza al cerrar sesión y por cambio de usuario en `auth.js`). Se añadió guardia de reentrada `_flushingOps` para que dos flush simultáneos no reenvíen la misma operación y se cubrió con tests (tope 200, filtrado por uid, fallidas conservadas, métodos inexistentes descartados).
- [x] Prueba de restauración de backup (dry-run) (2026-12-20): `backupValidarRestauracion_` + `backupProbarRestauracion` (GET `backup-probar-restauracion`, solo admin) validan manifiesto (versión, estado completo, fecha, sin parte a medias), existencia/tamaño/papelera de cada parte en Drive, cobertura de entradas y coherencia de hojas, sin escribir ni abrir hojas. Los ZIP antiguos sin manifiesto solo se comprueban como archivo presente y no vacío. Botón «Probar restauración» en Copias de seguridad con resultado en la fila. Backend subido (v360, despliegue nuevo); falta cambiar `API_URL`.

## Fase 6 — Plan B (coste alto, futuro)

> Ver `docs/PLAN_CON_REALTIME.md`. Solo tras completar las fases anteriores.

## Revisión de las fases 1–4 (2026-12-20)

Revisión con código, greps y tests locales; sin desplegar ni tocar datos reales.

- **Fase 1:** `ALLOW_ORIGIN_EMPTY: true` está en `Config.gs` local y en `.env` (el despliegue cloud v356/v357 lo lleva). `REQUIRE_EMAIL_VERIFIED` está en `false` en local (`Config.gs` y `.env`) y en producción (comprobado en el `Config.gs` del proyecto el 2026-12-20), por decisión del equipo: de momento no se exige email verificado. `PUSH_VAPID_KEY` está en `.env` (87 caracteres) y en `src/js/config.js`; el workflow usa `secrets.PUSH_VAPID_KEY || vars.PUSH_VAPID_KEY`, pero no se puede comprobar desde aquí si el secret existe en GitHub. El endpoint `health`, el runbook y los triggers de encuestas siguen documentados; los triggers no se pueden verificar por API (requiere editor o credenciales admin). `src/js/pwa.js` tiene un cambio local de texto sin commitear (no es de esta tarea).
- **Fase 2:** `_registroValido_` se aplica en `appendToSheet` y en `updateSheetRow` (y `actualizar` delega en `updateSheetRow`); `updateSheetRow` lee cabecera, columna `id` y solo la fila objetivo. El poll real es más fino que lo que decía el plan: 5 s en ventana rápida (30 s tras un cambio), 10 s con actividad reciente (<2 min), 30 s (<10 min) y 60 s en reposo, con modal abierto o sin foco. `alertasCuotaDiaria`/`auditarIntegridad`/`auditarIntegridadSemanal` están en `Salud.gs`; la instalación de triggers es manual y no verificable por API.
- **Fase 3:** `_conBloqueo_` (LockService, espera 30 s) envuelve `appendToSheet` y `updateSheetRow`; la escritura por lotes con `setValues` está en `updateSheetRow`; columna `version` automática y conflicto `409` presentes. Paginación opt-in en `animales` y `encuestas-datos`. Papelera y pantalla `#papelera` hechas (tests de `papelera.test.js` en verde). `updateSheetRow` llama a `registrarAuditoria('cambio', ...)` y el usuario de la petición se fija en `handlePost` (`_usuarioApi_`). Los dos pendientes que quedaban (archivo automático de casos cerrados y visor de auditoría en la UI) se hicieron el 2026-12-20 (ver Fases 3 y 4).
- **Fase 4:** la partición por usuario está en `src/js/auth.js` (`_clearUserData`, `gn_data_uid`, limpieza de `gn_pending_ops` al cerrar sesión o cambiar de uid), no en `dashboard.js` como decía el plan. Invalidación por versiones en `_syncVersions`/`_cambiosPendientes`; `_refrescarListaVisible` no pisa un formulario/modal abierto; búsqueda global con índice (`_globalSearchBuildIndex`) y `src/js/excel-export.js` presentes. El visor de auditoría (solo admin) se hizo el 2026-12-20 (ver Fase 4).

> Nota: los cambios de la Fase 5 (`Acceso.gs`, `Code.gs`, `SyncComun.gs`, `WebPublicaciones.gs`, `Mantenimiento.gs`) están subidos al proyecto de Apps Script, versión **v360**, en el **despliegue nuevo** (`AKfycbyew_…`, URL `/exec`); el **despliegue activo** del panel sigue en **v357**. Para pasar a producción hay que cambiar `API_URL` (`.env` y `src/js/config.js`) al despliegue nuevo (o actualizar el activo a v360) y publicar el frontend. Con v357, los endpoints nuevos (`usuarios-roles`, `usuario-rol-guardar`, `usuario-rol-eliminar`, `etiquetar-animal`, `backup-probar-restauracion`) responderían 404 (`Endpoint no encontrado`) y la pantalla mostraría el aviso con «Reintentar». La versión **v361** añade `auditoria` y el archivado de casos cerrados (tampoco está aún en el despliegue activo v357).

## Criterio de salida del Plan A

- No hay sobrescrituras silenciosas (conflicto detectado y avisado).
- Las cuotas de GAS no se superan con 3-20 usuarios.
- La caché local se invalida por versión.

## Lo que este plan deja listo para el Plan B

- Versiones por registro, conflicto `409`, invalidación por versión y paginación ya existen.  
- El Plan B (RTDB) se reduce a "añadir el bus de eventos".
