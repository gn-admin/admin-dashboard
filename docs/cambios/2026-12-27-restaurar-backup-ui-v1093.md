# Restaurar copia de seguridad: revisión UI/UX en escritorio, tablet y móvil (v1093)

Fecha: 2026-12-27

## Cambios aplicados

Revisión con ojos frescos de Copias de seguridad y del flujo de restauración (confirmación, progreso y resultado) con datos simulados en local, en escritorio (1440×900), tablet (820×1180) y móvil (390×844):

- **Modal de restauración en móvil:** todo el contenido del modal va dentro del `<form>`, así el pie con «Cancelar» y «Restaurar datos» queda pegado al borde inferior visible (sticky) sin bajar hasta el final. Antes el formulario solo envolvía la casilla y los botones y «Restaurar datos» quedaba fuera de la pantalla.
- **Desplegables con indicador:** «Se conservarán sin cambios», «Ver comprobaciones», «Avisos» y «Ver N partes» muestran un chevron que gira al abrir; altura mínima de 44 px en táctil, foco visible y subrayado al pasar el ratón.
- **Jerarquía del resultado:** el color de estado (verde, ámbar o rojo) se aplica solo al título del resultado; «Incidencias» y «Hojas restauradas» pasan a encabezados neutros de sección. Los encabezados del modal de confirmación usan el mismo tamaño y margen.
- **Tarjetas en tablet y móvil:** el archivo encabeza la ficha a la izquierda (sin etiqueta «Archivo»); las acciones van en rejilla de 2 columnas con la principal («Descargar» / «Descargar todo») a ancho completo y «Restaurar» / «Eliminar» debajo, con altura táctil de 44 px.
- **Textos:** plurales correctos en lugar de «(s)» y «(es)» («1 aviso» / «2 avisos», «1 libro» / «2 libros», «4 propiedades»); número con separador local; no se repite «pestaña «X»» cuando coincide con el nombre de la hoja; se acorta la casilla de confirmación («Confirmo que quiero restaurar esta copia.») para no duplicar el aviso; «No se restauran…» pasa a «Fuera de la restauración: …».
- **Título del modal:** «Restaurar copia de seguridad» (antes «Restaurar backup»).

## Archivos
- `src/js/dashboard-backups.js`
- `src/css/styles.css`
- `src/sw.js` (`gn-encuestas-v1090` → `gn-encuestas-v1093`)
- 10 tests de caché actualizados a `gn-encuestas-v1093`: `tests/backups-panel.test.js`, `tests/fase5-plan-a.test.js`, `tests/milanuncios-ui.test.js`, `tests/paginacion-hoy.test.js`, `tests/papelera.test.js`, `tests/plan-a-cierre.test.js`, `tests/push-panel.test.js`, `tests/realtime-fase2.test.js`, `tests/realtime-fase3.test.js`, `tests/recordatorios-pagina.test.js`

## Comprobado
- `node --test` focal (fase5-plan-a, backups-panel, restauracion-backup-v1084-smoke, roles-permisos, diseno y los 8 tests de caché): 244 pass, 0 fail.
- `npm run lint` OK.
- `npm run auditar:local`: 138 vistas · 6 roles · 0 avisos (incluye backups en escritorio, tablet y móvil).
- Arnés local con Playwright y API simulada (sin backend real ni credenciales): pie del modal en móvil visible y sticky (botones dentro del viewport), chevrones cerrados/abiertos, encabezados del resultado con color solo en el título, tarjetas de tablet/móvil (celda de archivo en bloque, rejilla de acciones) y sin desbordes horizontales ni errores de consola. Capturas revisadas en escritorio, tablet y móvil.

## No verificado
- Sin backend real ni datos reales: no se ha lanzado una restauración real ni probado en producción.
- Pendiente de commit y despliegue.
