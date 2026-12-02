# Notificaciones push (FCM)

Esta integración usa **Firebase Cloud Messaging (FCM v1)** como transporte Web Push. FCM hace el VAPID y el cifrado `aes128gcm`; Apps Script solo guarda tokens y llama a la API v1. Es la vía recomendada porque Apps Script V8 no tiene ECDSA P-256 ni AES-GCM nativos.

## Límites (revisados)

- **FCM**: sin coste en Spark y Blaze; sin tarjeta. Cuota por defecto **600.000 mensajes/minuto por proyecto**. Payload máximo **4096 bytes**.
- **Apps Script**: **20.000 UrlFetch/día** (consumer) o **100.000/día** (Workspace), **6 minutos** por ejecución. El código limita cada envío a **500 tokens**.
- Para un equipo pequeño, el uso real es de decenas/cientos de llamadas al día. No se acerca a los límites.

## 1. Habilitar FCM en el proyecto Firebase

1. Google Cloud Console → proyecto `grupo-nebak` → **APIs y servicios** → **Biblioteca**.
2. Habilita **Firebase Cloud Messaging API**.
3. Comprueba que **Firebase Installations API** también está habilitada (Firebase Auth ya la usa).

## 2. Crear/importar la clave VAPID

Opción A (más simple): Firebase Console → **Configuración del proyecto** → **Cloud Messaging** → **Web Push certificates** → **Generar par de claves**. Copia la clave pública.

Opción B (reproducible): genera el par con Node:

```bash
node scripts/generate-vapid-keys.mjs
```

Copia `VAPID_PRIVATE_KEY` en Firebase → Cloud Messaging → **Importar par de claves** (público y privado en base64url). La privada no se guarda en el repo.

Después, en `.env`:

```env
PUSH_VAPID_KEY=<clave-publica>
```

Y regenera la config:

```bash
npm run build
```

En GitHub Pages, añade `PUSH_VAPID_KEY` como **Repository secret** o **Variable** (el workflow ya la pasa a `gen-config.js`).

## 3. Añadir el scope de OAuth en Apps Script

En el editor de Apps Script, abre `appsscript.json` y añade este scope al array `oauthScopes` (sin borrar los existentes):

```json
"https://www.googleapis.com/auth/firebase.messaging"
```

Guarda y vuelve a autorizar el script ejecutando una función (por ejemplo `enviarPushPrueba`). El token de `ScriptApp.getOAuthToken()` solo incluye los scopes declarados.

## 4. Copiar el backend

Copia `apps-script/Push.gs` al proyecto de Apps Script. La implementación web debe estar desplegada como **Ejecutar como: Yo** (la cuenta propietaria), para que la hoja `GN Push` sea única y compartida. El router de `Code.gs` ya incluye:

- `POST ?endpoint=push-subscribe`
- `POST ?endpoint=push-unsubscribe`

No hace falta tocar `Config.gs` a mano: se genera desde `.env` con `npm run build` (`SHEET_GN_PUSH_ID` y `SHEET_GN_PUSH_TAB`). Se usan `CONFIG.FIREBASE_PROJECT_ID`, `CONFIG.PUBLIC_WEB_BASE_URL` y `CONFIG.sheets.gn_push`.

La hoja de suscripciones vive **dentro de la carpeta BBDD**, como el resto de hojas: `CONFIG.sheets.gn_push = { sheetId, sheetName: 'Suscripciones' }`. Si no está configurada, la primera vez que se registre un token se crea sola una hoja de cálculo **GN Push** en esa misma carpeta (se deduce de la carpeta de `Animales`/`Familias`; `DRIVE_BBDD_FOLDER_ID` permite fijarla) y se guarda su ID en las propiedades del script (`PUSH_SHEET_ID`). `PUSH_SHEET_ID` solo actúa como respaldo/override cuando `gn_push` no está definida en `Config.gs`.

## 5. Activar el recordatorio diario

Desde el editor de Apps Script, ejecuta una vez:

```js
instalarTriggerPushRecordatorios();
```

Crea un trigger diario a las **9:00** (zona horaria del script). Si vuelves a ejecutarlo, borra el anterior y lo reinstala; no se duplican. Para cambiar la hora, edita `PUSH_TRIGGER_HOUR` en `Push.gs` y vuelve a ejecutar el instalador.

El trigger llama a `enviarPushRecordatoriosHoy()`, que:

- lee la hoja de **Recordatorios** y selecciona los de la fecha de hoy que no estén hechos;
- envía una notificación por recordatorio, con etiqueta única (`gn-rec-<id>`) para que no se sustituyan entre sí;
- apunta cada envío en **Enviados** (`recordatorio_id`, `fecha`, `enviado`, `titulo`, `enviados`);
- no repite un recordatorio ya enviado ese mismo día, aunque el trigger se ejecute dos veces;
- si no hay ningún token activo o fallan todos los envíos, no lo marca como enviado.

Puedes probarlo sin esperar al trigger ejecutando `enviarPushRecordatoriosHoy()` desde el editor. Si añades un recordatorio para hoy después de la hora del trigger, ejecútalo a mano para enviarlo ese día.

## 6. Avisar de encuestas nuevas

Las respuestas de **pre-adopción de perros**, **pre-adopción de gatos** y **solicitud de acogida** las escribe Google Forms directamente en sus hojas de respuestas. El aviso es **solo por respuesta nueva**: no hay recordatorios diarios ni avisos de "pendiente de revisar".

