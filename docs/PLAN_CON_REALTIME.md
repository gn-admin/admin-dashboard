# Plan B — Incorporación futura de Firebase Realtime Database

> Objetivo: añadir sincronización en tiempo real manteniendo Sheets/Drive como fuente oficial.  
> Prerrequisito: **Plan A completo**.  
> Sin coste (Spark: 100 conexiones simultáneas, 1 GB, 10 GB/mes).

## Fase 0 — Preparación (coste bajo)

- [ ] Verificar que el Plan A está completo.
- [ ] Diseñar esquema RTDB: solo eventos, no datos. Nodo: `/events/{dominio}/{id}` con `{version, timestamp, actor}`.
- [ ] Diseñar reglas de seguridad: solo usuarios autenticados leen; solo el backend escribe.
- [ ] Confirmar que los usuarios simultáneos serán < 100.

## Fase 1 — Bus de eventos en el backend (coste medio)

- [ ] Añadir URL y secreto de RTDB en `apps-script/Config.gs`.
- [ ] Tras cada escritura exitosa en `handlePost`, publicar un evento en RTDB.
- [ ] Si la publicación falla, marcar el evento como "pendiente" en Properties y reintentar.

## Fase 2 — Suscripción en el frontend (coste medio)

- [ ] Cargar el SDK de Firebase Database en `src/js/`.
- [ ] Suscribirse a `/events` al iniciar sesión.
- [ ] Al recibir un evento, reutilizar la invalidación del Plan A (refrescar solo entidades afectadas).
- [ ] Ignorar eventos del propio usuario (ya marcado con `_marcarGuardadoPropio`).
- [ ] Mostrar estado "sin conexión" si RTDB se desconecta; reintentar al reconectar.

## Fase 3 — Reducción del poll (coste bajo-medio)

- [ ] Reducir el poll de `sync` a 60-120 s (solo red de seguridad).
- [ ] Eliminar el refresco manual de listas cuando RTDB ya notificó el cambio.

## Fase 4 — Monitorización básica (coste bajo)

- [ ] Revisar conexiones simultáneas en la consola Firebase (debe ser < 100).
- [ ] Documentar el paso a Blaze si se supera el límite.

## Criterio de salida

- Los clientes reciben cambios en tiempo real sin depender del poll.
- Las cuotas de RTDB no se superan.
- El poll de `sync` es solo red de seguridad.

## Tareas que el Plan A ya resuelve (no repetir)

| Tarea del Plan B | Ya resuelta por Plan A |
|---|---|
| Versiones por registro | Fase 1 del Plan A |
| Conflicto `409` al guardar | Fase 1 del Plan A |
| Invalidación por versión en caché | Fase 3 del Plan A |
| Paginación en backend | Fase 2 del Plan A |

## Riesgos específicos

- 100 conexiones simultáneas (Spark). Si se superan, el servicio se corta.
- Doble sistema de datos (Sheets + RTDB eventos). Hay que mantener sincronizados dos sistemas.
- Fallo al publicar evento (GAS guarda en Sheets pero falla RTDB). Requiere cola de reintentos.
