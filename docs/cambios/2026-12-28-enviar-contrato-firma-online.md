# 2026-12-28 — Enviar contrato para firma online: guardado comprobado y pendiente local

- **Qué cambia:** «Enviar para firma online» guarda el contrato sin capturar el error, comprueba en el servidor que la fila existe antes de llamar a `contrato-firma-iniciar` y, si ya había un pendiente local, lo vuelve a guardar con `createContrato` (upsert por id). Si el guardado falla o la fila no aparece, muestra el motivo real. También corrige que el pendiente local se reutilizaba con `id: 'preview'`, lo que provocaba «Contrato no encontrado».
- **Archivos:** `src/js/dashboard.js`, `src/sw.js`, `tests/contrato-online-tutor.test.js`, 10 tests de versión de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/contrato-online-tutor.test.js`: guardado fallido con motivo real y sin llamar a la firma, contrato ausente en el servidor, pendiente local reenviado con su id real. Tests de caché actualizados a `v1100`.
- **Comprobado:** `node --check`, `tests/contrato-online-tutor.test.js`, `tests/contrato-opciones-ui.test.js`, `tests/sw-cache-bump.test.js` y tests de versión de caché.
- **No comprobado:** envío real de correo contra producción.
- **Caché:** `gn-encuestas-v1099` → `gn-encuestas-v1100`.
