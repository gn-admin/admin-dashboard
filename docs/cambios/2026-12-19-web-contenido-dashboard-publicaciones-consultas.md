# 2026-12-19 — Web Contenido: dashboard, Publicaciones y Consultas web

- **Qué cambia:** Web Contenido pasa a ser menú principal con submenú Publicaciones y Consultas web. Web Contenido es el dashboard general y el gestor actual se mueve a Publicaciones. En móvil «Más» solo muestra Web Contenido, con accesos directos dentro del dashboard.
- **Archivos:** `src/index.html`, `src/js/dashboard.js`, `src/js/app.js`, `src/js/web.js`, `src/css/styles.css`, `src/sw.js`, `scripts/e2e-criticos.mjs`, `scripts/prueba-funcional.mjs`, `scripts/verificar-ui.mjs`, tests de caché y refresco, `tests/web-contenido.test.js`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/web-contenido.test.js` (14: menú, rutas, permisos, dashboard, consultas) y actualizados `sync-vistas`, `consultas-web`, `otras-funciones`, `voluntarios-navegacion`, `animales-refresh-fase1`, `backups-panel`, `milanuncios-ui`, `push-panel`, `recordatorios-pagina`, `web-media-cards`.
- **Comprobado:** `npm test` 476/476 antes del cambio de reglas; `node scripts/tests-de-cambios.mjs` 278/278 (26 tests del área, ejecución dirigida de los archivos cambiados); `tests/web-contenido.test.js` 14/14; `node --check` correcto; revisión visual local con datos simulados en 1440 y 390 px.
- **No comprobado:** backend real ni login de Google.
- **Caché:** `gn-encuestas-v999` → `gn-encuestas-v1000`.
