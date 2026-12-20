# Roles configurables (pantallas y acciones CRUD) — 2026-12-20

## Qué cambia

- **Backend (`apps-script/Acceso.gs`)**: nueva definición de roles en ScriptProperties (`ROLES_PERMISOS_UI` con `rev` y `roles`) con una matriz módulo × acciones (`ver`, `crear`, `editar`, `eliminar`) para 20 módulos del panel.
  - Endpoints nuevos, solo administración: `GET roles-permisos`, `POST rol-permisos-guardar`, `POST rol-permisos-eliminar`.
  - Los cinco roles base tienen matriz por defecto (editable salvo `admin`, que es inmutable y siempre completo). Se pueden crear roles nuevos con un rol base como modelo de inicio y eliminarlos solo si ningún usuario los tiene asignados.
  - Mientras un rol base no se edite, se sigue aplicando la matriz clásica de `_canReadEndpoint`/`_canWriteEndpoint` (sin cambios de comportamiento). En cuanto se guarda una matriz, `_canReadEndpoint` y `_canWriteEndpoint` autorizan por esa matriz; `/perfil` e `/inicio` devuelven `permisos`, `base` y `roleLabel`.
  - Siguen siendo exclusivos de administración: gestión de usuarios/roles y endpoints sensibles (`send-contrato-email`, `contrato-pdf-preview`, `reset-datos`, `blacklist`, `update-blacklist`, `delete-blacklist`, `delete-socio`, `delete-voluntario`, `restaurar`, `backup-generar`, `backup-paso`, `backup-eliminar`) y las lecturas solo-admin (`papelera`, `auditoria`, `backups`, `backup-descargar`, `push-estado`, `email-status`, `web-migracion-historias`).
  - Una matriz guardada no abre los módulos de sistema (`usuarios`, `backups`, `papelera`, `auditoria`): se limpian al normalizar y se vuelven a bloquear al autorizar. Tampoco abre capacidades ajenas por acción: `update-*` exige `editar`, las altas exigen `crear`, los borrados exigen `eliminar` y los upserts de web/voluntariado admiten `crear` o `editar` (con `accion: 'eliminar'` exigen `eliminar`). Los endpoints push (`push-subscribe`/`push-unsubscribe`) solo se permiten a roles con alguna acción de escritura real.
  - `usuarioRolGuardar` y la resolución de rol aceptan los roles personalizados guardados.
- **Frontend (`src/js/dashboard.js`, `dashboard-usuarios.js`, `api.js`)**: si el perfil trae `permisos`, el menú, las pantallas y los botones (incluidos borrados) se deciden con la matriz; si no, se mantiene la lógica clásica por rol. La pantalla **Usuarios y roles** añade la tabla de roles con botones **Nuevo rol / Editar / Eliminar** y el formulario de matriz con casillas Ver/Crear/Editar/Eliminar por módulo.
- **Superadmin**: nuevo rol protegido `superadmin` con acceso total, inmutable y distinto de `admin`; asignado a `nebakadopciones@gmail.com`, `granado92@gmail.com` y `aetxabeguren@gmail.com`. Backend (`Acceso.gs`, `SyncComun.gs`, `Code.gs`, `Push.gs`, `Config.gs`) y frontend (`dashboard.js`, `dashboard-usuarios.js`, `dashboard-blacklist.js`, `dashboard-push.js`, `push.js`) lo tratan como administración.
- **UI/UX**: dos ajustes visuales tras la revisión — estilos para `.webc-panel`, `.recordatorios-page`, `.rec-page` y `.animal-bajas-bloque`; el arranque vuelve a pedir siempre `estados` y `notas` en `inicio` (el backend autoriza extra a extra) y usa el rol cacheado mientras no llega el perfil. `CACHE_NAME` sube a `gn-encuestas-v1023`.
- **Tests**: `tests/roles-permisos.test.js` (backend) y `tests/roles-permisos-front.test.js` (frontend); actualizados los 7 tests que fijan la versión de caché y los mocks/expectativas obsoletas de la suite (versión de fila, caché GET, endpoints de roles, textos y selectores actuales).

## Verificación

- `npm run lint` OK.
- `npm test` → 2563 tests: 2557 pass, 6 skip, 0 fail.
- `npm run auditar:local` con los 6 roles (superadmin, admin, coordinador, voluntario, tesoreria, consulta): 46 rutas × 3 anchos = 138 vistas, 0 avisos, sin errores de consola, desbordes ni peticiones externas.
- Backend desplegado en Apps Script: versión **368** activa con el mismo deployment ID; `health`, `user-profile`, `roles-permisos`, `usuarios-roles` e `inicio` verificados en producción.
- Frontend desplegado: commit `7a71735` en `main`; runs `50656251731` (Deploy a GitHub Pages) y `50656251739` (Auditoría local UI/UX) en success. GitHub Pages sirve `gn-encuestas-v1023`.
- Verificación en producción: `npm run auditar:ui` contra `https://gn-admin.github.io/admin-dashboard/` → 61 comprobaciones OK, 0 fallos (roles admin/consulta y 16 rutas × escritorio/tablet/móvil con contraste claro/oscuro).
