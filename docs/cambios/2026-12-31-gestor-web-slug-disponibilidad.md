# 2026-12-31 — Gestor web: disponibilidad de slug en eventos, recuerdos y prensa

- **Qué cambia:** el campo `we-slug` de los formularios editoriales (evento, recuerdo y nota de prensa) llama a `onWebSlugChange` al cambiar, igual que los formularios de animal y grupo. La pista `#web-slug-hint` lleva `role="status"`, `aria-live="polite"` y `aria-atomic="true"` para anunciar «Comprobando disponibilidad…», «Slug disponible» o el conflicto. «Restablecer automático» en el slug vuelve a lanzar la comprobación del slug automático.
- **Respuestas fuera de orden:** `validarSlugInput` usa un número de secuencia (`_slugCheckSeq`); una respuesta solo se pinta si es la última comprobación, la pista sigue siendo la del formulario abierto y el valor del campo no cambió mientras se esperaba. Una comprobación pendiente se descarta al vaciar el campo, cambiar el slug o cerrar y reabrir el formulario.
- **Historial de slugs:** se saca fuera de `#web-slug-hint` en los formularios de animal, grupo y editorial para que la comprobación no borre la nota de redirecciones 301.
- **Archivos:** `src/js/web.js`, `src/sw.js` (`gn-encuestas-v1125` → `gn-encuestas-v1126`), 10 tests de versión de caché, `tests/web-slug-disponibilidad.test.js` (nuevo), `tests/REGISTRO_TESTS.json`, `.gitignore`, `docs/cambios/2026-12-31-gestor-web-slug-disponibilidad.md`, `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/web-slug-disponibilidad.test.js` (7 pruebas: conexión de `we-slug` con `onWebSlugChange` y aria-live en evento/recuerdo/prensa, tipo e id en la consulta, respuesta antigua que no pisa la última, descarte si cambia el campo, si se vacía o si cambia la pista, y aviso de error).
- **Comprobado:** `node --check src/js/web.js`; `node --test tests/web-slug-disponibilidad.test.js` 7/7; `npm run lint`; `node scripts/tests-de-cambios.mjs --estricto`.
- **No comprobado:** no se abrió el gestor en el navegador; el orden de respuestas y el anuncio aria-live se probaron con dobles en los tests.
- **Caché:** `gn-encuestas-v1125` → `gn-encuestas-v1126`.
