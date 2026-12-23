# Plan de auditoría: límites de subida de archivos grandes y alternativa resumable directa a Drive

> Documento de trabajo. No implementa cambios. Sirve para revisar todo el proyecto antes de decidir la subida resumable directa a Google Drive y para detectar límites/restricciones que aún no se han tenido en cuenta.

> **Plan de ejecución por fases:** [`PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md`](PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md) (revisión 2026-12-23).

## 1. Objetivo

- Detectar todos los límites y restricciones que afectan la subida de archivos de ~100 MB.
- Definir la alternativa de subida resumable directa a Drive con chunks de 5 MB, sesión creada por GAS y token en servidor.
- Revisar otros límites del proyecto que puedan afectar (CSP, timeouts, memoria, cuotas, roles, tests, SW, etc.).
- No modificar código hasta que este plan esté aprobado y el PoC de CORS pase.

## 2. Límites actuales conocidos

| Zona | Límite | Fuente |
|---|---|---|
| Fotos de animal | 5 MB | `src/js/api.js` / `src/js/dashboard.js` |
| Documentos | 10 MB | `src/js/api.js` / `src/js/dashboard.js` |
| Vídeos | 15 MB | `src/js/web.js` |
| Portada web | 10 MB | `src/js/web.js` |
| Contrato PDF | hasta 10 MB | `src/js/api.js` |
| Carnet | 5 MB | `src/js/dashboard.js` |
| `MAX_UPLOAD_BYTES` frontend | 5 MB | `scripts/gen-config.js` |
| `MAX_UPLOAD_BYTES` backend | 25 MB | `scripts/gen-config.js` |
| Base64 | +33% tamaño | todos los flujos |
| CSP `connect-src` | incluye `https://www.googleapis.com` | `src/index.html` |
| SW | cache-first para GET | `src/sw.js` |
| Timeout lectura | 20 s | `src/js/api.js` |
| Timeout escritura | 45 s | `src/js/api.js` |
| GAS petición | ~50 MB | backend local |
| GAS ejecución | 6 min | backend local |

## 3. Matriz de puntos de subida

Revisar cada punto con el límite real y el flujo actual (base64 por GAS).

| Endpoint / función | Archivo front | Límite actual | Flujo | Notas |
|---|---|---|---|---|
| `uploadFotoAnimal` | `src/js/api.js` | 5 MB | base64 → GAS | carpeta `Animales/<Nombre - ID>/fotos` |
| `uploadDocumento` | `src/js/api.js` | 10 MB | base64 → GAS | documentos privados |
| `subirMediaWeb` | `src/js/web.js` | 10/15 MB | base64 → GAS | media compartida |
| `uploadContratoPdf` | `src/js/api.js` | hasta 10 MB | base64 → GAS | privado en Drive |
| `voluntarios-subir-documento-gestor` | `src/js/dashboard.js` | ? | base64 → GAS | revisar |
| `voluntarios-enviar-carnet` | `src/js/dashboard.js` | 5 MB | base64 → GAS | revisar |
| milanuncios / irun imágenes | varios | ? | base64 → GAS | revisar |
| galería de animal | `src/js/dashboard.js` | 5 MB | base64 → GAS | revisar |
| portada web | `src/js/web.js` | 10 MB | base64 → GAS | revisar |

## 4. Auditoría de otros límites y restricciones

### 4.1 CSP y orígenes permitidos
- Verificar que `connect-src` incluye todos los orígenes necesarios para subida directa a Drive (`https://www.googleapis.com`, `https://drive.google.com`, `https://*.googleusercontent.com` si aplica).
- Verificar que no haya bloqueos por `frame-src`, `img-src`, `media-src` al cargar previews de Drive.
- Revisar que el SW no cachee respuestas de subida (POST/PUT) ni respuestas de Drive.

### 4.2 Timeouts y reintentos
- `API._fetch` no reintenta escrituras; documentar política de reintentos por chunk.
- Timeouts de red (20 s lectura / 45 s escritura) pueden ser cortos para chunks de 5 MB en conexiones lentas.
- Definir timeout por chunk y política de reanudación.

### 4.3 Memoria y almacenamiento del navegador
- FileReader / ArrayBuffer / Blob: memoria pico al convertir a base64 o al leer chunks.
- Service worker cache: precache de 51 recursos; límite de tamaño de caché por navegador.
- localStorage / IndexedDB: si se guardan metadatos de subida, vigilar cuota.
- Verificar que no se mantengan referencias a buffers grandes tras completar.

### 4.4 Cuotas y límites de Drive/GAS
- Cuota diaria de Drive API y de Apps Script.
- Tamaño máximo de archivo en Drive (5 TB, pero límite de subida por sesión).
- Límite de petición GAS (~50 MB) y tiempo de ejecución (6 min).
- Número de archivos por carpeta y límites de paginación al listar.

