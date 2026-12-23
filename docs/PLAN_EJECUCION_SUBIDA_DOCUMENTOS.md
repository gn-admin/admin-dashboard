# Plan de ejecución por fases — subida de documentos y archivos grandes

> **Estado:** fases 0–4 ejecutadas y desplegadas el 2026-12-23 (backend v390, frontend `gn-encuestas-v1065`). Fase 5 (opcional) no iniciada. Resultados en la sección 8.
> **Fecha:** 2026-12-23.
> **Base:** [`docs/PLAN_LIMITES_SUBIDA_Y_AUDITORIA.md`](PLAN_LIMITES_SUBIDA_Y_AUDITORIA.md) (auditoría de límites y PoC de CORS).
> **Objetivo:** quitar el cuello de botella de la subida por base64 a través de Apps Script y permitir documentos grandes (hasta 100 MB) con progreso real, reanudación y validación, sin romper permisos, privacidad ni flujos actuales.

## 1. Diagnóstico actual

Hoy todos los archivos viajan como base64 dentro de un JSON a Apps Script. Eso impone un techo bajo y límites distintos según el punto de subida.

| Punto | Dónde | Límite real actual | Observaciones |
|---|---|---|---|
| Documentos de animal (`Cartilla`, `Vacunas`, `Analitica`, `Otro`) | `API.uploadDocumento` (`src/js/api.js`) + `_documentosPrepararSubida` (`src/js/dashboard.js`) | PDF sin límite en frontend; imágenes 10 MB en frontend; backend `MAX_UPLOAD_BYTES` (5 MB en local; 25 MB en producción) | El límite útil es el del backend. El frontend deja pasar PDF grandes que el backend rechaza. |
| Factura de gasto | `_subirFichero` → `API.uploadDocumento` | Igual que documentos de animal | Se guarda privada y se abre por `documento-archivo`. |
| Galería de animal y entrega | `API.uploadDocumento` con tipo `galeria-*` / `entrega` | 5 MB en frontend; backend `MAX_UPLOAD_BYTES` | Fotos y vídeos comparten el mismo flujo base64. |
| Contrato PDF firmado | `API.uploadContratoPdf` → `upload-contrato-pdf` | Sin límite en frontend; backend `MAX_CONTRATO_PDF_BYTES` (10 MB por defecto; 25 MB en producción) | Privado en `Contratos/`. El texto de ayuda dice 10 MB. |
| Documento de voluntariado desde gestor | `API.subirDocumentoVoluntarioGestor` → `voluntarios-subir-documento-gestor` | PDF sin límite en frontend; no PDF 5 MB; backend `MAX_UPLOAD_BYTES` | El documento anterior se archiva al sustituir. |
| Documento público de voluntariado | `alta-voluntariado-subir-documento` (flujo público en `main`) | Backend `MAX_UPLOAD_BYTES` | Proyecto externo: no se toca desde este repo; se coordina más adelante. |
| Carnet | `API.enviarCarnetVoluntario` → `voluntarios-enviar-carnet` | 5 MB (PNG generado en canvas) | No necesita subida resumible. |
| Documentos web | `Web.subirMediaWeb` → `web-media-subir` | Frontend sin límite para `documento`; backend `WEB_MEDIA_TIPOS.documento.maxBytes` = 10 MB | Documentos privados; imágenes y vídeos compartidos. |
| Portada / galería web | `Web.subirMediaWeb` | Frontend 10 MB; backend 5 MB | Hay desajuste: el backend corta a 5 MB. |
| Vídeo web | `Web.subirMediaWeb` | Frontend y backend 15 MB | Fase opcional posterior. |
| Abrir documento privado | `GET documento-archivo` (`handleDocumentoArchivo` en `apps-script/Code.gs`) | Sin troceado: devuelve todo el archivo en base64 en una respuesta | Un documento de decenas de MB puede agotar tiempo o tamaño de respuesta. |

Límites comunes que afectan a todo:

