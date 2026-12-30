# 2026-12-30 — Milanuncios: KPIs en 2 columnas en tablet vertical

- **Qué cambia:** en el `Informe actual` de Milanuncios, entre 768 y 1023 px de ancho (tablet vertical con la barra lateral visible) los 5 KPIs compartidos pasan de 3 a 2 columnas. Así las tarjetas tienen ancho suficiente y dejan de partir palabras como «Milanuncios»; la última tarjeta sigue ocupando el ancho completo.
- **Archivos:** `src/css/styles.css`, `src/sw.js` (`gn-encuestas-v1119` → `gn-encuestas-v1120`), 10 tests de versión de caché, `docs/cambios/2026-12-30-milanuncios-tablet-kpis.md`, `memory.md`.
- **¿Necesita tests?:** No para la lógica; el cambio es solo de reglas CSS responsive y se comprueba en la verificación visual.
- **Tests preparados:** Sin pruebas nuevas; se actualizan los 10 tests de versión de caché.
- **Comprobado:** `npm run lint` OK, `node scripts/tests-de-cambios.mjs --estricto` (315/315) y verificación en producción (commit `526b858`; Deploy 52720145927 y Auditoría local 52720145903 en success): Pages sirve `gn-encuestas-v1120`; en tablet 820×1180 los 5 KPIs se ven en 2 columnas y 3 filas, sin cortes de palabra; Milanuncios y filtros de Animales correctos en escritorio, tablet y móvil, sin errores de consola.
- **No comprobado:** nada pendiente; el cambio es solo de CSS responsive.
- **Caché:** `gn-encuestas-v1119` → `gn-encuestas-v1120`.