### 4.5 Roles y seguridad
- Roles del panel no cambian; la cuenta del despliegue sigue siendo propietaria.
- `consulta` puede leer casi cualquier dato por API (C01 ya cerrado en la Parte I; mantener la matriz de roles en los endpoints nuevos).
- Token de API solo en query (`?token=`), no en cabecera.
- No exponer `ScriptApp.getOAuthToken()` al navegador; la URL de sesión resumable es efímera y específica del archivo.

### 4.6 Tests y caché
- `CACHE_NAME` actual: `gn-encuestas-v1065`. Ejecutado el 2026-12-23 (backend v390; ver `PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md` §8).
- 9 tests de caché deben mantenerse sincronizados al tocar SW.
- `npm run auditar:local` debe seguir en verde.
- `node scripts/tests-de-cambios.mjs --estricto` para cambios.
- No correr `npm test` completo en cada push.

### 4.7 Otros límites a revisar
- Tamaño máximo de payload JSON en GAS.
- Límite de propiedades del script (`PropertiesService`) para tokens/sesiones.
- Límite de tiempo de ejecución de funciones que crean la sesión resumable.
- Límite de concurrencia de subidas simultáneas.
- Límite de tamaño de respuesta al devolver metadatos de archivo.
- Compatibilidad con navegadores antiguos (FileReader, fetch con PUT, CORS preflight).
- Límite de tamaño de archivo en el visor público (carga de imágenes/vídeos).
- Límite de tamaño de portada web y de galería.

## 5. PoC de CORS (pendiente)

Antes de implementar, ejecutar un PoC mínimo:
- Archivo de ~50 MB en chunks de 5 MB.
- Origen: GitHub Pages (o localhost con origen equivalente).
- Flujo: crear sesión resumable en GAS → PUT directo desde navegador → verificar archivo en Drive → limpiar.
- Comprobar CORS, preflight, progreso y reanudación.
- Si falla, evaluar OAuth por usuario o proxy externo.

## 6. Plan de implementación por fases (solo si PoC pasa)

> Detalle operativo, criterios de aceptación y orden de despliegue (documentos primero): [`PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md`](PLAN_EJECUCION_SUBIDA_DOCUMENTOS.md).

1. Fotos de animal (5 MB → hasta 100 MB con chunks).
2. Documentos (10 MB → hasta 100 MB).
3. Vídeos (15 MB → hasta 100 MB).
4. Media web (10/15 MB → hasta 100 MB).
5. Contratos PDF y carnets.

Cada fase:
- Implementar subida resumable directa a Drive.
- Validar posteriormente (hash, tamaño, tipo MIME).
- Limpiar huérfanos.
- Actualizar tests de caché si toca SW.
- Nota en `docs/cambios/`, `memory.md`, `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`.
- Mantener `npm run auditar:local` en verde.

## 7. Criterios de aceptación

- Subida de archivo de ~100 MB completa con progreso.
- Reanudación tras corte de red.
- Validación posterior correcta (hash, tamaño, MIME).
- Sin huérfanos en Drive.
- Sin exposición de token de OAuth.
- CSP y SW sin bloqueos.
- `npm run auditar:local` en verde.
- Tests de caché sincronizados.

## 8. Limpieza de datos de prueba

- Usar solo datos marcados como `ZZ TEST`.
- Borrar al terminar (archivos de prueba en Drive, filas en hojas).
- No tocar datos reales ni el proyecto web externo (`C:\Users\JonEg\Documents\proyectos\main`).

## 9. Notas y decisiones

- Descartado exponer `ScriptApp.getOAuthToken()` al navegador.
- La URL de sesión resumable es efímera y específica del archivo.
- Para archivos grandes la sesión resumable con chunks es obligatoria; el flujo actual base64 por GAS no escala más allá de 5-15 MB.
- El backend GAS tiene límite de petición ~50 MB y tiempo de ejecución 6 min; el front envía base64, lo que infla el tamaño.
- La cuenta del despliegue (`USER_DEPLOYING`) sigue siendo propietaria de los archivos; los roles del panel no cambian.
- Las subidas a Drive no son idempotentes; `API._fetch` no reintenta escrituras.
- `upload-documento` deja privados documentos y facturas; solo galería/entrega se comparten.
- El visor público carga imágenes de Drive vía `lh3.googleusercontent.com` por CORS; `drive.google.com/thumbnail` no manda CORS.

## 10. Siguiente paso

1. Ejecutar el PoC de CORS con archivo de ~50 MB en chunks de 5 MB desde el origen de GitHub Pages.
2. Si pasa, implementar por fases (fotos, documentos, vídeos, media web).
3. Si falla, evaluar OAuth por usuario o proxy externo.
4. Revisar todos los límites del proyecto antes de implementar y mantener `npm run auditar:local` en verde.