- Petición a Apps Script: ~50 MB; ejecución máxima: 6 min.
- Base64: +33 % de tamaño; el JSON completo se construye en memoria en el navegador y en el servidor.
- Timeouts de `API._fetch`: 20 s lectura, 45 s escritura; las escrituras no se reintentan.
- Progreso actual: solo por archivo completado, no por bytes; no hay pausa, reanudación ni reintento por trozo.
- Un fallo entre la subida a Drive y el guardado de la fila deja un archivo huérfano.
- No se valida hash ni tamaño real del archivo guardado.
- Hay mensajes hardcodeados a «5 MB» aunque el máximo configurado sea otro (p. ej. firma de contrato).
- `src/index.html` ya permite `https://www.googleapis.com` en `connect-src`; `src/sw.js` deja pasar POST/PUT sin cachear. Hay que verificar CORS y no romper el service worker.

Lo que ya está bien y se debe conservar:

- Autorización por rol y token en cada endpoint.
- Selección de carpeta en servidor (nunca la elige el cliente).
- Documentos y facturas privados; solo se comparten imágenes y vídeos cuando corresponde.
- Filas, columnas y flujos de guardado actuales (`documentos`, `gastos`, `contratos`, `voluntarios`, `web-publicaciones`).
- Auditoría de escrituras (`_audit`) sin guardar el cuerpo del archivo.
- Datos de prueba solo `ZZ TEST`, con limpieza posterior.

## 2. Arquitectura propuesta

Subida resumible directa a Google Drive:

1. El navegador pide una sesión con `POST upload-sesion` (token y rol por query, como el resto).
2. Apps Script valida rol, tipo, tamaño y referencia; elige la carpeta final; crea una sesión resumible con la API de Drive y devuelve solo la URL de sesión y un `uploadId`. El token OAuth de la cuenta del despliegue nunca sale del servidor.
3. El navegador envía el archivo en trozos de 5 MB (`PUT` a la URL de sesión con `Content-Range`). Drive devuelve 308 con el rango aceptado y 200/201 al terminar. El archivo se sube en una carpeta temporal `_Subidas`.
4. `POST upload-finalizar` comprueba tamaño, MIME real y checksum, mueve el archivo a su carpeta final, aplica la política de compartido (privado por defecto) y devuelve los mismos datos que el endpoint actual (`fileId`, `nombre`, `compartido`, enlaces).
5. El flujo actual guarda la fila como siempre. Si la fila falla, la UI ofrece «Reintentar guardado» sin volver a subir; si el usuario cancela, llama a `upload-cancelar` para mandar el archivo a la papelera.
6. Una limpieza periódica manda a la papelera lo que quede en `_Subidas` con más de 24 h.

Decisiones de diseño:

- **Feature flag** `SUBIDA_DIRECTA_DRIVE` (apagada por defecto). Mientras esté apagada se usa el flujo base64 actual; los endpoints antiguos se conservan durante toda la migración para poder volver atrás.
- **Límites centralizados** en `CONFIG` (frontend por `scripts/gen-config.js` y backend por `Config.gs`): máximo de documento, imagen, vídeo y contrato; los textos de ayuda y los errores se generan desde ahí.
- **Ubicación fija de la subida:** la decide el servidor a partir del destino y la referencia (`animal_id`, `gasto`, `contrato`, `voluntario_id`, `publicacion_id`), igual que hoy.
- **Sin cambios de esquema:** se siguen usando `file_id`/`url` y las mismas filas. Los metadatos nuevos (tamaño, checksum, `uploadId`) viven en la sesión y en la auditoría; si hace falta persistir tamaño, será una columna aditiva y opcional.
- **Privacidad:** los documentos siguen privados; no se usa `setSharing` en documentos, facturas, contratos ni voluntariado. Solo imágenes/vídeos de galería y web se comparten como hoy.
- **CORS y PoC primero:** si Google Drive no permite el `PUT` directo desde el origen del panel con los encabezados necesarios, no se implementa el resto; se evalúa OAuth por usuario o proxy externo, sin exponer tokens.

## 3. Fases

### Fase 0 — Línea base y PoC de CORS (0,5–1 día)

**Objetivo:** confirmar que la arquitectura es viable antes de tocar flujos reales.

1. Medir con archivos sintéticos el comportamiento actual: 5, 10, 25 y 50 MB en subida y en `documento-archivo` (descarga). Anotar tiempos, errores y límites exactos de producción.
2. PoC aislado (sin datos reales):
   - Endpoint temporal que cree una sesión resumible en una carpeta de prueba de Drive.
   - Página local servida en el origen del panel (localhost y, si se puede, GitHub Pages) que suba un PDF sintético de 50–100 MB en trozos de 5 MB con progreso.
   - Probar preflight CORS, `Content-Range`, respuestas 308/200, reanudación tras cortar la red a mitad y borrado final del archivo de prueba.
   - Probar también una descarga por trozos con `documento-archivo` (o medir el límite real de respuesta) para decidir cómo abrir documentos grandes.
