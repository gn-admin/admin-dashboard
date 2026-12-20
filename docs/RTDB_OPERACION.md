# Operación de Firebase Realtime Database (Parte II · Fases 3 y 4)

> Runbook de cuotas, monitorización, paso a Blaze y apagado de emergencia del bus de eventos RTDB.
> Repositorio público: aquí no van secretos, IDs de hojas, correos reales ni valores de `RTDB_SECRET`.
> Los secretos y la URL de la base viven solo en las Propiedades del script (`RTDB_URL`, `RTDB_SECRET`) y en `.env` local (ignorado).

## 1. Qué hay desplegado y qué papel juega el sondeo

- **Frontend:** `src/js/realtime.js` se suscribe tras el login a `/events/{uid}` (fan-out por usuario). `src/js/dashboard.js` aplica los avisos por dominio con `_refrescarListaVisible` y, si hay un formulario o modal abierto, lo deja para el sondeo.
- **Presencia (Fase 4):** cada pestaña escribe una marca ligera `presence/{uid}/{conexion}` con `{ ts }` y registra `onDisconnect().remove()`. No contiene datos personales y las reglas nuevas solo permiten al usuario autenticado escribir su propio nodo (`docs/RTDB_REGLAS.json`). El backend la lee con el secreto para contar conexiones simultáneas.
- **Sondeo `sync` (Fase 3):** con RTDB **conectada de verdad** (`.info/connected`), el poll baja a **60 s** con actividad reciente y **120 s** en reposo, sin foco o con modal abierto. Con RTDB apagada, sin configurar o desconectada se mantiene el ritmo anterior (5/10/30/60 s). El botón «Actualizar» (`refreshData`) sigue forzando red de la vista visible.
- **Ventana rápida:** `_marcarSyncRapido` es un no-op cuando RTDB está conectada; los avisos propios o ajenos ya no programan polls de 5 s. Al conectar o caer RTDB se reajusta el temporizador pendiente con `_reprogramarSyncRealtime` (sin adelantar el primer `sync` base).
- **Backend:** `Realtime.gs` publica tras cada escritura correcta y encola fallos en `RTDB_OUTBOX` (máx. 100, dedupe por dominio+versión, caduca 1 h, máx. 5 intentos). El trigger `reintentarEventosRealtime` se ejecuta cada 5 min. Si faltan `RTDB_URL` o `RTDB_SECRET`, el módulo queda apagado.

## 2. Cuotas y límites (plan Spark)

| Recurso | Límite Spark orientativo | Uso actual esperado |
|---|---|---|
| Conexiones simultáneas | 100 | Una por pestaña con el panel abierto; el backend avisa al acercarse al umbral. |
| Almacenamiento | 1 GB | Durante la Fase 1 se decidió guardar **solo el último evento por dominio y usuario** en `/events/{uid}/{dominio}`; el nodo no crece con el tiempo. |
| Descarga mensual | 10 GB/mes | Cada aviso es muy pequeño (sin PII); el cliente relee los datos por la API de Sheets. |
| Escrituras de eventos | Sin coste de ejecuciones de Apps Script | Van por REST con el secreto del backend. |

**Umbral de decisión:** si la monitorización diaria avisa de conexiones, almacenamiento o cola, o si se supera el 50-60 % de la cuota diaria de ejecuciones de Apps Script, revisar el uso real y valorar el paso a Blaze (§4). No esperar a agotar Spark: al superar el límite de conexiones el servicio corta las nuevas conexiones.

## 3. Monitorización y alertas

`apps-script/Salud.gs` incorpora:

- `auditarRealtime()`: diagnóstico de **solo lectura** con `UrlFetchApp` y el secreto del backend. Devuelve:
  - `conexiones.actuales` y `conexiones.uids_presencia` leídos de `presence`;
  - `conexiones.uids_potenciales` (techo conservador: cuentas activas con acceso de lectura a algún dominio);
  - `almacenamiento.bytes` aproximado de `/events`;
  - `cola` de `RTDB_OUTBOX` (`pendientes`, `reintentando`, `max_intentos`, `caducados`, `agotados`, `mas_antiguo_min`);
  - `alertas` y `errores`. `ok` es `true` si no hay alertas.
- `alertasRealtimeDiaria()`: ejecuta `auditarRealtime()`, registra el resumen en `Logger` y envía un correo a las cuentas de `ADMIN_EMAILS` (con `_saludEnviarCorreo_`) **solo si hay alertas**. Si falla la lectura parcial o total de RTDB, también avisa.
- `instalarTriggersSalud()`: instala/reemplaza los triggers diarios de cuota (08:00), RTDB (09:00) e integridad semanal (lunes). Es idempotente. `estadoTriggersSalud()` comprueba que los tres existen.

### Umbrales configurables

Por defecto se avisa al **80 %** de los límites de Spark:

| Clave | Defecto | Significado |
|---|---|---|
| `ALERTA_RTDB_CONEXIONES` | 80 | Conexiones simultáneas o cuentas potenciales con acceso. |
| `ALERTA_RTDB_BYTES` | 800 MB (`838860800`) | Almacenamiento aproximado de `/events`. |
| `ALERTA_RTDB_COLA` | 20 | Eventos pendientes en `RTDB_OUTBOX`. |

Se pueden sobrescribir en `CONFIG` (backend local) o, sin tocar código, en **Propiedades del script** con el mismo nombre. Además, cualquier intento de la cola cerca del máximo (4/5) o cualquier evento caducado/agotado genera alerta.

### Revisión semanal de la cola

El trigger de reintentos ya la vacía cada 5 min, pero conviene revisar el resultado durante la primera semana tras desplegar:

