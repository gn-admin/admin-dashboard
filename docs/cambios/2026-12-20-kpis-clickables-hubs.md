# 2026-12-20 — KPIs clicables en los hubs y revisión de estilo de tarjetas

- **Qué cambia:** Las tarjetas KPI de los hubs de Acogidas, Adopciones y Apadrinamientos pasan de tarjetas estáticas a enlaces que llevan a su listado (familias, activas, históricas, anuladas, pagos). Los KPIs sin destino propio (hub de Encuestas, «Altas este mes» de Adopciones, resúmenes de Donaciones, Push y Reportes) se quedan estáticos. Se quitan los estilos en línea de las tarjetas de Socios/Voluntarios y se define `a.stat-card` en CSS (sin subrayado, color heredado y foco visible).
- **Archivos:** `src/js/dashboard.js`, `src/js/dashboard-apadrinamientos.js`, `src/css/styles.css`, `src/sw.js`, `tests/kpis-hubs-clickables.test.js`, 7 tests de caché, `tests/REGISTRO_TESTS.json`, `tests/REGLAS_TESTS.md`, `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `kpis-hubs-clickables.test.js` (3 pruebas: Acogidas, Adopciones y Apadrinamientos). Se actualizan a `gn-encuestas-v1007` los 7 tests de caché.
- **Comprobado:** `npm test` 556/556; tras simplificar, `npm test` tuvo un timeout de 120 s en `firma-online.test.js` (test ajeno, pasó al repetirlo solo en 3 s); `node scripts/tests-de-cambios.mjs --estricto` 251/251 (exit 0); `node scripts/auditoria-local-ui.mjs` 141 vistas · 5 roles · 0 avisos (exit 0).
- **No comprobado:** revisión visual en navegador real con datos de producción (sin credenciales admin locales).
- **Caché:** `gn-encuestas-v1006` → `gn-encuestas-v1007`.
