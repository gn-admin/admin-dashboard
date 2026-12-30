# 2026-12-30 — Milanuncios CSV: UI y código más simples

- **Qué cambia:** la pestaña `Generar CSV` se queda en lo necesario: configuración (separador, nombre de archivo y confirmación de 5 MB), botones `Generar CSV` y `Descargar ejemplo` (ahora dentro de la tarjeta, no en la cabecera), búsqueda por nombre/especie/referencia, filtro por estado y tabla con selección. Se quitan `Vista previa`, `Comprobar fotos` y el historial de exportaciones en `localStorage`. Se corrigen dos fallos: `Seleccionar todos` ya no marca la casilla de confirmación de 5 MB y solo actúa sobre las filas visibles; el escape del CSV usa el separador elegido en la interfaz. El estado se muestra con su etiqueta legible y el filtro ignora tildes y avisa cuando no hay coincidencias. El código del CSV se simplifica con `_milanDescargarCsv` compartido y sin duplicar avisos.
- **Archivos:** `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js`, `tests/milanuncios-csv.test.js`, `tests/milanuncios-ui.test.js` y tests de versión de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/milanuncios-csv.test.js` (escape con el separador elegido, CSV con coma, render de la tabla, selección de filas visibles, filtro sin tildes), `tests/milanuncios-ui.test.js` y 9 tests de caché actualizados.
- **Comprobado:** `node --check`, `npm run lint`, tests dirigidos, `node scripts/tests-de-cambios.mjs --estricto` y `npm run auditar:local`.
- **No comprobado:** aspecto visual en el navegador con datos reales.
- **Caché:** `gn-encuestas-v1115` → `gn-encuestas-v1116`.
