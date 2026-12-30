# 2026-12-30 — Sugerencias para hoy: contrato con PDF y limpieza del modal

- **Causa del aviso falso en Beltza:** en la hoja `contratos` había dos filas para la misma adopción. La antigua (`ctr_my5pkz5mem5`) seguía en `pendiente_firma`/`firma_estado: pendiente` y la nueva (`ctr_my769bwa3w6`) estaba en `firmado` con el PDF subido a mano. La ficha lee la fila firmada (`_contratoDeAdopcion`) y mostraba «Contrato firmado», pero «Sugerencias para hoy» leía la fila antigua y la marcaba como «sin firmar».
- **Qué cambia:**
  - `Dashboard._contratoPendienteSuperado(c)` descarta una fila pendiente de firma cuando el mismo caso (adopción o acogida) ya tiene otro contrato firmado o con PDF. `_tareasHoy` usa este filtro, así que el pendiente viejo deja de salir como tarea. Un pendiente de otro caso sin contrato firmado sigue saliendo.
  - Modal «Sugerencias para hoy»: el cuerpo ya no repite el título «Sugerencias para hoy»; el encabezado del modal lo mantiene una sola vez y arriba solo queda el saludo, la fecha y el recuento. Se retiran las reglas `.hoy-title` y `.hoy-eyebrow` que ya no se usaban.
  - Colores alineados con el gestor: tarjetas con `--ui-border`, cabecera sin fondo gris, texto con `--ui-ink` y `--ui-muted`, icono y contador en verde suave (`#eef8f2` / `#0f6b3f`), foco visible en las filas y variantes para modo oscuro (`#14301f` / `#7ce3a4`, `#16241c` al pasar el ratón).
- **Archivos:** `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js`, los 10 tests de versión de caché, `tests/paginacion-hoy.test.js`, `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/paginacion-hoy.test.js`: el cuerpo no repite el título y el bloque CSS de Hoy usa los tokens neutros con modo oscuro; `_contratoPendienteSuperado` oculta el pendiente si el caso ya tiene contrato con PDF o firmado y deja los pendientes de otros casos.
- **Comprobado:** `node --check`, `npm run lint`, `tests/paginacion-hoy.test.js`, `tests/diseno.test.js`, `tests/irun-informe-ui.test.js` y `node scripts/tests-de-cambios.mjs --estricto`.
- **Reparación de datos (2026-12-30):** la fila duplicada de Beltza ya está corregida en producción. Se copiaron a la fila firmada `ctr_my769bwa3w6` los 22 campos con dato de la fila pendiente que le faltaban (datos del adoptante, del animal, importes y entidad) y `firma_estado: firmado`; se conservaron su id, fecha, PDF y estado. Después se borró la fila pendiente `ctr_my5pkz5mem5` (sin PDF, así que no se archivó ningún archivo). La adopción queda con un solo contrato, firmado y con PDF; comprobado por API (`contratos` sigue con 4 filas en total y 1 para esta adopción).
- **No comprobado:** el modal no se abrió en producción tras la reparación.
- **Caché:** `gn-encuestas-v1121` → `gn-encuestas-v1122`.