Desde el editor de Apps Script, ejecuta una vez:

```js
instalarTriggerPushEncuestas();
```

El instalador prefiere un trigger **`onFormSubmit` por formulario** (con el `formId` de `CONFIG.surveys`), que avisa en el momento del envío. Si algún formulario no se puede enganchar (sin `formId` o sin acceso), borra los triggers de formulario y deja un **sondeo cada 5 minutos** (`PUSH_ENCUESTAS_MINUTOS`) que compara el número de filas con el último visto. El modo queda en la propiedad `PUSH_ENCUESTAS_MODO` (`formulario` o `sondeo`), y el sondeo se desactiva solo cuando el modo es `formulario`, para no duplicar. `instalarTriggersPush()` instala de una vez el diario de recordatorios y el de encuestas.

Con cualquiera de las dos vías, `enviarPushEncuestasNuevas()`:

- recorre las encuestas visibles de `CONFIG.surveys` (`pre-adopcion-perros`, `pre-adopcion-gatos`, `pre-acogida`);
- envía **una notificación por respuesta nueva** (o una con el recuento si llegan varias entre pasadas), con el nombre de la persona si la hoja o el evento lo traen;
- la etiqueta `gn-encuesta-<id>` sustituye el aviso anterior de esa misma encuesta;
- el clic abre `#encuestas-perros`, `#encuestas-gatos` o `#encuestas-acogida` en el dashboard; si no hay sesión, la app pide login y **conserva el destino** para abrir la encuesta después de entrar;
- en modo sondeo, la primera pasada (o un borrado de filas) fija la línea base y no notifica el histórico;
- si FCM falla por autenticación, no avanza el estado y reintenta en la pasada siguiente.

Para probar sin esperar a una respuesta real:

```js
enviarPushPruebaEncuesta();
```

Envía un aviso de ejemplo que abre la encuesta de gatos. Para **reenviar la última respuesta que ya está en la hoja** (por ejemplo, una que no llegó a notificarse), ejecuta:

```js
enviarPushUltimaRespuestaEncuesta('pre-adopcion-gatos');
```

Sin argumento usa gatos. Lee la última fila, manda el aviso con el nombre y el enlace a la encuesta, y **no toca** la línea base del sondeo. También vale `'pre-adopcion-perros'` o `'pre-acogida'`.

## 7. Probar

1. Abre la PWA en Chrome Android (o en Chrome de escritorio) con HTTPS.
2. Menú **Más acciones** → **Activar notificaciones** → acepta el permiso.
3. En Apps Script, ejecuta `enviarPushPrueba` y autoriza los permisos.
4. Debe llegar una notificación; con la app cerrada la muestra el service worker.

Para enviar un aviso concreto:

```js
enviarPushATodos('Recordatorio', 'Mañana toca revisar la vacuna de Luna', CONFIG.PUBLIC_WEB_BASE_URL + '/');
```

## 8. CORS

El frontend reutiliza `API._post`: `Content-Type: text/plain;charset=utf-8` y token en `?token=`. Es una petición simple, sin preflight. No añadas `Authorization` a estas llamadas hasta que el backend soporte preflight CORS.

## 9. Notas técnicas

- El botón de notificaciones solo se muestra a roles con escritura (admin, coordinador, voluntario, tesorería). `consulta` y `sin_acceso` no lo ven ni pueden registrar tokens.
- Al cerrar sesión se da de baja el token push y se borra del dispositivo; así una cuenta posterior en el mismo navegador no hereda las notificaciones.
- El token que devuelve FCM (`getToken`) **no es** el objeto `PushSubscription`: es el identificador de registro de FCM. Por debajo usa el mismo Web Push.
- El backend manda un mensaje **data-only** y el service worker pinta la notificación. Si añades un bloque `notification` al payload, el SDK de FCM también la mostraría y saldría duplicada; en ese caso, no llames a `showNotification` en `onBackgroundMessage`.
- `notificationclick` reutiliza la ventana abierta, le manda `GN_NAVEGAR` y navega al destino. La app guarda ese destino si no hay sesión y lo abre al entrar, en lugar de quedarse en el dashboard.
- La notificación usa `assets/icons/icon-192.png` como icono y `assets/icons/badge-96.png` (huella monocroma) como badge; el service worker resuelve ambas rutas contra su scope para que no pierdan el icono.
- Los tokens con HTTP 404/410 (o inválidos) se borran de la hoja automáticamente.
- El trigger diario usa `LockService` para que dos ejecuciones simultáneas no dupliquen envíos.
- El sondeo de encuestas también usa `LockService` y solo avanza el estado cuando el envío no falla por autenticación; así un fallo puntual se reintenta sin perder el aviso. En modo formulario no hay sondeo ni estado que avanzar.
- Los avisos de encuestas se envían a todos los tokens activos; si un rol no tiene acceso a esa página, el dashboard le redirige a su primera página permitida al abrir el enlace.
- Si `ScriptApp.getOAuthToken()` falla o FCM devuelve 401/403: revisa el scope, que la API esté habilitada y que la cuenta que ejecuta el script tenga acceso al proyecto Firebase.
- En iOS, Web Push solo funciona en PWA instalada (iOS 16.4+). En Android Chrome funciona en pestaña y en PWA instalada.
