# 2026-12-29 — Herramienta CSV provisional de Milanuncios

- **Qué cambia:** la pantalla `Milanuncios` tiene dos pestañas: `Generar CSV` (herramienta de importación provisional, con búsqueda, filtros, tarjetas en móvil y controles táctiles) e `Informe actual` (revisión de anuncios, referencias y estado real del animal).
- **Archivos:** `src/js/dashboard.js`, `src/js/app.js`, `src/index.html`, `src/sw.js`, tests de Milanuncios y tests de caché.
- **¿Necesita tests?:** Sí (UI existente actualizada y tests directos de CSV).
- **Tests preparados:** `tests/milanuncios-ui.test.js`, `tests/milanuncios-csv.test.js` y tests de versión de caché.
- **Comprobado:** `node --check`, `npm run lint`, tests dirigidos y `tests-de-cambios --estricto`.
- **No comprobado:** generación real del CSV en navegador.
- **Caché:** `gn-encuestas-v1113` → `gn-encuestas-v1114`.