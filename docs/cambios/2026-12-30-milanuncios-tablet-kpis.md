# 2026-12-30 — Milanuncios: KPIs en 2 columnas en tablet vertical

- **Qué cambia:** en el `Informe actual` de Milanuncios, entre 768 y 1023 px de ancho (tablet vertical con la barra lateralvisible) los 5 KPIs compartidos pasan de 3 a 2 columnas. Así las tarjetas tienen ancho suficiente y dejan de partir palabras como «Milanuncios»; la última tarjeta sigue ocupando el ancho completo.
- **Archivos:** `src/css/styles.css`, `src/sw.js` (`gn-encuestas-v1119` → `gn-encuestas-v1120`), 10 tests de versión de caché, `docs/cambios/2026-12-30-milanuncios-tablet-kpis.md`, `memory.md`.
- **¿Necesita tests?:** No para la lógica; el cambio es solo de reglas CSS responsive y se comprueba en la verificación visual.
- **Tests preparados:** Sin pruebas nuevas; se actualizan los 10 tests de versión de caché.
- **Comprobado:** `npm run lint` OK y `node scripts/tests-de-cambios.mjs --estricto` (315/315).
- **No comprobado:** verificación visual en producción, pendiente tras el despliegue. Sin desplegar aún.
- **Caché:** `gn-encuestas-v1119` → `gn-encuestas-v1120`.
