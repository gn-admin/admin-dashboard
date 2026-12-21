# 2026-12-21 — Indicador discreto de recarga en segundo plano

- **Qué cambia:** el panel y el gestor web muestran un aviso pequeño («Actualizando…») arriba en el centro cuando una recarga en segundo plano sigue en curso a los 1,5 s. Si la recarga acaba antes, no aparece. Si aparece, se queda al menos 0,6 s para no parpadear. Varias recargas a la vez comparten un solo aviso.
- **Archivos:** `src/js/utils.js` (componente `IndicadorRecarga` con `iniciar`, `rastrear` y temporizadores), `src/index.html` (región viva `#indicador-recarga`), `src/css/styles.css` (estilo, `prefers-reduced-motion` e impresión), `src/js/dashboard.js` (envuelve la recarga de la pantalla visible del poll/tiempo real, el refresco del dashboard web, la lista de eventos de voluntariado en segundo plano y el cambio de tiempo real), `src/js/web.js` (envuelve `recargar`, `refrescarDesdeSync`, la revalidación con caché de `cargarEsencial` y `cargarSecundario`), `src/sw.js` (caché), tests de caché y `tests/indicador-recarga.test.js`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/indicador-recarga.test.js` (reloj falso: no aparece en recargas rápidas, sale a los 1,5 s, respeta el mínimo visible, recargas solapadas, liberación al fallar una promesa y contrato HTML/CSS/JS). Actualizados los 9 tests de caché a `gn-encuestas-v1034`.
- **Comprobado:** `node scripts/tests-de-cambios.mjs`, `npm run lint` y revisión en local y producción con Playwright (ver `memory.md`).
- **No comprobado:** aviso con lector de pantalla real.
- **Caché:** `gn-encuestas-v1033` → `gn-encuestas-v1034`.
