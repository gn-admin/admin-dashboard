# 2026-12-23 — Galería opcional al crear un animal (v1064)

- **Qué cambia:** el formulario de alta de animal añade un paso opcional **4. Galería (opcional)** en el asistente. Permite elegir varias fotos y vídeos antes de guardar; se ven en una lista con miniatura, nombre, peso y botón **Quitar**, y se suben a la galería del animal justo después de crear la ficha, reutilizando el mismo flujo de la galería de la ficha (mismos formatos, máximo 5 MB por archivo y hasta 10 archivos). La edición no cambia: la galería se sigue gestionando desde la ficha.
- **Detalles:** el paso solo aparece en el alta. Si no se elige nada, el alta funciona igual que antes. Si hay archivos, al guardar se muestra un aviso «Subiendo…» y después se abre la pregunta de siempre sobre crear la publicación web. Los archivos con formato no válido, de más de 5 MB o que superan el límite de 10 se ignoran con un aviso.
- **Archivos:** `src/js/dashboard.js` (paso 4, `_galeriaAltaElegir`, `_galeriaAltaQuitar`, `_galeriaAltaPintar`, `_galeriaAltaListaHtml`, `_galeriaAltaLimpiar`, subida tras crear en `saveAnimal`), `src/css/styles.css` (bloque `.galeria-alta-*`), `src/sw.js` (`gn-encuestas-v1063` → `gn-encuestas-v1064`), 9 tests de caché, `tests/animal-form-identificacion.test.js` (3 tests nuevos), `tests/REGISTRO_TESTS.json` (registra ese test para `dashboard.js`), `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`, `memory.md`.
- **¿Necesita tests?:** Sí; nuevos tests en `tests/animal-form-identificacion.test.js`.
- **Comprobado:** `node --check`, `npm run lint`, tests dirigidos y `node scripts/tests-de-cambios.mjs --estricto`.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1063` → `gn-encuestas-v1064`.
- **No comprobado:** sin revisar en navegador; sin commit, push ni despliegue todavía.