1. Ejecutar `auditarRealtime()` desde el editor de Apps Script (o esperar el correo diario de las 09:00).
2. Comprobar `cola.pendientes`, `cola.reintentando`, `cola.max_intentos`, `cola.caducados` y `cola.agotados`. Lo esperado es 0 pendientes y 0 caducados; si crecen, revisar `RTDB_URL`, `RTDB_SECRET`, conectividad o reglas antes de que se pierdan avisos.
3. Anotar en `docs/PLAN_MEJORAS_APP.md` / `memory.md` el resultado de la semana (medición de ejecuciones/día y estado de la cola).

### Medición de ejecuciones de Apps Script (Fase 3)

Antes de Fase 3 (2026-12-20) el panel de Apps Script medía **63.227 ejecuciones en 7 días ≈ 9.030/día** (0,19 % de error) y `sync` con mediana ≈ 1,75 s. Tras desplegar la Fase 3, a los 7 días:

1. Abrir Apps Script → **Ejecuciones** y contar las del periodo (o usar el panel de cuota).
2. Comparar ejecuciones/día antes y después, y revisar que `sync` siga siendo la mayor parte del tráfico pero con menos llamadas.
3. Comprobar el uso de conexiones/almacenamiento de RTDB en la consola de Firebase y anotar la reducción real. Esta medición es un **pendiente operativo** hasta tener 7 días de datos de producción.

## 4. Paso a Blaze (si se supera Spark)

El código no cambia: solo se actualiza el plan del proyecto de Firebase.

1. En la consola de Firebase del proyecto, abrir **Configuración del proyecto → Uso y facturación**.
2. Pulsar **Modificar plan** y elegir **Blaze (de pago por uso)**; vincular una cuenta de facturación.
3. Configurar una **alerta de presupuesto** (por ejemplo, un aviso por correo a varios importes bajos) y revisar los límites de presupuesto.
4. Verificar que la base sigue en la misma región (`europe-west1`), que las reglas de `docs/RTDB_REGLAS.json` siguen publicadas y que `RTDB_URL`/`RTDB_SECRET` no han cambiado.
5. Ejecutar `auditarRealtime()` y `health` de producción; comprobar que los eventos llegan al panel con normalidad. Consultar los precios vigentes en la página oficial de Firebase antes de crecer.

Con Blaze, los límites de conexiones/almacenamiento ya no son los de Spark; aun así se mantiene la monitorización para detectar picos y usos anómalos.

## 5. Apagado de emergencia

Objetivo: volver al sondeo anterior (5/10/30/60 s) sin tocar datos y sin perder guardados.

### 5.1 Apagar el frontend (vuelta inmediata al sondeo)

1. Fijar la variable de repositorio **`REALTIME_ENABLED=false`** en GitHub (o, en local, `REALTIME_ENABLED=false` en `.env` y regenerar `CONFIG`).
2. Relanzar el workflow **Deploy a GitHub Pages** (o el deploy normal). Se regenera `src/js/config.js` con `realtime.habilitado: false`.
3. El service worker sirve `js/config.js` **red primero** (con la caché como respaldo offline), así que el cambio se aplica en la siguiente carga de cada pestaña sin subir `CACHE_NAME`. Al no haber `CONFIG.realtime.habilitado`, `Realtime.iniciar` no carga el SDK, `Realtime.detener` limpia la suscripción y `Dashboard._realtimeConectado()` pasa a `false`: el poll vuelve al ritmo anterior y se deja de escribir presencia.
4. Si se necesita un corte inmediato también para pestañas abiertas, pedir recarga/cerrar sesión o desplegar con `CACHE_NAME` nuevo; las pestañas ya abiertas conservan su `CONFIG` en memoria hasta recargar.

Equivalente manual local: editar `CONFIG.realtime.habilitado = false` en `src/js/config.js` generado (archivo ignorado por git) y recargar.

### 5.2 Apagar el backend (dejar de publicar y de encolar)

Opcionalmente, para que el backend tampoco escriba en RTDB mientras está apagado:

1. Vaciar o borrar `RTDB_URL` y `RTDB_SECRET` en **Propiedades del script**; `realtimeConfigurado_()` devuelve `null` y `_realtimePublicarTrasEscritura_` no hace llamadas (los guardados en Sheets siguen igual).
2. Desinstalar el trigger de reintentos ejecutando `desinstalarTriggerRealtime()` desde el editor (o dejar `RTDB_OUTBOX` vacío antes de volver a activarlo).
3. Si solo se quiere cortar el reintento, mantener el trigger parado no es suficiente por sí solo; lo limpio es vaciar `RTDB_OUTBOX` tras apagar `RTDB_URL`/`RTDB_SECRET`.

### 5.3 Volver a activar

Restaurar `REALTIME_ENABLED=true`, desplegar, comprobar `Realtime.estado() === 'activo'`, `Realtime.conectado() === true` en la consola del navegador y que `auditarRealtime()` queda limpio.

## 6. Reglas de RTDB

Publicar `docs/RTDB_REGLAS.json` en Firebase Console → **Realtime Database → Reglas** cuando se despliegue la Fase 4 (la rama `presence` es nueva; sin ella la escritura de presencia falla en silencio y el contador de conexiones se queda en 0, aunque `uids_potenciales` sigue avisando). La rama `events` mantiene la regla anterior: solo el usuario autenticado lee su nodo y el backend escribe con el secreto.

## 7. Comprobaciones rápidas

- `node --test tests/realtime-fase1.test.js tests/realtime-fase2.test.js tests/realtime-fase3.test.js tests/realtime-fase4.test.js`
- `npm run lint`
- En Apps Script: `estadoTriggersSalud()` debe devolver `ok: true` con `realtime: true`; `auditarRealtime()` debe devolver `ok: true` sin alertas en operación normal.
