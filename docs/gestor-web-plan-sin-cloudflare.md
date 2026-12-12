# Plan de mejora del gestor web

> Alcance cerrado: solo lo que se puede hacer con GitHub Pages, Google Drive y Google Apps Script. El proyecto no usa Cloudflare ni un CDN de imágenes, así que el plan no incluye nada que dependa de ellos.

## Fases

### F0 · Base — aplicada

- [x] `LockService` en las escrituras de animal, grupo y evento.
- [x] Versión opaca por fila y rechazo con `VERSION_CONFLICT`.
- [x] Caché local del contenido público y refresco entre pestañas.
- [x] Autoguardado de borradores con banner Restaurar/Descartar.
- [x] Modal de publicación aplanado y recorte libre de galería.
- [x] Estado del listado en la URL: pestaña, búsqueda, estado, pendientes y orden.

### F1 · Orientación y teclado — aplicada

- [x] Chips de filtros activos bajo la barra, con quitar uno o limpiar todo.
- [x] Contador de resultados anunciado con `role="status"` al filtrar.
- [x] Flechas, Inicio y Fin para cambiar de pestaña (Animales, Grupos, Eventos).
- [x] `Ctrl+S` / `Cmd+S` guarda el formulario abierto.
- [x] Estado discreto del autoguardado junto al pie del formulario.

### F2 · Checklist de publicación — aplicada

- [x] «Para publicar faltan» al principio del formulario de animal, grupo y evento.
- [x] Cada pendiente es un botón que abre su desplegable, desplaza y enfoca el campo.
- [x] Se quitó el aviso duplicado del final del formulario.

### F3 · Imágenes y media — aplicada

- [x] El recorte y las miniaturas usan enlaces de Drive con tamaño.
- [x] La galería mantiene la proporción original o un recorte libre; no se fuerza cuadrado.

### F5 · Verificación — cerrada

- [x] `node --check` de los JS tocados.
- [x] `npm test`: 1914 pruebas. Con `GN_TUT_PASS`: 1913 pasan, 1 omitida, 0 fallos.
- [x] Pruebas E2E con contraseña, contra producción: ciclo de vida de voluntarios, detalle visual a 375/768/1280, tutorial completo y QR de asistencia. Todas en verde.
- [x] `npm run build`.
- [x] Revisión visual a 390, 820 y 1280 px, sin desbordamiento horizontal.
- [x] Commit `c797877` en `main`, push y deploy (run 48750806935, `success`). `CACHE_NAME` en `v681`.
- [x] Revisión en producción con Playwright y sesión real: 16/16 comprobaciones OK.
- [x] Quitar `frame-ancestors` del CSP (no se puede usar en `<meta>` y GitHub Pages no permite cabeceras): commit `c17a61c`, `CACHE_NAME` en `v682` y deploy correcto.
- [x] Comprobación anti-clickjacking: `theme.js` sale del iframe y, si el padre es de otro origen, oculta la vista. Commit `00981c3`, `CACHE_NAME` en `v683` y deploy correcto; probada con Playwright en producción.

La única prueba omitida pide `scripts/diagnostico-columnas.gs`, que no está en el repositorio.

## Comprobado en el navegador

- Al buscar, aparecen los chips de filtro y el contador anunciado («1 publicación en Animales»).
- Quitar el chip limpia la búsqueda, devuelve el foco al buscador y recarga las 75 filas.
- Las flechas del teclado cambian de pestaña y actualizan la URL.
- En un evento con pendientes, el checklist muestra Descripción, Portada y Meta descripción; al pulsar Portada, el foco va al campo.
- El autoguardado muestra «Borrador local guardado» y lo borra al deshacer el cambio.
- Sin portada propia, el formulario ya no muestra el texto cortado en una caja de 64 px. La nota nombra el respaldo real: la foto del animal, la primera foto de los miembros del grupo, o pide una imagen en eventos.
- En un grupo sin publicación, la portada virtual (la primera foto de los miembros) no se copia al campo como si fuera propia: el campo queda vacío, la vista previa muestra la foto del miembro y la nota lo explica.

## Criterios de aceptación

- El listado no pierde el contexto al filtrar: se ve qué filtros están activos y cuántos resultados hay.
- Se puede cambiar de pestaña y guardar sin ratón.
- Un pendiente lleva al campo exacto que lo resuelve.
- El autoguardado dice cuándo hay un borrador local.
- El gestor funciona solo con GitHub Pages, Drive y Apps Script.