3. Documentar resultado y decisión en `docs/cambios/`. Criterio de salida: PoC verde o alternativa decidida.

**Riesgos a vigilar:** cabeceras CORS no permitidas, expiración de la URL de sesión, tamaño de memoria de GAS al descargar, cuota de Drive.

### Fase 1 — Base reutilizable de subida directa (2–3 días)

**Objetivo:** piezas comunes probadas, sin cambiar pantallas todavía.

**Backend (`apps-script/`):**
- Nuevo módulo `SubidasDrive.gs` (o sección equivalente en `Code.gs`, según el runbook de despliegue) con:
  - `upload-sesion`: valida rol con la misma matriz que el endpoint actual, valida destino/MIME/tamaño, resuelve carpeta, crea sesión y guarda la sesión pendiente en `CacheService` con caducidad (usuario, destino, referencia, carpeta temporal, tamaño y MIME esperados). Devuelve `uploadId`, URL de sesión y tamaño de trozo; no devuelve el token OAuth.
  - `upload-finalizar`: valida que el archivo está en `_Subidas`, comprueba tamaño y MIME reales (firma PDF/imagen), compara checksum de Drive, mueve a la carpeta final, aplica `setSharing` solo si procede, registra auditoría y devuelve el mismo contrato que los endpoints actuales.
  - `upload-cancelar`: manda a la papelera el archivo temporal y borra la sesión pendiente.
  - `limpiarSubidasHuerfanas`: manda a la papelera archivos de `_Subidas` con más de 24 h; se puede ejecutar a mano o con trigger diario.
- Configuración de límites y flag en `Config.gs` / `scripts/gen-config.js` / `.env.example` (sin romper el flujo actual si faltan claves).
- Tests locales del backend (no versionados) y casos en los tests versionados que cargan `.gs`.

**Frontend (`src/js/subidas.js` nuevo, cargado en `index.html` y precacheado en `sw.js`):**
- `SubidasDrive.subir(archivo, destino, ref, { onProgreso, signal })`:
  - Planifica trozos de 5 MB; sube de uno en uno; progreso por bytes y porcentaje.
  - Reintenta solo errores de red/5xx/429 con espera; no reintenta 4xx.
  - Reanuda consultando el rango aceptado (`Content-Range: bytes */total`) tras una caída.
  - Cancelación con `AbortController`; aviso al cerrar la pestaña mientras sube.
  - Cálculo de SHA-256 con Web Crypto cuando el archivo es pequeño (≤ 20 MB); para el resto se usa tamaño + MIME real + `md5Checksum` de Drive.
- CSP: `connect-src` del panel ya incluye `https://www.googleapis.com`; revisar que también cubra el host de la sesión si cambia.
- Service worker: confirmar que los `PUT` van directos a la red y probar que no se cachean; subir `CACHE_NAME` y los 9 tests de caché.
- Tests versionados de la lógica de trozos/reintentos/límites (con `fetch` simulado), y prueba local en navegador contra el PoC de la Fase 0.

**Criterio de salida:** subir un archivo de 50 MB de prueba con progreso, reanudación y cancelación; finalizar y cancelar dejan la carpeta temporal limpia; roles sin permiso reciben 403 lógico; flag apagada mantiene el flujo actual.

### Fase 2 — Documentos de animal y facturas de gasto (2–3 días)

**Objetivo:** primer flujo real migrado; es el que más duele hoy.

- Integrar `SubidasDrive` en:
  - Documentos de animal: `_documentosElegir`, `_documentosPrepararSubida`, `_documentosSubirArchivos`, conservando el modal de nombre y tipo y el repintado de la sección.
  - Factura de gasto: `_subirFichero` cuando el tipo es `factura`.
