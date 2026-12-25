# 2026-12-25 — «Hoy»: marcar hecho al instante y a prueba de refrescos (v1079)

- **Qué cambia:** al pulsar un recordatorio en «Hoy», `toggleRecordatorio()` esperaba al POST de Apps Script (varios segundos) antes de repintar; mientras tanto, un refresco en segundo plano podía aplicar la fila antigua (`hecho: false`) y el ítem no desaparecía. Ahora se repinta en el acto, se guarda una edición local protegida 45 s (`_edicionesLocales`) y `_aplicarLista()` conserva ese cambio si un refresco trae la versión anterior. Si el POST falla, `_updateLocalYApi` encola la operación como antes.
- **Archivos:** `src/js/dashboard.js`, `src/sw.js` (`gn-encuestas-v1078` → `gn-encuestas-v1079`), 10 tests de caché actualizados, `tests/paginacion-hoy.test.js`, `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`, `memory.md`, esta nota.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/paginacion-hoy.test.js`: «marca el recordatorio como hecho al instante y protege el cambio de un refresco viejo»; caché a v1079.
- **Comprobado:** `node --check src/js/dashboard.js`; `tests/paginacion-hoy.test.js`: 11/11; `node scripts/tests-de-cambios.mjs --estricto` y `npm run lint` OK.
- **Publicado y comprobado:** commit `b2d20eb` en `main`; GitHub Pages sirve `gn-encuestas-v1079`. Prueba web completa en producción el 2026-12-25 (`test-results/prueba-prod-4-mejoras.mjs`): 67 comprobaciones OK, 0 fallos (Hoy, portal, paginación, subidas y limpieza sin restos).
- **Caché:** `gn-encuestas-v1078` → `gn-encuestas-v1079`.
