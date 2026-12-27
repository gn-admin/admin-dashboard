# Estado general y plan — admin-dashboard

> **Documento único para continuar desde cualquier ordenador.**
> Última actualización: 2026-12-27 · Rama: `main` · Caché publicada: `gn-encuestas-v1073` en producción (commit `539111b`: subida directa de galería y media web, botón Cancelar en la subida de galería y aviso de límite visible; incluye la revisión del 23, contraste de Consultas web, espera de sustitución de voluntariado, subida directa a Drive, galería opcional del alta, roles y carga compartida de encuestas y reportes; commits `35f1e58`, `e0a8687`, `3bf77a7` y `539111b`); publicada `gn-encuestas-v1076` en producción (commit `131f9cd`: subidas reanudables, paginación, pantalla «Hoy» y portal de familia; incluye v1075 y v1074); publicada `gn-encuestas-v1082` en producción (commit `43cd1b5`: Lista negra intuitiva y sugerencias de Hoy en ámbar); publicada `gn-encuestas-v1083` en producción (commit `476ae3b`: origen Manual/Solicitud y búsqueda por origen en la Lista negra) · Backend Apps Script activo: versión **395** en producción
>
> **En desarrollo local 2026-12-27 (Restaurar copia de seguridad: revisión UI/UX, v1093; sin publicar).** Revisión de Copias de seguridad y del flujo de restauración en escritorio, tablet y móvil: el `<form>` envuelve todo el modal para que el pie sticky con «Cancelar» y «Restaurar datos» quede visible en móvil; chevron en los desplegables con 44 px táctiles; color de estado solo en el título del resultado y encabezados de sección neutros; tarjetas de tablet/móvil con el archivo a la izquierda y acciones en rejilla con la principal a ancho completo; plurales correctos sin «(s)», sin «pestaña» repetida y título «Restaurar copia de seguridad». `CACHE_NAME` local **gn-encuestas-v1093**; 10 tests de caché actualizados. Detalle: [`docs/cambios/2026-12-27-restaurar-backup-ui-v1093.md`](cambios/2026-12-27-restaurar-backup-ui-v1093.md).
>
> **Actualizado 2026-12-26 (Backup semanal los lunes y retención de 6 días, backend v395).** El backup automático pasa a ser semanal: **lunes a las 00:00 (Europe/Madrid)**, con retención de **6 días** (tras el backup semanal se borran a la papelera de Drive las copias creadas en los 6 días anteriores; las de semanas anteriores se conservan). Si el handler corre otro día no hace nada. Activador reinstalado a semanal y endpoints admin nuevos `backup-trigger-estado` (GET) y `backup-trigger-instalar` (POST). Copia nueva del 26/12/2026 generada y verificada (`backup-bbdd-2026-12-25.zip`, 187 MB, 11 partes); los 6 backups antiguos (18–22/12) se borraron y en Drive queda solo esa copia. Detalle: [`docs/cambios/2026-12-26-backup-semanal-lunes.md`](cambios/2026-12-26-backup-semanal-lunes.md).
>
> **En desarrollo local 2026-12-26 (Restauración de backup en sitio, v1084; sin publicar).** Se reimplanta la restauración de copias desde el panel: preflight (`backup-probar-restauracion`), estado (`backup-restauracion-estado`), inicio y pasos (`backup-restaurar`, `backup-restaurar-paso`), todo solo admin. Restaura en sitio las pestañas configuradas desde copias con manifiesto, conservando IDs de libros y pestañas; valida manifiesto/partes/SHA-256, guarda copia previa por libro, reanuda tras recargar, mueve versiones de sync al finalizar, invalida caché web, publica tiempo real, audita `backup_restaurar` y limpia temporales. No restaura binarios de Drive ni propiedades del proyecto; los ZIP antiguos siguen siendo manuales. `CACHE_NAME` local **gn-encuestas-v1084**. Sin commit, sin despliegue y sin pruebas en esta tanda. Detalle: [`docs/cambios/2026-12-26-restaurar-backup-v1084.md`](cambios/2026-12-26-restaurar-backup-v1084.md).
>
> **Actualizado 2026-12-26 (Lista negra: origen de solicitudes, v1083).** Se restaura en la Lista negra el origen visible y buscable (`Manual` / `Solicitud`): cada tarjeta muestra su etiqueta de origen y la búsqueda lo incluye. Las altas desde el botón «Lista negra» de una solicitud (individual y en lote) guardan `origen: 'solicitud'`; las manuales siguen con `'manual'` y al editar se conserva el origen. El botón de la ficha de solicitud y la barra de selección múltiple se mantienen. `CACHE_NAME` **gn-encuestas-v1083** publicada en `main` (commit `476ae3b`); comprobada en producción el 2026-12-26 con 24/24 comprobaciones OK en escritorio y móvil (etiquetas Manual/Solicitud, búsqueda por origen con una tarjeta de solicitud simulada en memoria, sin desbordes ni errores de consola del cambio). Detalle: [`docs/cambios/2026-12-26-blacklist-origen-solicitudes-v1083.md`](cambios/2026-12-26-blacklist-origen-solicitudes-v1083.md).
>
> **Actualizado 2026-12-26 (Lista negra más intuitiva y sugerencias de Hoy en ámbar, v1082).** El contador de «Sugerencias para hoy» es ámbar (`#f59e0b` con texto oscuro), no rojo; la campana de alertas sigue en rojo. La Lista negra muestra tarjetas con iniciales, contacto clicable, motivo etiquetado, notas y fecha, acciones Editar/Eliminar con texto, una sola píldora de total, búsqueda por nombre/email/teléfono/motivo/notas con contador y «Limpiar búsqueda», y alta/edición en modal con validación y aviso de duplicados por nombre completo o email. `CACHE_NAME` **gn-encuestas-v1082** publicada en `main` (commit `43cd1b5`); comprobada en producción el 2026-12-26 con 38/38 comprobaciones OK en escritorio y móvil (badge de Hoy ámbar `rgb(245, 158, 11)` con texto `rgb(43, 26, 0)`, modal de Hoy, Lista negra completa y sin desbordes). Detalle: [`docs/cambios/2026-12-26-lista-negra-intuitiva-hoy-ambar-v1082.md`](cambios/2026-12-26-lista-negra-intuitiva-hoy-ambar-v1082.md).
>
> **Actualizado 2026-12-26 (Barra superior y fluidez del gestor web, v1081).** La búsqueda de la barra superior ya no se solapa con «Actualizado ahora» en tableta (820 px) y en móvil (390 px): `.topbar-tools` y `.topbar-search` pueden encogerse y `#data-freshness` se oculta en tableta y móvil (≤1023 px). El aviso «Actualizando…» (`#indicador-recarga`) baja en tableta (≤1023 px) y queda sobre la navegación inferior en móvil (≤767 px). Publicaciones elimina su CLS de 0,446 reservando el bloque «Salud del contenido» mientras carga. Incluye el modal de «Hoy» v1080, que aún no se había publicado. `CACHE_NAME` **gn-encuestas-v1081**. Detalle: [`docs/cambios/2026-12-26-fix-barra-superior-web-v1081.md`](cambios/2026-12-26-fix-barra-superior-web-v1081.md).
>
> **Actualizado 2026-12-25 («Hoy» pasa a modal de sugerencias, v1080).** Se retira la pantalla `#hoy` y su enlace lateral; las tareas se muestran en el modal `#hoy-modal`, que se abre solo una vez al día por usuario al entrar al panel si hay tareas (revisión cada 15 min con la pestaña abierta) y a mano desde el botón `#hoy-sug-btn` de la barra superior con contador. `CACHE_NAME` **gn-encuestas-v1080** en local; falta publicar y probar en navegador. Detalle: [`docs/cambios/2026-12-25-hoy-modal-sugerencias-v1080.md`](cambios/2026-12-25-hoy-modal-sugerencias-v1080.md).
>
> **Actualizado 2026-12-25 («Hoy»: marcar hecho al instante y a prueba de refrescos, v1079).** `toggleRecordatorio()` repinta en el acto y `_aplicarLista()` conserva el cambio local 45 s aunque un refresco en segundo plano traiga la fila antigua durante el POST. `CACHE_NAME` **gn-encuestas-v1079**; publicado en `main` (commit `b2d20eb`). Prueba web completa en producción el 2026-12-25 (`test-results/prueba-prod-4-mejoras.mjs`): 67 OK, 0 fallos, limpieza sin restos `ZZ TEST`. Detalle: [`docs/cambios/2026-12-25-hoy-toggle-inmediato-v1079.md`](cambios/2026-12-25-hoy-toggle-inmediato-v1079.md).
>
> **Actualizado 2026-12-25 (Fix de velocidad y ETA en el panel de subidas, v1078).** En la rama del `308` se reiniciaba `ultimaMuestra` antes de `progreso()` y la velocidad quedaba en 0; `formatoEta(null)` devolvía «1 s». Corregido en `src/js/subidas.js`: velocidad y «faltan … s» reales, y pausa/reanudar operativos. Pruebas nuevas en `tests/subida-directa.test.js`. `CACHE_NAME` **gn-encuestas-v1078**; publicado en `main` (commit `53848fb`) y comprobado en navegador publicado (velocidad, ETA, pausa y «Reanudar» OK). Detalle: [`docs/cambios/2026-12-25-fix-velocidad-eta-subidas-v1078.md`](cambios/2026-12-25-fix-velocidad-eta-subidas-v1078.md).
>
> **Actualizado 2026-12-25 (Fix del panel global de subidas, v1077).** `montarPanel()` devolvía `null` desde la segunda llamada y el panel `#gn-subidas-panel` no se repintaba: quedaba en «0 % · Pausar», sin velocidad, ETA, pausa, «Reanudar» ni «Completado». Corregido para devolver el panel existente; prueba nueva en `tests/subida-directa.test.js`. `CACHE_NAME` **gn-encuestas-v1077**. Detalle: [`docs/cambios/2026-12-25-fix-panel-subidas-v1077.md`](cambios/2026-12-25-fix-panel-subidas-v1077.md).
>
> **Actualizado 2026-12-25 (Primeras mejoras sin el historial sanitario del animal, v1076 en local).** Subidas reanudables con pausa, velocidad/ETA y panel global de subidas; paginación cliente en animales, socios, voluntarios y donaciones; pantalla «Hoy» con bandeja de tareas urgentes y acción directa; y portal de familia (enlace privado por caso con token de 90 días para actualizar contacto, enviar fotos de seguimiento y firmar el contrato). Backend del portal (`apps-script/PortalFamilia.gs` y rutas nuevas de `Code.gs`) ya desplegado en producción (versión **394**) y probado con datos `ZZ TEST` (39 comprobaciones OK, datos borrados salvo 4 PNG de prueba en Drive `PortalFamilia`); frontend v1076 publicado en `main` (commit `131f9cd`; GitHub Pages sirve `gn-encuestas-v1076`, `#page-hoy` y `portal.html` responde 200). `CACHE_NAME` **gn-encuestas-v1076** en producción. Detalle: [`docs/cambios/2026-12-25-primeras-mejoras-sin-historial.md`](cambios/2026-12-25-primeras-mejoras-sin-historial.md).
>
> **Actualizado 2026-12-24 (Subidas de imágenes y fluidez entre guardado, alta y borrado, v1075 en local).** La foto del animal (ficha y portada) sube directa cuando supera 4,8 MB o es AVIF, con `SubidasDrive.subir` (`galeria-foto`) y hash para detectar duplicados de otros animales; las pequeñas siguen por `API.uploadFotoAnimal` y el modal de portada admite AVIF y hasta 15 MB. Las vistas previas y el recorte usan `URL.createObjectURL` sin base64. La modal «Animal creado» muestra barra de progreso y botón Cancelar; `_galeriaBorrar` quita la fila al instante y la restaura si falla; `deleteAnimal` actualiza la lista al confirmar el borrado y cierra vínculos en paralelo. `CACHE_NAME` **gn-encuestas-v1075** en local. Detalle: [`docs/cambios/2026-12-24-subidas-imagenes-fluidez-animal.md`](cambios/2026-12-24-subidas-imagenes-fluidez-animal.md).
>
> **Actualizado 2026-12-24 (Vídeo de la galería del animal con vista previa de Drive, v1074 en local).** El `<video>` de la galería usaba el enlace del visor de Drive (`/file/d/…/view`), que es HTML y no un archivo de vídeo, y la CSP (`default-src 'self'` sin `media-src`) bloqueaba `drive.google.com`. Ahora `src/js/dashboard.js::_galeriaVideoMedia` saca el id de Drive y `_galeriaHtml` pinta la vista previa incrustada de Drive (`/preview`) en un iframe, sin `<video>`, con enlaces «Abrir en Drive» y «Descargar» en el pie (o «Abrir vídeo ↗» si el enlace no es de Drive). `src/index.html` añade `https://drive.google.com` a `frame-src`. `CACHE_NAME` **gn-encuestas-v1074** en local. Detalle: [`docs/cambios/2026-12-24-video-galeria-drive-csp.md`](cambios/2026-12-24-video-galeria-drive-csp.md).
>
> **Actualizado 2026-12-24 (Despliegue y prueba en producción de la subida directa).** Backend Apps Script versión **392** en los dos despliegues fijos (`AKfy…`), sin tocar `Config.gs` de producción ni `appsscript.json`; frontend publicado en `main` con el commit `539111b` (GitHub Pages sirve `gn-encuestas-v1073`). Prueba en el panel publicado con Drive real: galería con foto de 12 MB y vídeo de 12 MB por subida directa (5 subidas `upload-sesion`/`upload-finalizar`, 12 PUT por trozos de 5 MB, 0 llamadas base64), barra y texto «0 de 1 · 42 %» y botón «Cancelar subida» visibles; media web con portada 6 MB, galería 6 MB y vídeo 8 MB (overlay y barra: 83 %, 83 %, 63 %); imagen de 11 MB rechazada con el aviso visible de 10 MB. Datos de prueba borrados (filas, animal y publicación; 2 archivos de galería archivados y 3 web en papelera). Quedan 2 carpetas vacías de prueba en Drive: la cuenta de despliegue no puede borrar carpetas.
>
> **Actualizado 2026-12-24 (Prueba de navegador de subidas grandes y aviso de límite web, v1073, publicada).** Prueba local simulada con Playwright (sin producción ni Drive real): en la galería del animal suben una foto de 12 MB y un vídeo de 20 MB con barra, texto de progreso («0 de 1 · 42 %», «0 de 1 · 25 %») y botón «Cancelar subida»; una foto de 16 MB se rechaza con el aviso de límite visible. En la media web suben portada (6 MB), galería (6 MB) y vídeo (12 MB) con overlay y barra de progreso; una imagen de 11 MB se rechaza. Corregido en `src/js/web.js::subirMediaWeb`: el aviso concreto de límite o tipo ya no lo pisa el genérico «No se subió ningún archivo…». `CACHE_NAME` **gn-encuestas-v1073** (publicada en el commit `539111b`). Detalle: [`docs/cambios/2026-12-24-aviso-limite-media-web.md`](cambios/2026-12-24-aviso-limite-media-web.md).
>
> **Actualizado 2026-12-24 (Subida directa en galería del animal y media web, v1072, publicada).** La galería del animal (`src/js/dashboard.js`) y la media web de portada, galería y vídeo (`src/js/web.js`) dejan el bloque base64 y usan `SubidasDrive` con destino `documento` (tipos `galeria-foto`/`galeria-video`) o `web-documento` (tipos `portada`/`galeria`/`video`/`documento`). La galería sube de 5 MB a 15 MB por foto y 100 MB por vídeo, con progreso por bytes y lote de 3; la web mantiene 10 MB imagen y 15 MB vídeo (configurables) y comparte fotos y vídeos. AVIF entra en la subida directa. Revisión: límites web por tipo, AVIF por extensión en backend, MIME estricto en galería (`galeria-foto`/`galeria-video`) y fallback a base64 con aviso si el archivo supera el tope del modo básico. La subida de galería tiene botón «Cancelar subida» que usa `AbortController` sobre `SubidasDrive.subir`, conserva los archivos ya subidos y libera el bloqueo del animal (`_galeriaBusy`). Backend desplegado (versión 392) y frontend publicado (v1073) el 2026-12-24. `CACHE_NAME` **gn-encuestas-v1072** en local. Detalles: [`docs/cambios/2026-12-24-subida-directa-galeria-media-web.md`](cambios/2026-12-24-subida-directa-galeria-media-web.md) y [`docs/cambios/2026-12-24-cancelar-subida-galeria.md`](cambios/2026-12-24-cancelar-subida-galeria.md).
>
> **Actualizado 2026-12-24 (Espera al sustituir documentos de voluntariado, v1069 en local).** El timeout de 180 s era el de `upload-finalizar`; los 480 s, la espera de la prueba en navegador. `upload-finalizar` hacía el push síncrono (hasta 25 s o más), leía el PDF entero si Drive ignoraba `Range: bytes=-4096` y no marcaba la sesión como «procesando». Ahora el aviso push se encola y lo envía un activador, la cola del PDF se lee acotada (4 KB), la sesión pasa a «procesando» y el cliente espera sin cancelar. `CACHE_NAME` **gn-encuestas-v1069** en local. Requiere desplegar el backend y publicar el frontend. Detalle: [`docs/cambios/2026-12-24-sustitucion-voluntariado-finalizar.md`](cambios/2026-12-24-sustitucion-voluntariado-finalizar.md).
>
> **Actualizado 2026-12-24 (Contraste AA de Consultas web en modo oscuro, v1068 en local).** `.webc-contacto-link` heredaba `--primary-text` (#063015) y sobre la tarjeta oscura `#111b15` daba 1,21:1 (3 fallos AA de `auditar:ui`). En oscuro pasa a `#7ce3a4` (~11,3:1). `CACHE_NAME` **gn-encuestas-v1068** en local, pendiente de publicar. Detalle: [`docs/cambios/2026-12-24-contraste-consultas-web-oscuro.md`](cambios/2026-12-24-contraste-consultas-web-oscuro.md).
>
> **Actualizado 2026-12-24 (Revisión con ojos frescos de los cambios del 23, v1067 en local).** Repasados todos los cambios del 2026-12-23 (v1056 a v1066). Correcciones: `_cargarEncuestas` ya no espera a `_arranqueEnCurso` (`inicio` solo pide estados y notas; la espera retrasaba el home), `showAdopcionCuestionarios` y `showContratoAcogida` usan `_cargarEncuestas()` en vez de `responses` sueltas, y `tests/subida-directa.test.js` entra en la lista blanca de `.gitignore` (existía en local pero no estaba versionado). `CACHE_NAME` **gn-encuestas-v1067** en local, pendiente de publicar. Detalle en [`docs/cambios/2026-12-24-revision-cambios-23.md`](cambios/2026-12-24-revision-cambios-23.md).
>
> **Actualizado 2026-12-23 (Encuestas y reportes: carga compartida y menos esperas, v1066, publicado).** Encuestas (hub, solicitudes, históricos y cuestionario) y Reportes usan `_cargarEncuestas()` en vez de `surveys` + `responses` sueltas, compartiendo la promesa con el arranque. Reportes pide sus 7 listas en un solo lote con `_ensureListas`; `loadEstados`/`loadNotas` esperan a `_arranqueEnCurso`; `API.getEncuestasDatos`/`getResponses` usan 30 s y 1 intento; `scripts/verificar-ui.mjs` espera a que la ruta activa quite `aria-busy` antes de medir. Medido en producción antes del cambio: `encuestas-datos` 6,1 s, `responses` 3,0–3,1 s, `listas` de 8 claves 9,9 s y ráfaga concurrente completa 2–8 s sin errores; los avisos venían de cargas duplicadas y del límite de 20 s con reintento. Publicado con el commit `3bf77a7`; `auditar:ui` en producción sin avisos de encuestas/reportes ni errores de consola, con 3 fallos de contraste AA preexistentes en `web-consultas` (modo oscuro). Detalle en [`docs/cambios/2026-12-23-encuestas-reportes-carga-compartida.md`](cambios/2026-12-23-encuestas-reportes-carga-compartida.md).
>
> **Actualizado 2026-12-23 (Subida directa resumible a Google Drive, v1065 + backend v390).** Documentos de animal y facturas, contratos PDF, documentos de voluntariado y documentos web se suben en trozos de 5 MB directamente a Drive (`upload-sesion` → PUT → `upload-finalizar`) con progreso por bytes, cancelación y reanudación; límites nuevos (PDF hasta 100 MB; imágenes 15 MB y web 10 MB). `documento-archivo` admite partes de 8 MB y el flujo base64 queda como respaldo (flag `SUBIDA_DIRECTA_DRIVE`). Backend desplegado en **v390** (v389 + ruta `limpiarsubidashuerfanas` en minúsculas) en los dos despliegues fijos; `Config.gs` de producción intacto. En **v391** se elimina `ZZBootstrap.gs` (función temporal con una clave en texto plano) sin tocar `Config.gs`. Verificado en vivo con `ZZ TEST`: 5/50/100 MB privados, apertura por partes, cancelar, reanudar, permisos, contrato 50 MB, documento web 50 MB, base64 y navegador (11 MB en 3 trozos). Publicado a producción con los commits `35f1e58` y `e0a8687` (workflow «Deploy a GitHub Pages» en success; producción sirve `gn-encuestas-v1065`, `js/subidas.js`, la flag activa y los límites). Verificado en producción el 2026-12-23: `prueba:funcional` 62 OK (API, navegador y limpieza), `auditar:ui` 61 OK y subida directa real en el navegador de 11 MB en 3 trozos con descarga por partes y limpieza, sin restos `ZZ TEST`. Verificado el 2026-12-23 el flujo completo de documento de voluntariado con un voluntario ZZ TEST (aprobado sin correo con email no válido, subida de curso de 11 MB en 3 trozos, descarga por partes, sustitución, subida de compromiso, validación a ACTIVO y limpieza total de ficha y archivos; log local `voluntario-doc-produccion-run.log`, 0 fallos). Nota: [`docs/cambios/2026-12-23-subida-directa-drive.md`](cambios/2026-12-23-subida-directa-drive.md); plan: [`docs/PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md`](PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md).
>
> **Actualizado 2026-12-23 (Galería opcional al crear un animal, v1064).** El alta de animal tiene un paso opcional **4. Galería (opcional)** para elegir fotos y vídeos (hasta 10, máx. 5 MB) con lista y botón Quitar; se suben a la galería del animal al crear la ficha reutilizando el flujo de la ficha. `CACHE_NAME` **gn-encuestas-v1064**. Detalle en `docs/cambios/2026-12-23-animal-alta-galeria.md`.
>
> **Actualizado 2026-12-23 (Herramientas con iconos propios y Usuarios y roles en dos pestañas, v1063).** Cada tarjeta de Herramientas tiene un icono distinto acorde a su pantalla (edificio para Irun, megáfono para Milanuncios, escudo para Auditoría, llave para Roles). Usuarios y roles separa **Usuarios** y **Roles** en dos pestañas ARIA; Roles muestra 4 tarjetas de resumen, tarjetas por rol con estado/base/usuarios/pantallas/escritura y acciones, y una matriz de permisos plegable, responsive y con tema oscuro. `CACHE_NAME` **gn-encuestas-v1063**. Detalle en `docs/cambios/2026-12-23-herramientas-iconos-y-roles.md`.
>
> **Actualizado 2026-12-23 (Búsqueda en la topbar: toque de 24 px, v1062).** La auditoría local UI/UX del push `1b6fed3` marcó 92 avisos: el campo `input.topbar-search-input` medía 19 px de alto y la WCAG 2.2 pide 24×24. Ahora el campo ocupa el alto de la barra (100 %, `min-height: 24px`). `CACHE_NAME` **gn-encuestas-v1062**.
> **Actualizado 2026-12-23 (Adopciones simplificadas, v1061).** Las adopciones usan 5 fases (sin Entrega ni Prueba): al avanzar desde Contrato, un modal confirma contrato firmado y entrega hecha, guarda fecha y checklist completo, marca el animal adoptado y cierra acogidas/apadrinamientos; el caso queda en Seguimiento opcional con clase Adaptación o Seguimiento rutinario (hitos 1/3/6/12 solo para rutinarios). Los datos antiguos Entrega/Prueba y filas tipo Prueba se mantienen compatibles. Nota: [`docs/cambios/2026-12-23-adopciones-simplificadas.md`](cambios/2026-12-23-adopciones-simplificadas.md).
> **Actualizado 2026-12-23 (Topbar, v1059 + revisión v1060).** Campo de búsqueda visible en tablet y escritorio (abre el modal de búsqueda global; en móvil se mantiene el botón), icono de perfil solo en móvil y «Actualizado ahora» + actualizar junto a las alertas a la derecha. Revisado: sin reglas ni listeners duplicados. Nota: [`docs/cambios/2026-12-23-topbar-busqueda-y-cuenta.md`](cambios/2026-12-23-topbar-busqueda-y-cuenta.md).
> **Actualizado 2026-12-23 (Final feliz con vídeos, v1058 + revisión v1060).** El formulario de Final feliz usa la galería unificada con fotos y vídeos (enlace o archivo propio); el visor público mezcla fotos y vídeos por `order` y admite enlaces de plataformas (click-to-load), vídeos de Drive y MP4/WebM directos. `apps-script/WebPublicaciones.gs` local ya guarda y devuelve los vídeos del final feliz, pero **falta desplegar una versión nueva del Web App** para que funcione en producción. `CACHE_NAME` **gn-encuestas-v1060**; nota: [`docs/cambios/2026-12-23-videos-final-feliz.md`](cambios/2026-12-23-videos-final-feliz.md).
> **Actualizado 2026-12-23 (Vídeos en la galería de publicaciones, v1057).** La transformación de bloques en secciones del formulario de publicación perdía `data-media-unificado` en la galería; por eso el gestor no mostraba la lista mezclada de fotos y vídeos, ni la tarjeta para añadir un enlace ni el botón de subir un vídeo propio (ficha animal, eventos, recuerdos y prensa). Ahora la sección conserva la marca. `CACHE_NAME` **gn-encuestas-v1057**; nota: [`docs/cambios/2026-12-23-videos-galeria-publicaciones.md`](cambios/2026-12-23-videos-galeria-publicaciones.md).
> **Actualizado 2026-12-23 (Fluidez de acciones, v1056).** Revisión con ojos frescos de dobles envíos: guards anti-doble-toque en las escrituras que no tenían (`setEstado`, `aprobarEncuesta`, `restaurarEncuesta`, socios, reenvío/copia de enlaces, carnet, compromiso, documentos, eventos, `convertirPadrino`, `actualizarContratoAcogida`, notas y acciones del gestor web con `_webOcupado`). `_setSocioEstado` devuelve resultado y los avisos de éxito solo salen si el backend confirma. La delegación de clic deshabilita con `aria-busy` el botón pulsado mientras su acción asíncrona sigue en vuelo y lo restaura al terminar. `CACHE_NAME` **gn-encuestas-v1056**; nota: [`docs/cambios/2026-12-23-fluidez-doble-toque-acciones.md`](cambios/2026-12-23-fluidez-doble-toque-acciones.md).
>
> **Actualizado 2026-12-22 (Voluntarios · Formación, v1055).** Las fichas del cuestionario, incluidas las de Formación, permiten editar datos personales (nombre, email, DNI/NIE, teléfono, fecha de nacimiento, localidad, dirección postal y código postal) con la confirmación «Cambiar datos sensibles» y el detalle de valores antiguos y nuevos. Si se cancela no se guarda; si se confirma, se guardan también los campos de gestión. Backend `apps-script/Voluntariado.gs` desplegado como **v387** en producción: acepta esos cambios en fichas del cuestionario, normaliza teléfonos y mantiene la invalidación del enlace al cambiar email/DNI. Publicado en `main` (commit `b9a04a9`) y verificado en producción: `sw.js` sirve `gn-encuestas-v1055`, el `dashboard.js` publicado contiene el bloque nuevo y una prueba con ficha `ZZ TEST` de origen formulario confirmó el guardado y se borró después. Suite completa: 2691 pass, 6 skip, 0 fail. Prueba funcional de producción (`scripts/prueba-funcional.mjs`): todo en orden, con datos `ZZ TEST` creados y borrados. Nota: [`docs/cambios/2026-12-22-editar-datos-sensibles-formacion.md`](cambios/2026-12-22-editar-datos-sensibles-formacion.md). También en esta tanda: toque único táctil y revisión de hover/active (v1051/v1053), teléfono normalizado sin `#ERROR!` (v1052), listas largas sin `content-visibility: auto` (v1054). Se retiran `docs/PLAN_SIN_REALTIME.md` y `docs/AUDITORIA_REALTIME_UIUX.md` por estar terminados; quedan `ESTADO_GENERAL.md`, `PLAN_MEJORAS_APP.md`, runbooks y `docs/cambios/`.
>
> **Actualizado 2026-12-21 (Pulido UI/UX, v1037).** Contadores en singular/plural real (Web Publicaciones, dashboard, históricos, Lista negra, Excel, grupos e Irun); visor de auditoría con detalle legible «Campo: antes → después» (escape de HTML, «Ver N campos más» y textos largos a 3 líneas); `.dash-action-sub` con `var(--text-muted)` (contraste AA); eliminar donación pasa a acción de fila discreta (`btn-row-action`) con `aria-label` por donante; «Anadir» → «Añadir» en Lista negra. `CACHE_NAME` **gn-encuestas-v1037**; axe en tablet/encuestas en claro sin violaciones graves; `auditar:local` 138 vistas / 6 roles / 0 avisos. Nota: [`docs/cambios/2026-12-21-ui-ux-pulido.md`](cambios/2026-12-21-ui-ux-pulido.md).
>
> **Actualizado 2026-12-21 (Rendimiento percibido y esqueletos, v1033–v1036).** v1033: animación de skeletons sin `transform` (no desplaza menú ni contenido). v1034: indicador discreto «Actualizando…» en recargas lentas (>1,5 s) de panel y gestor web. v1035: esqueletos con forma de contenido en Irun, Milanuncios y backups, botones de envío bloqueados con spinner, salida suave de modales, búsqueda web instantánea con lo cargado, carga diferida de miniaturas, `content-visibility: auto` en listas y portada con `fetchpriority="high"`. v1036: al volver a una pantalla con contenido, el esqueleto conserva cabecera, pestañas, filtros y contadores y solo sustituye la zona de datos. Notas en `docs/cambios/2026-12-21-skeleton-animacion-sin-desplazamiento.md`, `2026-12-21-indicador-recarga-segundo-plano.md`, `2026-12-21-mejoras-ui-rendimiento-panel.md` y `2026-12-21-esqueletos-por-zona.md`.
>
> **Actualizado 2026-12-21 (Portada de recuerdos, auditoría por roles y Fase 3/4 en producción).** Commit `50f1b70`: fix de portada pendiente al guardar en recuerdos, esqueletos, contraste en claro de `.pipeline-value`, `.bar-chart-value`, `.irun-note` e `.irun-banner-icon`, y UI de eventos de voluntariado. Commit `c75d9bc`: interruptor de tiempo real del superadmin y fix `VERSION_CONFLICT` por versión guardada en borrador local; `CACHE_NAME` **v1029**. Fases 3 y 4 (poll 60/120 s con RTDB conectada, presencia, monitorización y apagado de emergencia) quedaron desplegadas en producción con `gn-encuestas-v1028`/v1029; reglas `presence` en `docs/RTDB_REGLAS.json` y `config.js` de producción con `realtime.habilitado: true`. Siguen pendientes operativos: subir `Salud.gs` e instalar el trigger diario `alertasRealtimeDiaria`, medir ejecuciones/día tras 7 días y revisar la cola `RTDB_OUTBOX`.
>
> **Actualizado 2026-12-20 (Parte II · Fases 3 y 4 implementadas y probadas en local; desplegadas el 2026-12-21).** Con RTDB conectada, el poll de `sync` baja a 60 s con actividad y 120 s en reposo/modal/sin foco (`_realtimeConectado`, `_reprogramarSyncRealtime`), `_marcarSyncRapido` es no-op y «Actualizar» sigue forzando red. Presencia por pestaña en `presence/{uid}/{conexion}` con `onDisconnect().remove()` y reglas en `docs/RTDB_REGLAS.json`. `Salud.gs`: `auditarRealtime()`, `alertasRealtimeDiaria()` (correo solo con alertas), umbrales Spark configurables y trigger diario. `src/sw.js` sube a **gn-encuestas-v1027** y sirve `js/config.js` red primero para el apagado de emergencia. Runbook en [`docs/RTDB_OPERACION.md`](RTDB_OPERACION.md); nota de cambio en [`docs/cambios/2026-12-20-realtime-fase3-4.md`](cambios/2026-12-20-realtime-fase3-4.md). Estado 2026-12-21: frontend y reglas `presence` en producción; pendientes operativos: subir `Salud.gs` e instalar el trigger diario, medir ejecuciones/día tras 7 días y revisar la cola.
>
> **Actualizado 2026-12-20 (Parte II · Fase 2 desplegada y verificada: suscripción del frontend a RTDB).** Nuevo `src/js/realtime.js`: carga diferida del SDK de Database tras el login, escucha `/events/{uid}`, ignora avisos propios, agrupa por dominio y refresca solo la lista visible con `_refrescarListaVisible` (sin pisar formularios/modales; pestaña oculta y otros dominios sin repintar). Aviso discreto si se cae RTDB y el sondeo sigue de red. Interruptor `CONFIG.realtime.habilitado` (`REALTIME_ENABLED`), `FIREBASE_DATABASE_URL` en gen-config y workflow, CSP con `*.firebasedatabase.app`, `CACHE_NAME` **gn-encuestas-v1024**, SW precachea `realtime.js`. Tests nuevos `tests/realtime-fase2.test.js` (27) y 7 tests de caché actualizados; `npm test` 2606 (2600 pass, 6 skip, 0 fail), dirigidos 324/324, lint OK y `auditar:local` 138 vistas / 0 avisos. Desplegado en `main` (commit `5351a1d`; Deploy y Auditoría local en verde) y verificado en producción con login real: `Realtime` activo, conectado y suscrito a `events/{uid}`, 0 errores de consola. Ver [`docs/cambios/2026-12-20-realtime-fase2.md`](cambios/2026-12-20-realtime-fase2.md).
>
> **Actualizado 2026-12-20 (Parte II · Fase 1 desplegada: bus de eventos RTDB).** Base Realtime Database creada en Bélgica (`europe-west1`), reglas publicadas, `RTDB_URL`/`RTDB_SECRET` creadas en Propiedades del script y trigger `reintentarEventosRealtime` cada 5 min instalado. Backend desplegado **v369** (13 módulos). Verificado: `health` y smoke de roles en verde contra v369, reglas RTDB (401 sin credenciales, 200 con secreto), 16/16 tests locales y lint OK. Falta la Fase 2 (suscripción del frontend). Ver [`docs/cambios/2026-12-20-realtime-fase1.md`](cambios/2026-12-20-realtime-fase1.md).
>
> **Actualizado 2026-12-20 (Roles configurables y superadmin · cierre Parte 1).** Usuarios y roles permite definir por rol qué pantallas se ven y qué acciones CRUD se permiten (matriz módulo × ver/crear/editar/eliminar), con roles personalizados y rol base para el inicio. Administración es inmutable; los endpoints de usuarios/roles y los sensibles siguen siendo solo admin. Una matriz guardada no abre módulos de sistema ni escrituras solo-admin, valida las acciones por endpoint (`crear`/`editar`/`eliminar`/upsert) y solo da push a roles con escritura. Nuevo rol protegido `superadmin` (acceso total, inmutable y distinto de `admin`) asignado a `nebakadopciones@gmail.com`, `granado92@gmail.com` y `aetxabeguren@gmail.com`; el backend y el front lo tratan como administración. Backend desplegado **v368**, caché `gn-encuestas-v1023`. Verificación: `npm test` 2563 tests (2557 pass, 6 skip, 0 fail), lint OK y auditoría UI local 138 vistas / 6 roles / 0 avisos.

> **Actualizado 2026-12-20 (Parte I · cerrada).** Estado real hoy: `CACHE_NAME` `gn-encuestas-v1023`, Apps Script **v369** en el despliegue activo. Parte 1 cerrada tras revisar las 46 pantallas en escritorio/tablet/móvil y los 6 roles (5 base + superadmin), corregir los 15 tests obsoletos de la suite y desplegar frontend y backend. Implementado: C01, C02, C03, C04, C05 (web.js y módulos PDF bajo demanda; ~506 KB fuera del arranque), C06 (propiedades + hashes + verificación; falta prueba real en sandbox), C07 (cliente y servidor: filtros por acción/fecha/texto y retención con `auditoriaAplicarRetencion`; trigger semanal instalado el 2026-12-20, lunes 03:00), C08, C09 (caché de identidad 60 s solo en lecturas GET; el rol se resuelve siempre), C10 (backend + UI paginación), C11 (riesgo documentado: se mantiene `?token=` con `no-referrer`, CSP con `style-src 'unsafe-inline'` y SDK fijado a 10.12.0; `Authorization` queda opt-in), C12, C13 (registro mínimo de errores de cliente sin datos personales), C14 (axe-core), C15 (lint), C16 (docs), C17 (pruebas de foco/filtros y auditoría local móvil, 138 vistas / 0 avisos), C18 (SW unificado y estilos en línea migrados en las pantallas tocadas). Plan único en [`PLAN_MEJORAS_APP.md`](PLAN_MEJORAS_APP.md).
>
> **Actualizado 2026-12-20 (Eventos de voluntariado fluidos).** La ficha del evento se actualiza en el sitio: asistencia y cancelación se aplican de forma optimista, se conservan pestaña, scroll y foco, y no se recargan listas ni aparece «Cargando evento…». El listado pinta desde caché y se refresca en segundo plano; el editor abre con la copia en memoria. Ver la nota de cambio [`docs/cambios/2026-12-20-eventos-voluntariado-fluidos.md`](cambios/2026-12-20-eventos-voluntariado-fluidos.md).
>
> **Actualizado 2026-12-20 (Restauración de backup desactivada).** El botón «Probar restauración», su lógica en el frontend y el endpoint/lógica del backend quedan comentados: restaurar desde Drive cambia los IDs de hojas y archivos que referencian `Config.gs` y las filas. Ver [`docs/cambios/2026-12-20-restauracion-backup-desactivada.md`](cambios/2026-12-20-restauracion-backup-desactivada.md).
>
> **Actualizado 2026-12-20 (Reportes sin actividad).** «Reportes y actividad» pasa a llamarse «Reportes». Se quitan el bloque «Registro de actividad», la tarjeta «Mantenimiento» (descartar solicitudes de 2025) y la pantalla oculta `#actividad`. El registro de actividad queda solo en el Visor de auditoría; el inicio mantiene «Actividad reciente» para administración y enlaza a auditoría. Caché `gn-encuestas-v1016`.
>
> Este documento unifica los planes de `docs/`. El detalle y la evidencia viven en `memory.md` y en `.internal-docs/` (no versionado).

## Cómo leer este documento

- ✅ Hecho / desplegado o verificado
- 🟡 Hecho en local o parcialmente hecho
- ⏳ Pendiente
- ⚠️ Requiere acción manual, decisión o ventana controlada
- 🔴 Imprescindible para cerrar o usar lo ya desplegado

## Resumen ejecutivo

| Área | Estado | Qué falta |
|---|---|---|
| UI/UX (plan 2026-12-15) | ✅ Completado (Fases 0–5) | Nada. Backlog B3/B4 aparte. |
| Publicaciones (P0–P7 / Fase A) | ✅ Cerrada y desplegada (2026-12-17) | Solo el cierre formal de P6 (Fase B). |
| Publicaciones · «Generar datos» | ✅ Modal para elegir ficha o descripción extra (v986, backend 330) | Nada. |
| Publicaciones · fecha editorial | ✅ Fecha propia opcional para recuerdos y prensa (v987, backend 331) | Nada. |
| Web pública (`main`) — Historias | ✅ Desplegada en `main` (`bf9acaf`) | 🔴 Confirmación formal del checklist de Fase B y desplegable «Historias» en el menú (fuera de este repo). |
| Avisos push B1/B2/B5 | ✅ B1/B2; 🟡 B5 | 🔴 Probar «Abrir» en notificación en un Android/Chrome real. |
| Backlog UI/UX B3/B4 | ✅ B3 desplegado y revisado; B4 retirado | Nada de B3. B4 se retiró por decisión del equipo (avisaba a quien hacía la acción). |
| Backend Apps Script | ✅ 13 módulos, versión **382** activa (2026-12-22; los despliegues del panel y del canal de publicaciones van por v382) | Trigger semanal de retención y trigger `reintentarEventosRealtime` (cada 5 min) instalados y visibles en Activadores; resto de triggers revisados. Pendiente operativo Fase 4: subir `Salud.gs` e instalar el trigger diario `alertasRealtimeDiaria`. |
| Roles configurables y superadmin | ✅ Desplegado (backend v368, frontend v1023) | Nada de código; roles personalizados verificados en local y rol superadmin protegido. |
| Plan de mejoras · Parte I | ✅ Cerrada: C01–C18 implementados y desplegados (backend v368, caché v1023) | Solo quedan verificaciones operativas: prueba real de restauración en sandbox (pospuesta por decisión del equipo y restauración comentada) y credenciales de prueba fuera del repo. |
| Plan de mejoras · Parte II (tiempo real) | ✅ Fases 1–4 desplegadas: backend v369, frontend v1024 → v1028/v1029 (caché actual v1037) | Fase 1: RTDB, reglas, fan-out por uid y trigger cada 5 min. Fase 2: suscripción del frontend verificada en producción. Fases 3 y 4: poll 60/120 s con RTDB conectada, presencia, monitorización con alerta por correo, apagado de emergencia y runbook. Pendientes operativos: desplegar `Salud.gs` y frontend, publicar reglas `presence`, instalar trigger diario, medir ejecuciones/día y revisar la cola tras 7 días. Ver [`docs/cambios/2026-12-20-realtime-fase1.md`](cambios/2026-12-20-realtime-fase1.md), [`docs/cambios/2026-12-20-realtime-fase2.md`](cambios/2026-12-20-realtime-fase2.md), [`docs/cambios/2026-12-20-realtime-fase3-4.md`](cambios/2026-12-20-realtime-fase3-4.md) y [`docs/RTDB_OPERACION.md`](RTDB_OPERACION.md). |
| Copias de seguridad | ✅ Un solo ZIP al descargar todo y eliminar con confirmación (v984, backend 329) | Nada. |
| Backup semanal y Excel completo | ✅ Trigger semanal lunes 00:00 (Europe/Madrid) instalado y verificado el 2026-12-26 (backend **v395**); retención de 6 días tras cada backup semanal | Primera ejecución automática el lunes; comprobar que el trigger sigue activo tras nuevos despliegues (endpoint `backup-trigger-estado`). |
| Revisión adopciones Ayuntamiento de Irun | ✅ Desplegada (`516a859`, `v969`) | Pulsar «Revisar ahora» tras la última versión desplegada (backend **v369**). Solo genera informe; no toca animales. |
| Planes internos (`.internal-docs/PLAN_*.md`) | 🟡 Núcleos desplegados | Solo verificaciones y mejoras no bloqueantes (ver tabla inferior). |

## Imprescindibles (lo que sí hay que cerrar)

Ningún plan de código bloquea el uso actual del panel. Lo imprescindible es cerrar estas verificaciones o entregas:

1. 🔴 **Fase B / P6 — cierre formal en `main`:** confirmar el checklist de [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md) y añadir el desplegable «Historias» al menú. Motivo: `main` es un proyecto externo y no se puede tocar desde este repo; depende de su responsable.
2. 🔴 **Fase C / B5 — botón «Abrir» en notificación push:** probar en un Android/Chrome real con suscripción activa. Motivo: hace falta un móvil físico; no se puede comprobar desde este entorno.
3. 🔴 **Firma online de contrato:** probar una firma con token válido de principio a fin. Motivo: requiere autorización para crear un contrato y enviar el correo; no se han tocado datos reales. Sin esta prueba, el flujo solo está validado con API simulada y con un token inválido.
4. 🔴 **QR con cámara real:** probar el escáner con la cámara de un móvil real antes de usarlo en un evento. Motivo: la automatización del navegador no tiene permiso de cámara; el flujo equivalente se validó con entrada manual del código.

Verificaciones operativas recomendadas (no bloquean el código):

- Comprobar los activadores de Apps Script y pulsar «Revisar ahora» de Irun tras subir la última versión (backend **v369**). La API de Apps Script no lista los activadores y «Revisar ahora» regenera el informe guardado.
- Gate P0 de contrato: el informe de columnas ya existe (`P0-14` resuelto). `P0-07` («Caso externo») queda como PASS condicionado por decisión del equipo hasta que exista el dominio propio de `main`.

## No imprescindibles (mejoras o decisiones abiertas)

- E2E con guardado real de HTML completo y comprobación de la ficha pública: el núcleo, el saneado y la vista previa están desplegados. Motivo: exige crear y limpiar una publicación de prueba en producción.
- Metadatos de recorte en media (`source`, `sourceUrl`, `crop`), cola de subida y vídeos de 30 MB: el gestor visual de tarjetas, el recorte y los vídeos por enlace o archivo (15 MB) ya funcionan. Motivo: mejora no priorizada.
- Inscripción con plazas por bloque en eventos (`sessions[].capacity` ligado a la inscripción): las sesiones y la asistencia por sesión ya funcionan. Motivo: no se ha pedido.
- Contrato de acogida por correo: el panel lo imprime/descarga y el backend lo rechaza con un aviso claro. Motivo: faltan modelo, asunto y plantilla; es una decisión pendiente.
- Prueba con impresora física y numeración de páginas: ahora no se numera (decisión D-C17, opción a). Motivo: la prueba necesita impresora real y la numeración exige cambiar de motor PDF o pie manual.
- Decisiones abiertas D7 (autor/contacto), H-7 (orden de publicaciones en la UI), H-4 (importar desde ficha/refresco manual) y H-5 (aviso de publicación desactualizada). Motivo: son decisiones de producto de baja prioridad.
- Plan de seguridad: ~84–85 % estimado, que era el objetivo. Queda configuración externa opcional o periódica: MFA/App Check, dominios y umbrales de reCAPTCHA, rotación del token y registrar pruebas por rol. Motivo: se configura en Firebase/consolas externas o es mantenimiento periódico.
- Traslado a `main`: dominio propio, Search Console, sitemap en raíz, formularios y reCAPTCHA v2 en la web externa. Motivo: pertenece al proyecto externo; el traslado de dominio está aplazado a propósito.
- `PLAN_MEJORAS_FUTURAS.md`: ideas como modo oscuro. Motivo: es una lista de ideas y limitaciones, no un plan aprobado.

## Fases de ejecución

Objetivo: cerrar lo pendiente con el menor riesgo, sin tocar datos reales y sin tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.

### Fase A — Cierre técnico de publicaciones (frontend, este repo)

**Estado:** ✅ completada y desplegada (2026-12-17)

Revisión móvil/accesibilidad de P7 y `npm run auditar:ui` en verde. Correcciones de desborde, estado sucio/ESC en formularios editoriales, contraste y dianas táctiles del visor público. Pruebas versionadas en verde y deploy automático desde `59c48a4`. Caché actual en producción: `gn-encuestas-v984`.

### Fase B — Entrega externa de la web pública (coordinación, fuera de este repo)

**Estado:** 🟡 desplegada; falta el cierre formal

**Handoff:** [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md) (contrato de `type`, rutas, endpoints, payload y checklist de aceptación).

Pasos:
1. No modificar `C:\Users\JonEg\Documents\proyectos\main` desde aquí.
2. Pedir al responsable de `main` la confirmación del checklist de aceptación (incluido que el render usa `type` explícito).
3. Añadir el desplegable «Historias» al menú superior.
4. Criterio de cierre: checklist confirmado y sin regresiones en animales, acogidas y voluntariado.

**Estado verificado en producción (2026-12-18):** `www.gruponebak.net` sirve `/historias/` con 5 tarjetas (Eventos 1, Recuerdos 0, Finales felices 0, Otras historias 0, Prensa 1) y subpáginas `/historias/eventos/`, `/historias/recuerdos/`, `/historias/finales-felices/`, `/historias/otras-historias/` y `/historias/prensa/` (entrevista Cadena SER). Las fichas canónicas siguen en `/publicaciones/<slug>.html` y `/post/?slug=...`; `/eventos/<slug>` y `/historias/<slug>` dan 404. El menú superior solo muestra «Historias» (sin desplegable).

### Fase C — Verificación manual de notificación (dispositivo real)

**Estado:** ⚠️ pendiente manual (🔴 imprescindible)

**Qué incluye:** B5, botón «Abrir» en la notificación.

Pasos:
1. Usar un Android/Chrome real con una suscripción push activa del panel.
2. Disparar una notificación de prueba (flujo ya existente / plantilla de prueba) desde entorno autorizado.
3. Comprobar que aparece la acción «Abrir» y que abre la URL prevista.
4. Criterio de cierre: confirmación manual registrada en este documento/`memory.md`.

### Fase D — Backlog de producto

**Estado:** ✅ B3 desplegado y revisado; B4 retirado; backend activo en **v376** (2026-12-21)

- **B3** (búsqueda global y atajos): busca en animales, familias, adopciones, acogidas, voluntariado, socios y solicitudes ya cargadas, con índice en memoria, `Ctrl/Cmd+K`, flechas/Enter/Esc y deep links `#ruta?id=...`. Revisado en escritorio/tablet/móvil (18/12/2026).
- **B4** (avisos push): los cuatro avisos de cupo, evento cerrado y aprobación/rechazo de voluntariado se retiraron el 18/12/2026 porque avisaban al mismo equipo que hacía la acción. Se conserva la lógica de eventos, cupo y validaciones.
- **Backend:** hoy hay 13 módulos en Apps Script (lista de §5). Versión activa: **v382** (2026-12-22) en la implementación del panel y en el despliegue del canal de publicaciones (incluye `recuerdo_tipo`/`recuerdoTipo` en recuerdos). Queda verificar triggers y «Revisar ahora» de Irun.

## 1. Plan UI/UX 2026-12-15 — COMPLETADO

| Fase / punto | Estado | Nota |
|---|---:|---|
| Fase 0 — línea base y arnés local | ✅ | `npm run auditar:local`, 117 vistas / 5 roles / 0 avisos (19/12/2026). |
| Fase 1 — UI/UX bajo riesgo | ✅ | A-01/A-02, vacíos con CTA, frescura, stepper móvil, deshacer estado, borradores por cuenta. |
| Fase 2 — rendimiento percibido / refresco | ✅ | Refresco por vista, arranque diferido, sin doble render, sync pausado al guardar, web lazy por pestaña, overlay solo destructivo/subidas, carga por bloques, presupuestos, preconnect/defer. |
| Fase 3.2 — deep-links `#ruta?id=...` | ✅ | `3e1a895`. |
| Fase 3.1 — plantillas push accionables + tags | ✅ | Backend versión 285. |
| Fase 3.3 — 3 alertas push prioritarias | ✅ | Nuevos casos adopción/acogida, contrato firmado/devuelto, recordatorio evento 24 h. |
| Fase 3.4 — log/resumen envíos + limpieza tokens | ✅ | Hoja `Log`, límite 4 min, limpieza 90 días. |
| 15b — salud de avisos push en panel | ✅ | `#push` solo admin. |
| Fase 3.5 — prueba push con 1 token | ✅ | Verificada con ZZ TEST. |
| Fase 4.4 — aviso DNI duplicado | ✅ | Bloquea aprobación duplicada; probado en prod con ZZ TEST. |
| Fase 4.6 — validaciones formularios | ✅ | Email/teléfono/fechas/duplicados; probado en prod con ZZ TEST. |
| Fase 4.5 — quitar de todas las sesiones de evento | ✅ | Probado en prod con ZZ TEST. |
| Fase 4.1 — desplegar módulo de voluntariado | ✅ | Verificado asistió→cancelado. Integrado en los 9 módulos. |
| Fase 4.2 — campos faltantes Google Form voluntariado | ✅ | Descartada por decisión del usuario (16/12/2026). |
| Fase 4.3 — reparación fichas antiguas | ✅ | Simulación en prod: 0 reparables; no aplicada. |
| Fase 5 — verificación final en producción | ✅ | `auditar:ui` 44 comprobaciones en verde; pruebas ZZ TEST en verde. |
| Revisión UI/UX general (18/12/2026) | ✅ | 114 vistas / 0 avisos; tres rondas de correcciones (v970–v972). |
| Revisión formularios/modales (18/12/2026) | ✅ | 41 formularios/modales en 3 anchos, 123 comprobaciones. |
| Copias de seguridad (18/12/2026) | ✅ | Un solo ZIP al descargar todo, eliminar con confirmación, carpeta por copia. `npm test` 2377/2377; `auditar:local` 117 vistas / 0 avisos; verificado en producción (v984, backend 329). |

## 2. Plan de publicaciones — FASE A CERRADA (P6 pendiente de cierre formal)

| Fase | Estado | Nota |
|---|---:|---|
| P0 — contrato y decisiones | ✅ | Tipos/rutas/estados/SEO/compatibilidad cerrados. |
| P1 — backend/API + migración `historia → recuerdo` | ✅ | Migración no aplicada: no había historias reales. |
| P2 — gestor web (pestañas Recuerdos/Eventos/Finales felices) | ✅ | Implementado y desplegado. |
| P3 — formulario Eventos simplificado | ✅ | Campos esenciales visibles; avanzado opcional. |
| P4 — SEO automático | ✅ | Metas generadas; edición manual solo en avanzado. |
| P5 — visor público y prerender | ✅ | Evento/recuerdo con ficha; final feliz solo galería. |
| P6 — entrega externa para `main` | 🟡 | `main` ya tiene las categorías de Historias (`bf9acaf`). 🔴 Falta la confirmación formal del checklist en `docs/ENTREGA_WEB_MAIN.md` y el desplegable del menú. No tocar repo externo desde aquí. |
| P7 — QA y cierre | ✅ | QA funcional ZZ TEST, revisión móvil/accesibilidad y `auditar:ui` en verde. |

## 3. Backlog UI/UX / avisos

| ID | Estado | Nota |
|---|---:|---|
| B1 — aviso push documento voluntariado pendiente de validar | ✅ | Plantilla probada 3/3. |
| B2 — aviso push deploy web fallido | ✅ | Plantilla probada 3/3. No vigila fin de workflow GitHub. |
| B5 — acción «Abrir» en notificación | 🟡 | Código desplegado. 🔴 Falta prueba manual en Android/Chrome real. |
| B3 — búsqueda global y atajos de teclado | ✅ | Implementado, desplegado y revisado visualmente (18/12/2026). |
| B4 — cupo bajo/evento cerrado y aprobación/rechazo voluntariado | ✅ | Retirado el 18/12/2026 por decisión del equipo. Se conserva la lógica de eventos y validaciones. |

## 4. Planes internos (`.internal-docs/`)

| Plan | Estado | Pendiente no bloqueante / motivo |
|---|---|---|
| `PLAN_UX_MODAL_PUBLICACIONES.md` | ✅ Completo | Nada. Secciones, estado por sección, vista previa aislada, cierre con cambios y modo «Todo». |
| `PLAN_EVENTOS_VOLUNTARIADO.md` | ✅ Fases 1–4 | Inscripción con plazas por bloque (`sessions[].capacity` ligado a la inscripción) y capturas de la fase F. Motivo: no pedido; sesiones y asistencia ya funcionan. |
| Sesiones + asistencia por QR (Fase E) | 🟡 | 🔴 Probar la cámara en un móvil real. Motivo: sin permiso de cámara en la automatización; se validó con entrada manual. |
| `PLAN_HTML_PUBLICACIONES.md` | 🟡 Núcleo, validación y vista previa | E2E de guardado real y comprobación en ficha pública. Motivo: exige crear y limpiar una publicación de prueba en producción. No bloqueante. |
| `PLAN_MEDIA_WEB.md` | 🟡 Gestor visual hecho | Metadatos de recorte (`source`, `sourceUrl`, `crop`), cola de subida, vídeos de 30 MB y miniaturas de vídeo. Motivo: mejoras no priorizadas. |
| `PLAN_CONTRATO_ADOPCION_ONLINE.md` | 🟡 Desplegado; falta prueba real | 🔴 Firma con token válido. Motivo: requiere autorización para crear contrato y enviar correo real. Notificaciones push (fase D) opcionales no hechas. |
| Contratos (adopción y acogida, `PENDIENTES.md` §5) | 🟡 | Prueba con impresora real, decisión de numeración de páginas, envío del contrato de acogida por correo (hoy se imprime y el backend lo rechaza con aviso) y repetir verificación tras cambios. Motivo: prueba física o decisión pendiente. |
| Decisiones abiertas (`PENDIENTES.md` §6) | ⏳ | D7 autor/contacto, H-7 orden en UI, H-4 importar desde ficha/refresco manual, H-5 aviso de publicación desactualizada. Motivo: decisiones de producto de baja prioridad. |
| `PLAN_MEJORAS_FUTURAS.md` | ⏳ No iniciado | Ideas (modo oscuro, etc.). Motivo: no es un plan aprobado; no implementar sin decidir fase. |

## 5. Reglas operativas (no olvidar)

- No subir secretos: `.env`, `src/js/config.js` y el backend local no se versionan (salvo lógica sin secretos como `SyncComun.gs` y `Mantenimiento.gs` si ya estaban versionados; revisar `.gitignore`).
- Backend Apps Script: 13 módulos (`Code`, `Config`, `Acceso`, `SyncComun`, `Voluntariado`, `Push`, `WebPublicaciones`, `Irun`, `Mantenimiento`, `ConsultasWeb`, `Milanuncios`, `Salud`, `Realtime`). Se sube con la API de Apps Script o manualmente y se crea versión nueva del Web App. Versión activa: **382**.
- **Tiempo real (RTDB):** base `https://grupo-nebak-default-rtdb.europe-west1.firebasedatabase.app` (Bélgica, Spark); reglas en `docs/RTDB_REGLAS.json` publicadas (incluidas las de `presence`); `RTDB_URL` y `RTDB_SECRET` en Propiedades del script; trigger `reintentarEventosRealtime` cada 5 min. Solo backend escribe `events`; cada usuario solo lee `events/{su uid}` y escribe su nodo `presence/{uid}/…`. Fases 1–4 en producción: suscripción a `events/{uid}`, refresco por dominio, aviso offline, interruptor `CONFIG.realtime.habilitado`, poll 60/120 s con RTDB conectada y apagado de emergencia en `docs/RTDB_OPERACION.md`. Pendientes operativos: subir `Salud.gs`, instalar el trigger diario, medir ejecuciones/día y revisar la cola tras 7 días.
- **Backup semanal:** trigger semanal lunes 00:00 (Europe/Madrid) `crearBackupNocturno` instalado y verificado el 26/12/2026 (backend v395). Al terminar el backup semanal se borran los backups creados en los 6 días anteriores (`BACKUP_DIAS_RETENCION = 6`); otro día el handler no hace nada. Reinstalar con `backup-trigger-instalar` (admin) o `instalarTriggerBackupNocturno()`; consultar con `backup-trigger-estado`; desinstalar con `desinstalarTriggerBackupNocturno`.
- **Revisión adopciones Irun:** activador diario a las 08:00 (`instalarTriggerAdopcionesIrun`); `revisarAdopcionesIrun` guarda solo un informe en propiedades (sin tocar hojas ni animales). Desinstalar con `desinstalarTriggerAdopcionesIrun`.
- Frontend: `git push` a `main` despliega tras CI; si cambia JS/CSS, subir `CACHE_NAME`.
- Datos de prueba: usar `ZZ TEST <TS>`, limpiar y no tocar datos reales.
- No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.
- Fase 4.3 (reparación fichas antiguas): ya simulada con 0 cambios; **nunca aplicar sin copia previa y ventana controlada**.

## 6. Referencia clave (compacta)

- **Publicaciones contrato (cerrado P0):** tipos `animal`, `animal_grupo`, `evento`, `recuerdo`, `final_feliz`, `voluntario_evento` (interno). `historia` legado = `recuerdo` (solo lectura, no crear nuevas). Estados: borrador/privado/publicado/oculto/retirado.
- **Entrega externa (P6, Fase B):** la web externa debe usar `type` explícito (`evento|recuerdo|final_feliz|animal|animal_grupo`), no inferir por título/categoría. `final_feliz` sin `slug/url/canonical` y no pedir `publicacion?slug=`. Contrato completo en `docs/ENTREGA_WEB_MAIN.md`. **No tocar `main` desde este repo.**
- **Gate P0 y columnas:** `test-results/columnas.json` generado el 18/12/2026 con `ok: true` (`WebPublicaciones` y `Animales` completas). `P0-07` («Caso externo») sigue como PASS condicionado por decisión del equipo hasta que exista dominio propio de `main`.
- **Copias de seguridad:** cada copia en su carpeta; descarga unida en un solo ZIP con carpetas y archivos; eliminar con confirmación y solo admin; endpoint `backup-eliminar` (introducido en la versión 329). Activador semanal gestionado por endpoints admin `backup-trigger-estado` y `backup-trigger-instalar` (versión 395).
- **Despliegue:** frontend por push a `main` (CI). Backend manual a Apps Script + versión nueva del Web App. Datos de prueba siempre `ZZ TEST <TS>` y limpiar.

## 7. Detalle y evidencia

- [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md): handoff de la Fase B (contrato del canal y checklist de aceptación en `main`).
- [`memory.md`](../memory.md): registro único de lo entregado y verificado.
- `.internal-docs/` (no versionado): `PENDIENTES.md` (trabajo pendiente y detalle histórico), `PLAN_UNIFICADO.md` (estado por plan), planes individuales `PLAN_*.md`, `GESTOR_WEB_PLAN_Y_ENDPOINTS.md` (contrato del canal y del gestor) y `DEPLOY_GS.md` (runbook de despliegue y rollback).

## 8. Nota de mantenimiento

Cuando se complete un punto pendiente:
1. Actualizar este archivo (estado y orden).
2. Actualizar `memory.md` si hubo cambio real desplegado/verificado.
3. Si cambia JS/CSS, subir `CACHE_NAME` en `src/sw.js`.
