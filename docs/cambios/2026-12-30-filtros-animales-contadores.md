# 2026-12-30 — Animales: contadores de filtros según los filtros activos

- **Qué cambia:** las cantidades de las opciones de los filtros de Animales (estado, especie, procedencia y prioridad) se recalculan aplicando los demás filtros activos, sin contar el filtro propio. Al elegir, por ejemplo, Especie: Perro, Estado y Procedencia muestran los totales de perros, y las opciones de Especie muestran cuántos animales quedarían al cambiar de especie. Con Estado: Bajas, las especies y procedencias cuentan solo las bajas. El filtro propio mantiene sus opciones para poder cambiar de valor, y el aviso de «solo hay bajas» sigue dependiendo del inventario completo.
- **Archivos:** `src/js/dashboard.js`, `src/sw.js` (`gn-encuestas-v1118` → `gn-encuestas-v1119`), 10 tests de versión de caché, `tests/animales-filtros.test.js`, `tests/REGISTRO_TESTS.json`, `docs/cambios/2026-12-30-filtros-animales-contadores.md`, `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/animales-filtros.test.js` (nueva prueba con filtros combinados que comprueba las etiquetas de los cuatro selectores y el contador del listado).
- **Comprobado:** `node --check src/js/dashboard.js`, `npm run lint` OK, `node --test tests/animales-filtros.test.js` (7/7, incluida la prueba nueva con filtros combinados) y `node scripts/tests-de-cambios.mjs --estricto` (541/541).
- **No comprobado:** con datos reales en producción; no se ejecutó `npm run auditar:local`. Sin commit ni despliegue.
- **Caché:** `gn-encuestas-v1118` → `gn-encuestas-v1119`.
