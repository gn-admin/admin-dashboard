# 2026-12-20 — Fix VERSION_CONFLICT en gestor web por versión en borrador local

- **Qué cambia:** el editor web ya no restaura ni persiste la versión de concurrencia (`*-version`) en los borradores locales, porque una versión antigua provocaba `VERSION_CONFLICT` al guardar. Además, la versión se trata como valor explícito (`0`/vacío no se confunden con ausencia) al cargar formularios, al guardar borradores y al enviar el evento de voluntariado.
- **Archivos:** `src/js/web.js`, `src/sw.js`, `tests/backups-panel.test.js`, `tests/fase5-plan-a.test.js`, `tests/milanuncios-ui.test.js`, `tests/papelera.test.js`, `tests/plan-a-cierre.test.js`, `tests/push-panel.test.js`, `tests/realtime-fase2.test.js`, `tests/realtime-fase3.test.js`, `tests/recordatorios-pagina.test.js`.
- **¿Necesita tests?:** Sí (regresión de cache/versionado cubierta por tests existentes).
- **Tests preparados:** actualizados los 9 tests de `CACHE_NAME` a `gn-encuestas-v1028` y el nombre del caso de Fase 2 en `tests/realtime-fase2.test.js`.
- **Comprobado:** `node --check src/js/web.js` OK. `node scripts/tests-de-cambios.mjs --estricto` **256/256 pass, 0 fail** (16 archivos de test seleccionados por el cambio).
- **No comprobado:** no se reprodujo el flujo real en navegador contra el backend (requiere abrir una publicación con borrador local previo y guardar). No se desplegó.
- **Caché:** `gn-encuestas-v1027` → `gn-encuestas-v1028`.