- Nuevos límites propuestos (configurables): PDF de documento y factura hasta **100 MB**; imágenes hasta **15 MB** (mantener 10 MB si se quiere ser conservador). Aplicar el mismo límite en frontend, backend, textos de ayuda y errores.
- UI: barra de progreso por bytes y porcentaje, botón Cancelar, Reintentar si falla un trozo o el guardado de la fila. Si falla el guardado de la fila, no repetir la subida.
- Abrir documentos grandes: añadir descarga por trozos a `documento-archivo` (p. ej. bloques de 8 MB con `parte`/`total`) para que el visor del panel abra archivos de 25–100 MB; si el PoC de la Fase 0 demuestra que no es viable, fijar un máximo de apertura (p. ej. 25 MB) y mostrar un aviso claro. Mantener la privacidad y la comprobación de rol actual.
- Limpieza: al cancelar o fallar la validación, llamar a `upload-cancelar`; ejecutar `limpiarSubidasHuerfanas` una vez al terminar las pruebas.
- Tests y verificación: subida real con `ZZ TEST` de 5, 50 y 100 MB; resumen de tiempos; corte de red simulado; cancelación; archivo duplicado; permisos con rol `consulta` y `voluntario`; borrado del documento y del archivo; `auditar:local` verde.

**Criterio de salida:** un PDF de 100 MB se sube con progreso, se guarda en la ficha, se abre desde el panel y se borra; no quedan archivos huérfanos; los documentos siguen siendo privados.

### Fase 3 — Contratos PDF y documentos de voluntariado (1–2 días)

- Migrar `upload-contrato-pdf` (carpeta `Contratos/`, privado) y `voluntarios-subir-documento-gestor` (carpeta privada por voluntario, archivando el documento anterior al sustituir).
- Mantener `voluntarios-enviar-carnet` en base64: es un PNG generado de pocos KB con límite de 5 MB; no merece una subida resumible.
- Sustituir el texto «máximo 10 MB» del contrato y los mensajes hardcodeados de «5 MB» por los valores configurados.
- El documento público de voluntariado (`alta-voluntariado-subir-documento`) pertenece al proyecto `main` (externo): no se toca desde aquí. Dejar documentado el contrato de los endpoints nuevos para coordinarlo cuando se decida.
- Tests y verificación con `ZZ TEST`: contrato de 50 MB privado y abierto; documento de voluntario de 50 MB que sustituye a otro y archiva el anterior; correo/carnet sin cambios; auditoría correcta.

**Criterio de salida:** contratos y documentos de voluntariado usan el mismo uploader y respetan privacidad, archivado y validaciones actuales.

### Fase 4 — Documentos de publicaciones web (1–2 días)

- Migrar los documentos de `web-media-subir` (`tipo: documento`) al uploader directo, hasta 100 MB; conservar la carpeta por ficha, el formato de URL del campo (`nombre|url`) y la privacidad de documentos.
- Unificar los límites de portada/galería/vídeo del backend con los del frontend (hoy backend 5 MB y frontend 10 MB en fotos). En esta fase se pueden dejar las imágenes y vídeos en el flujo actual con los textos corregidos, o migrarlos también si el tiempo lo permite; el plan base es migrar solo documentos y corregir el desajuste.
- Tests: documento de 50 MB privado, imagen/vídeo compartidos como hoy, borrado con `web-media-eliminar`, vista previa y guardado sin cambios; `auditar:local` verde.

**Criterio de salida:** documentos web grandes funcionan; las imágenes y vídeos mantienen su comportamiento y permisos.

### Fase 5 — Fotos y vídeos del resto de flujos (opcional, 1–2 días)

No bloquea el objetivo de documentos; se hace después si se aprueba.

- Galería de animal y entrega (hoy 5 MB): fotos hasta 15 MB y vídeos hasta 100 MB con el mismo uploader.
- Portada de animal y media web (portada, galería, vídeo): unificar límites y pasar al uploader directo.
- Revisar cupos y espacio de Drive antes de subir los máximos; validar el orden de galería y los vídeos de Final feliz.

### Fase 6 — Cierre, limpieza y observabilidad (1 día, transversal)

- Revisar la carpeta `_Subidas` y ejecutar la limpieza; comprobar que no hay huérfanos de las pruebas.
- Registro de subidas (sin datos personales ni base64): endpoint, tamaño, duración, resultado y `uploadId`; errores con id de correlación.
- Revisar cuotas de Apps Script, Drive y tamaño de la carpeta; anotar el consumo.
- Actualizar documentación: `memory.md`, `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`, `apps-script/README.md`, este plan y `PLAN_LIMITES_SUBIDA_Y_AUDITORIA.md`.
- Confirmar el flujo completo con `ZZ TEST` y borrar los archivos de prueba.
- Retirar el código base64 de los flujos migrados solo después de un tiempo prudencial con la flag estable; mantener `upload-cancelar` y la limpieza.

