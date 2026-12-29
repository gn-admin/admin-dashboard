# 2026-12-29 — Herramienta CSV provisional de Milanuncios

- **Qué cambia:** se retira temporalmente el informe de Milanuncios de la portada y la pantalla `Milanuncios` pasa a generar un CSV provisional para importar anuncios, usando las fotos de la ficha y validaciones básicas.
- **Archivos:** `src/js/dashboard.js`, `src/js/app.js`, `src/index.html`, `src/sw.js`, `tests/milanuncios-ui.test.js`.
- **¿Necesita tests?:** Sí (UI existente actualizada).
- **Tests preparados:** `tests/milanuncios-ui.test.js` (título actualizado).
- **Comprobado:** `node --check`, `npm run lint`, `tests-de-cambios --estricto`.
- **No comprobado:** generación real del CSV en navegador.
- **Caché:** `gn-encuestas-v1113` → `gn-encuestas-v1114`.