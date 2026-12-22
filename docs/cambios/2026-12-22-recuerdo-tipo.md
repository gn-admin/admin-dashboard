# 2026-12-22 — Recuerdos: tipo fallecimiento o evento

- **Qué cambia:** el formulario de recuerdos (categoría Recuerdos) añade la casilla «Es un recuerdo por un evento o momento que salió bien». Desmarcada (por defecto) es un recuerdo por fallecimiento; marcada es un recuerdo de evento. El backend guarda `recuerdo_tipo` (`fallecimiento`|`evento`) en una columna aditiva y lo envía en el payload público como `recuerdoTipo`.
- **Archivos:** `src/js/web.js`, `src/js/sw.js`, `apps-script/WebPublicaciones.gs` (local, no versionado), `tests/publicaciones-gestor.test.js`, tests de caché, `memory.md`, `docs/ESTADO_GENERAL.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `publicaciones-gestor.test.js` (nuevo caso de `recuerdo_tipo` y valor ausente en el test existente), tests de caché a `gn-encuestas-v1040`.
- **Comprobado:** tests dirigidos y `npm run lint` OK. En producción, la ficha del recuerdo «Así vivimos nuestra primera Pop-Up de Adopciones» muestra «Así lo vivimos» tras marcar el tipo evento; los recuerdos sin marcar mantienen «Siempre en el recuerdo».
- **No comprobado:** lectura de la casilla en el navegador real del panel antes de guardar (sí en producción tras guardar).
- **Caché:** `CACHE_NAME` `gn-encuestas-v1039` → `gn-encuestas-v1040`.
