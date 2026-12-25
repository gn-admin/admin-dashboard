# 2026-12-25 — Fix del panel global de subidas (v1077)

- **Qué cambia:** `montarPanel()` en `src/js/subidas.js` devolvía `null` a partir de la segunda llamada (`_panelListo`), así que `pintarPanel()` salía sin repintar. El panel `#gn-subidas-panel` se quedaba congelado en el primer estado («0 % · Pausar»): no mostraba velocidad, tiempo restante, «En pausa», el botón «Reanudar» ni «Completado», y no se ocultaba al terminar. Ahora `montarPanel()` devuelve el panel existente (o lo recrea si no está en el DOM) y `pintarPanel()` repinta en cada progreso y cambio de estado.
- **Archivos:** `src/js/subidas.js`, `src/sw.js` (`gn-encuestas-v1076` → `gn-encuestas-v1077`), tests de caché actualizados (`backups-panel`, `fase5-plan-a`, `milanuncios-ui`, `paginacion-hoy`, `papelera`, `plan-a-cierre`, `push-panel`, `realtime-fase2`, `realtime-fase3`, `recordatorios-pagina`), `tests/subida-directa.test.js` (prueba nueva del repintado del panel), `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`, `memory.md`, esta nota.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/subida-directa.test.js`: «el panel global se repinta con el progreso y al completar» (con DOM simulado comprueba que el HTML del panel pasa a 85 % en `onProgreso` y a «Completado» al terminar; con el fallo anterior se quedaba en 0 %).
- **Comprobado:** `node --check` de los JS tocados; `tests/subida-directa.test.js` y `tests/paginacion-hoy.test.js`: 38/38; `node scripts/tests-de-cambios.mjs --estricto` y `npm run lint` OK.
- **No comprobado:** navegador publicado al escribir la nota (se prueba después de publicar con `test-results/prueba-prod-4-mejoras.mjs`).
- **Caché:** `gn-encuestas-v1076` → `gn-encuestas-v1077`.
