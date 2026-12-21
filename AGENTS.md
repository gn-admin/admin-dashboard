# GN-Encuestas / Admin Dashboard — Contexto del proyecto

> Documento operativo para el equipo. Contiene reglas de trabajo y arquitectura de alto nivel. Los detalles de despliegue, IDs de hojas, claves y secretos viven en `.internal-docs/` (no versionado).

## Qué es

PWA admin de Grupo Nebak: encuestas de Google Forms (pre-adopción perros/gatos + solicitud de acogida), gestión de animales, familias acogedoras, adopciones, socios, lista negra y reportes. Backend en Google Apps Script (hojas de cálculo), auth con Firebase (email/contraseña). Incluye un **visor público** (`src/publico.html`, simulación de la web real) y un **gestor de contenido** (`src/js/web.js`) que publica en el canal público del backend.

## Comandos

- `npm run dev` — genera config (`.env` → `src/js/config.js`) y sirve en `http://localhost:8080`.
- `npm run build` — regenera la config manualmente (`node scripts/gen-config.js`).
- `npm test` (`node --test tests/*.test.js`) - unitarios de lógica pura del front, sin dependencias. Se corren en CI y un test en rojo bloquea el despliegue. Las pruebas que cargan el backend se mantienen solo en local (no versionadas).
- `npm run auditar:ui` — comprobaciones en un navegador real con Playwright: roles admin y consulta (secciones visibles, «Nuevo», X del formulario, consola) más la auditoría de 16 rutas en 1440 y 390 px: desbordes, textos por debajo de 11 px y controles por debajo de 24 px (WCAG 2.2, 2.5.8). Necesita el panel servido o `PROD_URL` y `GN_TUT_EMAIL_ADMIN`/`GN_TUT_PASS` en `.env` (`GN_TUT_EMAIL_CONSULTA` opcional). Sale con 1 si algo falla. El workflow `auditoria-ui.yml` la lanza contra el panel publicado.
- `npm run auditar:local` — arnés local con axe-core (Playwright sin red externa): 46 rutas de panel y gestor web en escritorio, tablet y móvil y 6 roles; 138 vistas, 0 avisos es el resultado esperado. Tarda ~4–5 min. El workflow `auditoria-local.yml` lo lanza en cada push.
- `node scripts/tests-de-cambios.mjs [--estricto]` — ejecuta solo los tests de `tests/REGISTRO_TESTS.json` que tocan los archivos cambiados; `--estricto` exige además la nota en `docs/cambios/`. No correr `npm test` completo en cada push.
- `npm run prueba:funcional` — prueba funcional de socios, donaciones, voluntarios, adopciones, acogidas (con familia y animal de prueba), publicaciones web (borradores) y encuestas (lectura). Crea datos marcados como `ZZ TEST <ts>`, los comprueba por API y en el navegador (listados y fichas) y los borra al terminar; `--limpiar` borra restos por ese prefijo. No escribe estados ni notas de encuestas reales. Necesita `API_URL`, `FIREBASE_API_KEY`, `GN_TUT_EMAIL_ADMIN`, `GN_TUT_PASS` y `PROD_URL` (o el panel en `http://127.0.0.1:8080`).
- `npm run smoke:contract` — gate de contrato del canal, **solo lectura**. No publica ni despliega; exige `API_URL`, `API_TOKEN` en `?token=` y `--columns-report`. Ver `.internal-docs/DEPLOY_GS.md` (interno, no versionado).
- `npm run prerender` — genera las páginas estáticas de `src/publicaciones/`, `sitemap.xml` y `robots.txt` desde el canal público. El deploy lo ejecuta tras los tests y **bloquea** si no puede generarlos (`--fixture`, `--dry`, `--soft` para uso manual). Fixtures versionadas en `tests/fixtures/prerender/` (ficha normal, retirada y sin portada) para validar el HTML sin canal real. Los avisos salen como anotaciones del run (`::warning::`/`::error::`).

