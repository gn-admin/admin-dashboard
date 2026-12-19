# 2026-12-19 — Reglas de tests y nota de cambio

- **Qué cambia:** se añade el registro de tests por archivo (`tests/REGISTRO_TESTS.json`), la regla escrita (`tests/REGLAS_TESTS.md`), la plantilla de nota (`docs/cambios/_PLANTILLA.md`) y `scripts/tests-de-cambios.mjs`. No se ejecuta la suite completa en cada push: solo los tests que tocan los archivos cambiados. GitHub Actions (`auditoria-local.yml`) usa la misma regla.
- **Archivos:** `tests/REGISTRO_TESTS.json`, `tests/REGLAS_TESTS.md`, `docs/cambios/_PLANTILLA.md`, `scripts/tests-de-cambios.mjs`, `.github/workflows/auditoria-local.yml`.
- **¿Necesita tests?:** No (documentación y automatización de tests). Se comprueba que el script no ejecuta nada cuando no hace falta.
- **Tests preparados:** ninguno nuevo. `tests/web-contenido.test.js` y los del área ya cubren el cambio de Web Contenido.
- **Comprobado:** ejecución del script sobre los cambios actuales.
- **No comprobado:** ejecución en GitHub Actions tras el push.
- **Caché:** sin cambios.
