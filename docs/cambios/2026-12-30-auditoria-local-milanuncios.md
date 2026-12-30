# 2026-12-30 — Auditoría local UI/UX: casillas del CSV de Milanuncios

- **Qué cambia:** la auditoría local fallaba en `#milanuncios` en escritorio, tablet y móvil porque las casillas `.milan-csv-check` medían 20×20 px y el mínimo de WCAG 2.2 (2.5.8) es 24×24 px. La casilla pasa a 24×24 px (28×28 px en móvil). Los estilos del CSV y de las pestañas salen del `<style>` incrustado en `dashboard.js` y pasan a `src/css/styles.css` con los tokens del tema, incluido el modo oscuro.
- **Archivos:** `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js`, `tests/milanuncios-csv.test.js`, `tests/milanuncios-ui.test.js` y tests de versión de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/milanuncios-csv.test.js` (nueva prueba de casilla ≥ 24 px y estilos fuera del JS), `tests/milanuncios-ui.test.js` y 9 tests de caché actualizados.
- **Comprobado:** `node --check`, `npm run lint`, `node scripts/tests-de-cambios.mjs --estricto`, tests dirigidos y `npm run auditar:local` (138 vistas, 0 avisos).
- **No comprobado:** aspecto visual en el navegador con datos reales.
- **Caché:** `gn-encuestas-v1114` → `gn-encuestas-v1115`.