- `npm run verificar:canal` — comprobación de **solo lectura** del canal público: cada animal del listado debe mandar `animal.origen` (`ayuntamiento` en los 14 del Ayuntamiento, `nebak` en Beltza y Sasha). Sale con 1 si falta o no coincide. El resultado del último repaso está en `test-results/verificacion-canal-origen.log`.
- `npm run diagnostico:apadrinamientos` — diagnóstico de solo lectura de apadrinamientos (activos huérfanos, dos activos por animal, `fecha_fin` con estado activo, cobros duplicados, por encima del aporte, sin apadrinamiento o cuya referencia de columnas y nota no coincide). Vuelca `test-results/diagnostico-apadrinamientos.json`; es el paso 15 del runbook §8.4.
- `npm run migrar:apadrinamientos` — rellena `apadrinamiento_id` y `apadrinamiento_mes` en las donaciones antiguas desde el marcador de `notas`. Sin `--aplicar` es dry-run.

## Reglas importantes

- **Nunca subir datos sensibles**: `.env`, `src/js/config.js` y el backend local están en `.gitignore`. Para GitHub Pages, las variables se inyectan como Repository secrets (encriptados), nunca Variables planas. El repo es PÚBLICO. El backend y sus pruebas viven solo en local y no se versionan.
- **Token de API SOLO en query** (`?token=`), nunca en cabecera `Authorization`, mientras el backend no soporte preflight CORS.
- **Urgencias de animal**: campo booleano `urgente`. Se pinta y ordena con `_esPrioritario(a)` (urgente y estado `disponible`/`en_acogida`).
- **Contratos de adopción y acogida**: la fuente de verdad es la hoja `contratos` (la acogida se guarda como fila con `tipo: 'acogida'`, `acogida_id` y snapshot en `datos_json`). El PDF se genera bajo demanda (`PdfExport`) y no es almacenamiento; el PDF firmado escaneado es opcional, privado en Drive y se enlaza con `pdf_url`/`pdf_file_id`.
- **Casos de adopción y acogida**: no se borran desde la interfaz. Se cierran (`finalizada`, `anulada` o `devuelto`) con motivo y se conservan como historial del animal y de la familia; el animal puede tener varias acogidas a lo largo del tiempo. Al eliminar un animal o una familia se cierran sus casos abiertos, pero no se borra el historial. Los endpoints `delete-adopcion`/`delete-acogida` quedan solo para reparaciones manuales.
- **Selects sueltos** dentro de `.detail-field` usan la clase `.form-input`. `.form-control` no existe.
- **Contraste WCAG AA**: snackbar éxito/error y `.urgente-badge` respetan los tokens de diseño. Revisar `tests/diseno.test.js` si se cambian variables CSS.
- **Service worker**: al tocar `src/js/dashboard.js`, `app.js`, `api.js`, `auth.js`, `pwa.js`, `push.js`, `web.js`, `publico.js` u otros, subir `CACHE_NAME` en `src/sw.js`.
- **Rutas relativas obligatorias** en el frontend: GitHub Pages sirve bajo `/admin-dashboard/`.
- **Contenido público**: la canónica de una ficha es su página estática `publicaciones/<slug>.html`, no la URL del SPA. Los estados `borrador` y `oculto` no salen del canal; `retirado` responde `gone` (410 lógico) y deja una lápida que conserva el slug.
- **Prerender**: `npm run prerender` genera fichas, `sitemap.xml` y `robots.txt`; el deploy lo ejecuta tras los tests y bloquea si falla. Sus avisos salen como anotaciones (`::warning::`/`::error::`) en el run.
- **Ficha configurable (C3)**: el bloque `ficha` es aditivo; el backend lo valida y normaliza (`webNormalizarFicha`, límite 45.000 caracteres) y solo viaja en detalle/preview, nunca en listados. Sin `ficha` el payload no cambia.
- **Media del gestor web**: una carpeta de Drive por ficha dentro de `DRIVE_WEB_FOLDER_ID` -> `animales|eventos|historias/<slug>`; se sube con `web-media-subir`. Los enlaces de carpeta se rechazan y los de fichero de Drive se normalizan a thumbnail/vista. Imagenes y videos se comparten para la web, los documentos quedan privados.
- **Media de fichas de animales**: nuevas subidas van a `DRIVE_ANIMALES_FOLDER_ID/Animales/<Nombre - ID>/{fotos,videos,documentos}` (`upload-foto-animal`, `upload-documento`). `DRIVE_DOCS_FOLDER_ID` queda para documentos administrativos generales (p. ej. `Contratos/` firmados). `DRIVE_FOTOS_FOLDER_ID` y `DRIVE_FACTURAS_FOLDER_ID` son legado/fallback. Migración: script local de migración de media (no versionado; dry-run antes).
- **No tocar el proyecto web externo (`C:\Users\JonEg\Documents\proyectos\main`) desde este repositorio**: el port del SEO se documenta como entrega externa (§7.2 y §7.4 del plan).
- **Sin secretos**: nada de tokens, IDs de hojas ni claves en el código, fixtures o documentación versionada (el repo es público).

