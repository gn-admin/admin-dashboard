# 2026-12-22 — Tests de devoluciones de adopciones con confirmación

- **Qué cambia:** no cambia código de producción. Los 2 tests de devoluciones de adopciones fallaban porque no simulaban la confirmación «¿Actualizar la solicitud de origen a «Descartada»?» que añadió la opción A. En los tests no hay modal de confirmación en el DOM y `_confirm` devuelve `false`; por eso no se ejecutaba el rollback. Ahora los tests simulan pulsar «Sí, actualizar» y el primero comprueba también el texto de la confirmación.
- **Archivos:** `tests/dashboard.test.js`, `memory.md`.
- **¿Necesita tests?:** No; se corrigen los tests existentes.
- **Comprobado:** `node --test tests/dashboard.test.js` → 291/291 OK; `npm run lint` OK; `git diff --check` limpio.
- **Caché:** sin cambios (`CACHE_NAME` no cambia).