## 4. Rollout y rollback

1. Desplegar backend nuevo (endpoints y config) con la flag apagada; el comportamiento actual no cambia.
2. Activar la flag en local y con cuentas de prueba; verificar 5/50/100 MB.
3. Activar por fases en producción; cada fase sube `CACHE_NAME` si toca SW y actualiza la nota de cambio.
4. Si falla algo, apagar la flag: el frontend vuelve a los endpoints base64 actuales, que se mantienen durante la migración. Los archivos ya subidos por la vía nueva siguen siendo válidos porque el contrato de fila no cambia.
5. No se toca `main` desde este repo; el flujo público de voluntariado queda como coordinación externa.

## 5. Criterios de aceptación globales

- Subir un PDF de ~100 MB con progreso por bytes y porcentaje.
- Reanudar tras un corte de red sin volver a subir los trozos ya aceptados.
- Cancelar deja el archivo temporal en papelera y sin fila.
- Validación de tamaño, MIME real y checksum; error claro si no coincide.
- Sin archivos huérfanos en Drive tras las pruebas.
- El token OAuth nunca llega al navegador; la URL de sesión no se registra en logs.
- Documentos, facturas, contratos y voluntariado siguen siendo privados; roles sin permiso reciben 403 lógico.
- Abrir un documento grande desde el panel funciona (o queda un límite explícito y documentado si el PoC de descarga no lo permite).
- `npm run lint`, tests dirigidos, `node scripts/tests-de-cambios.mjs --estricto` y `npm run auditar:local` en verde cuando aplique.
- 9 tests de caché sincronizados si se toca `sw.js`.
- Documentación actualizada y datos de prueba `ZZ TEST` borrados.

## 6. Estimación orientativa

| Fase | Esfuerzo | Depende de |
|---|---|---|
| Fase 0 — Línea base y PoC CORS | 0,5–1 día | — |
| Fase 1 — Base reutilizable | 2–3 días | Fase 0 verde |
| Fase 2 — Documentos de animal y facturas | 2–3 días | Fase 1 |
| Fase 3 — Contratos y voluntariado | 1–2 días | Fase 1 |
| Fase 4 — Documentos web | 1–2 días | Fase 1 |
| Fase 5 — Fotos y vídeos (opcional) | 1–2 días | Fase 1–4 |
| Fase 6 — Cierre y limpieza | 1 día | Fases 2–4 |

Total orientativo para el objetivo de documentos: **8–12 días** de trabajo, más verificación manual en producción.

## 7. Siguiente paso

Ejecutar la **Fase 0**: medir los límites reales y pasar el PoC de CORS con un archivo sintético de 50–100 MB en trozos de 5 MB. Sin PoC verde no se implementa el resto.

## 8. Estado de ejecución (2026-12-23)

- **Fases 0–4:** ejecutadas y desplegadas. Backend en **v390** (v389 con el módulo nuevo y v390 con la ruta `limpiarsubidashuerfanas` en minúsculas, porque el router normaliza el endpoint), en los dos despliegues con versión fija (`AKfycbw4_…` y `AKfycbyew_…`); `Config.gs` de producción sin tocar. Frontend en `gn-encuestas-v1065`.
- **Resultados en vivo:** detalle en [`docs/cambios/2026-12-23-subida-directa-drive.md`](cambios/2026-12-23-subida-directa-drive.md): documentos de 5, 50 y 100 MB con privacidad y apertura por partes, cancelar (a mitad y con temporal en `_Subidas`), reanudar, permisos, contrato de 50 MB, documento web de 50 MB, respaldo base64 y prueba en navegador (11 MB en 3 trozos, progreso 0 → 45 → 91 → 100 %). Todo con datos `ZZ TEST` borrados y `_Subidas` sin activos.
- **Pendiente manual:** flujo completo de documento de voluntariado (la aprobación de un voluntario de prueba envía correo y se evitó); el flujo base64 se mantiene como respaldo.
- **Fase 5 (fotos y vídeos, opcional):** no iniciada.
- **Fase 6 (cierre):** documentación actualizada, limpieza ejecutada; la flag se apaga con `SUBIDA_DIRECTA_DRIVE=0` (Script Property) o `false` en `.env`.