## Arquitectura

- Frontend: `src/index.html` + `src/js/*` + `src/sw.js` + `manifest.webmanifest`. Router por hash en `src/js/app.js`.
- Visor público: `src/publico.html` + `src/js/publico.js` + `src/css/publico.css`; las páginas estáticas van a `src/publicaciones/` (generadas, ignoradas por git).
- Prerender y fixtures: `scripts/prerender-publico.js`, `tests/fixtures/prerender/`.
- Media: una carpeta de Drive por publicación (`webSubirMedia` en el backend local), con `APPS_SCRIPT_DRIVE_WEB_FOLDER_ID` en `.env`.
- Backend: Google Apps Script (desplegado por separado, archivos locales no versionados). El canal web, el gestor y los endpoints públicos viven en el backend local.
- reCAPTCHA: la v3 del login usa `RECAPTCHA_SECRET`; el alta pública de voluntariado usa v2 invisible y `RECAPTCHA_SECRET_VOLUNTARIADO` (independiente). Si falta esta última, la verificación se omite y se registra un aviso para no bloquear el alta.
- Despliegue: GitHub Pages (workflow `.github/workflows/deploy.yml`), rama `main`. Publicar, guardar, ocultar, retirar o restaurar en el gestor dispara el deploy vía `workflow_dispatch`; el disparo vive **solo** en `_webAnotarDeploy` (en el backend local, que decide con el estado guardado en la respuesta) y llama a `webDispararDeploy` mediante `GITHUB_DEPLOY_TOKEN` de las propiedades del script. No añadir disparos en el módulo web del backend: dos lógicas acaban divergiendo. El cron de 30 min es solo red de seguridad y no es puntual.

## Documentación interna

La documentación operativa detallada (`AGENTS.md` completo, `PROGRESO.md`, `PLANNING.md`, `docs/`, la documentación local del backend) se ha movido a `.internal-docs/` y **no se sube a git**. Allí están los IDs de hojas, formularios, detalles de endpoints, reglas de seguridad interna y estado de pendientes.

En el repo, [`memory.md`](memory.md) es el registro único de lo entregado y verificado; [`.internal-docs/PENDIENTES.md`](.internal-docs/PENDIENTES.md) es el único documento de trabajo pendiente (operación, requisitos del canal, seguridad/roles, contratos, `main` y backlog UI/UX, con el texto completo de los documentos retirados); [`.internal-docs/GESTOR_WEB_PLAN_Y_ENDPOINTS.md`](.internal-docs/GESTOR_WEB_PLAN_Y_ENDPOINTS.md) conserva el contrato del canal y del gestor; [`.internal-docs/DEPLOY_GS.md`](.internal-docs/DEPLOY_GS.md) es el runbook de despliegue y rollback del backend local.
