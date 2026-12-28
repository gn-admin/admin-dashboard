# Barra lateral desplazable sin cortar accesos en pantallas bajas

## Motivo

En pantallas de poca altura los últimos accesos de la barra lateral quedaban cortados junto al bloque de usuario y no se veía claro que hubiera más abajo.

## Cambio (`src/css/styles.css`)

- `.sidebar-header` y `.sidebar-footer`: `flex: 0 0 auto` para que no se encojan y el bloque de usuario quede siempre fijo abajo.
- `.sidebar-nav`: `flex: 1 1 auto`, `min-height: 0`, `padding: 8px 8px 16px`, `overscroll-behavior: contain`, `-webkit-overflow-scrolling: touch` y `scroll-padding-block: 8px`. La navegación tiene su propio scroll y el último acceso queda completo por encima del pie.
- Comentario de alturas cortas actualizado: el modo compacto reduce el scroll, no lo elimina.

## Caché y tests

- `CACHE_NAME`: `gn-encuestas-v1105` → `gn-encuestas-v1106`.
- Tests de versión actualizados.
- `tests/mejoras-ui-ux-diciembre.test.js`: comprueba cabecera y pie fijos y scroll propio de la navegación.

## Comprobado

- Medición en navegador con viewport de 600 px de alto: la navegación tiene `scrollHeight` mayor que `clientHeight`, con `overflow-y: auto`.
- `node scripts/tests-de-cambios.mjs --estricto`.
