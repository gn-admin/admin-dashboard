# 2026-12-25 — Fix de velocidad y ETA en el panel de subidas (v1078)

- **Qué cambia:** dos fallos en `src/js/subidas.js`. (1) En la rama que recibe el `308` de Drive se reiniciaba `ultimaMuestra` con el nuevo `offset` justo antes de llamar a `progreso(offset, 'subiendo')`, así que `progreso()` nunca veía avance (`s > ultimaMuestra.b`) y la velocidad quedaba en 0; sin velocidad no había ETA. Ahora no se reinicia `ultimaMuestra` antes de `progreso()`: la velocidad y la ETA se calculan con el tramo y el tiempo desde la muestra anterior. (2) `formatoEta()` hacía `Number(null)` = 0 y devolvía «1 s» cuando no había ETA; ahora devuelve `''` para `null`, `undefined`, `''` y valores `<= 0`. El panel muestra velocidad y «faltan … s» reales y responde a pausar/reanudar.
- **Archivos:** `src/js/subidas.js`, `src/sw.js` (`gn-encuestas-v1077` → `gn-encuestas-v1078`), 10 tests de caché actualizados, `tests/subida-directa.test.js` (prueba nueva de velocidad/ETA tras un trozo y casos nulos en `formatoEta`), `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`, `memory.md`, esta nota.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/subida-directa.test.js`: «calcula velocidad y ETA al confirmar un trozo intermedio» (con un `308` tras 320 ms comprueba `velocidad > 0` y ETA en el progreso del 50 %) y casos `formatoEta(0)`, `formatoEta(null)` y `formatoEta(undefined)` vacíos.
- **Comprobado:** `node --check src/js/subidas.js`; `tests/subida-directa.test.js`: 29/29; `node scripts/tests-de-cambios.mjs --estricto` y `npm run lint` OK.
- **No comprobado:** navegador publicado al escribir la nota; se prueba después de publicar con `test-results/prueba-prod-4-mejoras.mjs`.
- **Caché:** `gn-encuestas-v1077` → `gn-encuestas-v1078`.
