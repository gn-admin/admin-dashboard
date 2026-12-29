# Sugerencias para hoy: pendientes del informe del Ayuntamiento de Irun

## Motivo

El informe de Irun ya detecta altas, bajas y referencias a revisar, y su activador diario lo actualiza a las 8:00, pero el equipo solo se enteraba al entrar en la pantalla o al pulsar «Revisar ahora». Ahora sus pendientes aparecen en «Sugerencias para hoy».

## Cambio (`src/js/dashboard.js`)

- `_cargarTareasHoy`: si el rol tiene acceso a Irun (página permitida y `_irunPuedeVer`), lee el último informe con `_cargarIrunInforme()` (endpoint `irun-adopciones`, que devuelve el informe guardado por el activador). No fuerza la descarga: reutiliza el informe ya cargado por la pantalla de Irun y evita repetir la petición en la apertura automática. No pide la lista de animales.
- `_tareasHoy`: nuevo grupo «Informe Ayuntamiento Irun» con:
  - **Alta**: fichas de la web municipal sin ficha en el gestor (`web_sin_gestor`, descartando las que ya existen en la lista de animales).
  - **Baja**: animales disponibles del gestor que ya no están en la web municipal (`gestor_sin_web`).
  - **Revisar**: referencias sin referencia o con varias referencias (`avisos_referencia`), con el texto del aviso.
- Cada fila abre la pantalla `#irun` (`goHash`). La cabecera del grupo muestra la fecha del informe. No se añade nada si el informe falla o no tiene pendientes.

## Caché y tests

- `CACHE_NAME`: `gn-encuestas-v1107` → `gn-encuestas-v1110` (revisiones locales v1108, v1109 y v1110).
- 10 tests de versión de caché actualizados.
- `tests/irun-informe-ui.test.js`: 3 pruebas nuevas (grupo con altas/bajas/avisos; sin grupo si falla, no hay cambios o no hay permiso; carga única del informe sin pedir la lista de animales).

## Comprobado

- `node --test tests/irun-informe-ui.test.js tests/paginacion-hoy.test.js`: 35/35.
- `node scripts/tests-de-cambios.mjs --estricto`: 529/529.
- `npm run lint`: OK.
- Lectura en producción de `irun-adopciones`: activador instalado a las 8:00, informe del 2026-12-29 08:14 con 1 baja pendiente.
- Sin cambios en el backend: el activador diario y el guardado del informe ya existían.
- Revisión local: sin peticiones repetidas al abrir las sugerencias y sin cargar la lista de animales; permiso de Irun alineado con la pantalla.
- Revisión final: subtítulos alineados con los paneles del informe, mensaje de «Todo al día» con Irun y sin guardas ni reservas innecesarias.
- Prueba de navegador local (Playwright) en escritorio 1440×900 y móvil 390×844: modal con la baja pendiente (Orixo), clic abre `#irun`, una sola petición del informe y sin errores de consola ni desbordes.
- Publicado en `main` (commit `4182e00`): workflows «Deploy a GitHub Pages» (run 52527258211) y «Auditoría local UI/UX» (run 52527257932) en success. Pages sirve `sw.js` v1110 y `js/dashboard.js` idéntico al commit; prueba en navegador publicada con la baja pendiente (Orixo) y apertura de `#irun`, sin errores.
