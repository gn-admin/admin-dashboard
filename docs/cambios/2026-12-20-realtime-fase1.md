# Parte II · Fase 1: bus de eventos en Firebase Realtime Database — 2026-12-20

## Estado

**Desplegado en producción el 2026-12-20.** Backend Apps Script **v369** activo, base RTDB creada en Bélgica (`europe-west1`), reglas publicadas, propiedades `RTDB_URL`/`RTDB_SECRET` creadas y trigger `reintentarEventosRealtime` instalado (cada 5 minutos). Fase 2 (suscripción en el frontend) sigue pendiente: de momento los avisos se escriben en RTDB pero el panel aún no se suscribe.

## Esquema de eventos

Cada aviso vive en `/events/{uid}/{dominio}` y guarda solo el último evento de ese dominio para ese usuario (se sobreescribe, el nodo no crece):

```json
{
  "id": "animales_<version>",
  "v": "<version del dominio>",
  "ts": 1797790000000,
  "accion": "update-animal",
  "actor_uid": "<uid de quien guardó>"
}
```

- Sin datos personales: ni nombres, ni correos, ni DNI, ni importes, ni notas. `accion` es el nombre del endpoint.
- El cliente refresca por la API autorizada (Sheets) cuando recibe el aviso.
- Si el rol cambia o se desactiva, la siguiente escritura ya no hace fan-out a esa persona.

## Fan-out por usuario (sin custom claims)

- El backend guarda `email -> uid` en `RTDB_UIDS_POR_EMAIL` cuando un usuario se autentica (con caché de 6 h), desde `_authConRol_` en `Acceso.gs`.
- Tras cada escritura correcta, `handlePost` llama a `_realtimePublicarTrasEscritura_`: recorre los dominios movidos por el POST, decide qué roles pueden leer cada dominio con `_canReadEndpoint` y escribe un aviso en el nodo de cada uid activo que lo permite.
- Un usuario sin uid conocido se queda solo con el sondeo; no bloquea al resto.
- Solo el backend escribe (con el secreto de RTDB en Propiedades del script).

## Reglas de RTDB (publicadas en producción)

`docs/RTDB_REGLAS.json`:

```json
{
  "rules": {
    ".read": false,
    ".write": false,
    "events": {
      "$uid": {
        ".read": "auth != null && auth.uid === $uid",
        ".write": false
      }
    }
  }
}
```

## Cola de reintentos

- Si RTDB falla, el guardado en Sheets sigue siendo éxito y la respuesta lleva un `aviso` visible.
- El evento va a `RTDB_OUTBOX` (Propiedades del script, máximo 100, dedupe por dominio+versión, caduca en 1 h, máximo 5 intentos).
- Se vacía al inicio de la siguiente escritura y con el trigger `reintentarEventosRealtime` cada 5 minutos (`instalarTriggerRealtime` / `desinstalarTriggerRealtime`).
- Si faltan `RTDB_URL` o `RTDB_SECRET`, el módulo queda apagado y no hace ninguna llamada.

## Archivos

- `apps-script/Realtime.gs` (nuevo, local; no versionado).
- `apps-script/Code.gs`: enganche en `handlePost` y `_conAvisoRealtime_`.
- `apps-script/Acceso.gs`: `_authConRol_` registra `uid` por email.
- `docs/RTDB_REGLAS.json`: reglas publicadas en la consola de Firebase.
- `tests/realtime-fase1.test.js`: 16 pruebas con `UrlFetchApp` simulado.

## Configuración en producción

| Elemento | Valor |
|---|---|
| Base RTDB | `https://grupo-nebak-default-rtdb.europe-west1.firebasedatabase.app` (Bélgica, `europe-west1`, plan Spark) |
| Reglas | Publicadas (lectura solo de `events/{auth.uid}`, escritura solo backend) |
| `RTDB_URL` | URL de la base, sin barra final (Propiedades del script) |
| `RTDB_SECRET` | Secreto de la base de datos (Configuración del proyecto → Cuentas de servicio → Secretos de la base de datos). Solo backend; nunca en el repo |
| Trigger | `reintentarEventosRealtime` cada 5 minutos (13 activadores en total) |
| Backend | Apps Script v369 en la implementación activa |

## Verificado el 2026-12-20

- `GET /events/test.json` sin credenciales → HTTP 401; con el secreto → HTTP 200 (`null`), reglas activas.
- `health` de producción → `ok: true`; `smoke-backend-roles.mjs` completo en verde contra v369 (login, perfil, roles, usuarios, inicio).
- Activadores: `reintentarEventosRealtime` visible en la lista (13 activadores).
- `tests/realtime-fase1.test.js` 16/16 en local; `npm run lint` OK.

## Pendiente (no de esta fase)

- Fase 2: suscripción en el frontend tras el login, interruptor `CONFIG.realtime`, sondeo como red de seguridad.
