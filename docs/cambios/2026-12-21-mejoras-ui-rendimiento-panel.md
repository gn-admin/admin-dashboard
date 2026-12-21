# 2026-12-21 — Mejoras de UI/UX y rendimiento (puntos 2-10)

- **Qué cambia:**
  - **Esqueletos por bloque:** las pantallas con cabecera propia (`web`, `web-publicaciones`, `web-consultas`, `irun`, `milanuncios`, `backups`) ya no se tapan con el esqueleto genérico; conservan cabecera y pestañas y cargan solo la zona de datos. Irun, Milanuncios y Copias de seguridad muestran esqueleto con la forma del contenido en vez de spinner o texto.
  - **Botones al guardar:** `_guardando` bloquea todos los botones de envío del formulario, muestra spinner + «Guardando…», marca `aria-busy` y restaura cada botón al terminar. Evita dobles envíos.
  - **Modales:** salida suave (fundido + deslizamiento, 160 ms) al cerrar los modales de formulario e información; si se reabre se cancela el cierre; con movimiento reducido se oculta al instante.
  - **Búsqueda web:** `Web.buscar` pinta al instante con lo ya cargado y consulta al servidor (animales) tras 250 ms, una sola vez por pausa.
  - **Imágenes:** portada de la ficha de animal con `fetchpriority="high"` y `decoding="async"`; miniaturas de galería/portada con carga diferida y decodificación asíncrona; vista previa de publicación con `decoding="async"`.
  - **Listas largas:** `content-visibility: auto` con altura reservada en filas de `.web-tabla`, `.personas-table` y `.animal-card` (en impresión vuelve a `visible`).
  - **Estados de error:** Irun y Milanuncios añaden botón «Reintentar» cuando falla la carga del informe.
  - **Movimiento reducido:** además de acortar transiciones, desactiva spinners y animaciones de entrada de página y modales.
- **Archivos:** `src/js/dashboard.js`, `src/js/dashboard-backups.js`, `src/js/web.js`, `src/css/styles.css`, `src/sw.js`, tests de caché, `tests/mejoras-panel-rendimiento.test.js`, `.gitignore`, `tests/REGISTRO_TESTS.json`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/mejoras-panel-rendimiento.test.js` (7 pruebas: botones, modales, búsqueda, esqueletos/errores, imágenes, listas y movimiento reducido). Actualizados los 9 tests de caché a `gn-encuestas-v1035`.
- **Comprobado:** `tests-de-cambios --estricto` (374/374, exit 0) y `npm run lint` OK. `test-results/verificar-mejoras-ui.mjs` en local (`127.0.0.1:8080`) y en producción: búsqueda web pinta en ~12-19 ms con lo cargado, `content-visibility: auto` real en filas web y tarjetas de animales, modal añade `is-closing` y se oculta a los 160 ms, Irun/Milanuncios con esqueleto por bloque y Reintentar, botones de envío bloqueados con spinner y restaurados, spinner sin animación con movimiento reducido y 0 errores de consola. `verificar-indicador-recarga.mjs` sigue en verde en ambos. Producción sirve `gn-encuestas-v1035`.
- **No comprobado:** lector de pantalla real y revisión visual con capturas.
- **Caché:** `gn-encuestas-v1034` → `gn-encuestas-v1035`.
