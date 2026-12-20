# Auditoría de tiempo real y UI/UX (2026-12-20)

## Alcance
- Revisión del flujo de tiempo real (RTDB + sondeo) en todas las pantallas del panel.
- Revisión visual/responsiva (móvil, tablet, escritorio) de las pantallas, con foco en las desarrolladas recientemente (publicaciones, Milanuncios, Irun, backups, recordatorios, eventos de voluntariado, realtime).
- Cambio funcional: interruptor de tiempo real para el superadmin desde el CMS (ver sección final).

## 1. Tiempo real: cobertura por pantalla

### 1.1 Pantallas con refresco en tiempo real
`Dashboard._vistaRefresco` cubre: `dashboard`, `animales`, `acogidas-familias`, `adopciones` (+ subpáginas `adopciones-*`), `acogidas` (+ subpáginas), `apadrinamientos*`, `socios*`, `voluntarios*`, `blacklist`, `donaciones`, `almacen`, `recordatorios`, `web-publicaciones`, `web`, `reportes`, `encuestas*`.

### 1.2 Pantallas SIN refresco en tiempo real (mejora futura)
- `milanuncios`, `backups`, `papelera`, `auditoria`, `usuarios`, `irun`, `push`, `redes`.
- Estas pantallas solo se actualizan con el sondeo o al volver a entrar. No es crítico, pero un cambio ajeno no se refleja hasta el siguiente poll.
- Acción sugerida: añadir entrada en `_vistaRefresco` para `milanuncios`, `backups`, `irun` (solo lectura de informes) y `push`.

### 1.3 Dominios sin entrada en `_DOMINIO_DE_LISTA`
- `contenido` (usado por web) y `historial` (usado por adopciones) están en `DATA_DOMINIOS` y en `_vistaRefresco`, pero `milanuncios`/`irun` no consumen dominios.
- `notas` está en el mapa de versiones pero solo se recarga si el cambio lo incluye (`_prepararNotas`).

### 1.4 Posibles fallos detectados
1. **Formularios abiertos:** `_realtimeAplicar` no confirma la versión si `_refrescarListaVisible` devuelve `false`. Correcto, pero el aviso queda pendiente y solo se reintenta con el poll (hasta 60 s con RTDB). Aceptable.
2. **Pestaña oculta:** los avisos se acumulan en `_realtimePendientes` y se aplican al volver (`_flushRealtimePendientes`). Si se acumulan muchos dominios, se aplican todos a la vez; puede causar un repintado grande. Riesgo bajo.
3. **Dominio nuevo tras la primera lectura:** `_procesarSnapshot` lo trata como aviso (correcto), pero si el backend publica un dominio que el cliente no conoce, se ignora en `_marcarCacheSuciaRealtime` porque no está en `_DOMINIO_DE_LISTA`. No rompe, pero no marca caché sucia. Mejora: añadir todos los dominios de `DATA_DOMINIOS` al mapa.
4. **Presencia (Fase 4):** `_marcarPresencia` solo escribe `{ ts }` al conectar. Si las reglas de RTDB no permiten escritura, falla en silencio. El backend diario cuenta conexiones; si no hay marcas, el conteo es 0. Verificar reglas publicadas en producción.
5. **SDK diferido:** si el SDK de Database no carga (red), `Realtime.iniciar` devuelve `false` y `_estado = 'error'`. La app sigue con sondeo. Correcto. Pero `_sdkCargando` se resetea en `finally`, así un reintento posterior vuelve a intentarlo. Correcto.
6. **Cambio de cuenta durante la carga:** `_uid` se compara; si cambió, no suscribe. Correcto.
7. **`_reprogramarSyncRealtime`:** solo reprograma si `_syncTimer` existe. Antes del primer sync no hay timer, así que el cambio de conexión no arranca uno. Correcto (evita poll prematuro).
8. **Offline banner:** se muestra solo si se conectó antes y luego se cayó. Correcto. Pero el texto está fijo en español; sin i18n (no requerido).
9. **`_marcarSyncRapido` es no-op con RTDB conectada:** correcto según Fase 3.
10. **Versión propia (`_versionPropia`):** el cliente silencia un dominio solo si la versión del servidor coincide con la que escribió. Si otro usuario escribe después, la versión cambia y se trata como cambio ajeno. Correcto.
11. **`Web.refrescarDesdeSync`:** el gestor web se niega a pintar si hay editor/selector/acción en curso. Si el refresco se niega, la versión no se confirma y el poll reintenta. Correcto, pero puede causar repintados repetidos. Aceptable.
12. **`_marcarCacheSuciaRealtime`:** itera `_DOMINIO_DE_LISTA` y marca `_loaded[k]=false`. Si una lista no está en el mapa (ej. `milanuncios`), no se marca. Mejora futura.

### 1.5 Recomendaciones de robustez
- Añadir `realtime-config` al perfil de arranque para evitar una petición extra (ya implementado como llamada separada; optimizable).
- Registrar en `auditarRealtime()` del backend el número de eventos en cola y alertar si > 80%.
- Añadir test de integración que simule caída de RTDB y verifique que el poll vuelve al ritmo normal.
- Verificar en producción las reglas de `presence` (escritura por usuario, lectura solo backend).

## 2. UI/UX: hallazgos por pantalla

### 2.1 Generales
- El aviso de sin conexión (`.realtime-offline-banner`) es discreto y correcto.
- Tablas anchas en móvil dependen de scroll horizontal; revisar `web-publicaciones` (pestañas con iconos y contador) y `milanuncios` (varias columnas).
- Algunos modales usan pie sticky; verificar que el toast no tape botones en móvil (ya corregido en 2026-12-18).

### 2.2 Pantallas nuevas / recientes
- **Publicaciones (`web-publicaciones`):** pestañas segmentadas con iconos y contador; scroll horizontal en móvil. Mejora: asegurar que las pestañas no se cortan y que el contador no desborde.
- **Milanuncios:** tabla con varias columnas; en móvil conviene tarjetas. Mejora: vista de tarjetas en < 640 px.
- **Informe Irun:** KPIs en 3 columnas en tablet (ya ajustado). Mejora: verificar en móvil que no se cortan textos largos.
- **Backups:** lista con partes desplegables; descarga por fragmentos. Mejora: indicador de progreso más visible en móvil.
- **Recordatorios:** formulario con fecha/hora. Mejora: inputs de fecha nativos con buen tamaño táctil.
- **Eventos de voluntariado:** listado, ficha con pestañas, formulario. Mejora: en móvil, el stepper de fases debe seguir en 4+3 (ya ajustado).
- **Tiempo real (nuevo toggle en CMS):** añadido en la página `Web Contenido`, visible solo para superadmin. Mejora: añadir confirmación antes de desactivar.

### 2.3 Accesibilidad
- Contraste AA verificado en auditoría local; mantener tokens.
- El banner offline tiene `role="status"` y `aria-live="polite"`. Correcto.
- El toggle de tiempo real debe tener `aria-pressed` y texto claro (mejora futura).

### 2.4 Mejoras sugeridas (no implementadas)
1. Añadir `aria-pressed` al botón de toggle de tiempo real.
2. Confirmación modal al desactivar tiempo real.
3. Tarjetas en móvil para tablas de Milanuncios e Irun.
4. Indicador de "última actualización" en pantallas de informes.
5. Empty states con CTA en pantallas de backups y Milanuncios.

## 3. Cambio funcional: interruptor de tiempo real para superadmin

### 3.1 Implementado
- **Backend (Apps Script):**
  - Nuevo endpoint GET `realtime-config` (lectura para cualquier usuario autenticado) que devuelve `{ habilitado }` desde `ScriptProperties.realtime_habilitado` (por defecto `true`).
  - Nuevo endpoint POST `realtime-config-guardar` (solo superadmin) que guarda el flag.
  - Excluidos del bump de versiones de datos (no tocan hojas).
- **Frontend:**
  - `API.getRealtimeConfig()` y `API.guardarRealtimeConfig(habilitado)`.
  - `Dashboard.init` consulta el flag antes de iniciar `Realtime` y lo aplica sobre `CONFIG.realtime.habilitado`.
  - `Dashboard.toggleRealtimeConfig()` activa/desactiva y reinicia o detiene `Realtime`.
  - Toggle visible en la página `Web Contenido` solo para superadmin.

### 3.2 Despliegue requerido
- Subir `apps-script/SyncComun.gs` y `apps-script/Code.gs` a Apps Script y crear nueva versión del Web App.
- Desplegar el frontend (GitHub Pages) para aplicar los cambios de `src/js`.
- El flag por defecto es `true`; si se desactiva desde el panel, queda guardado en `ScriptProperties` y se aplica a todos los usuarios en su próximo inicio de sesión.

### 3.3 Limitaciones
- El cambio se aplica al iniciar sesión o al recargar; las sesiones abiertas no se detienen automáticamente (el superadmin puede pedir recarga).
- Si el backend no responde, se conserva el flag del despliegue (`REALTIME_ENABLED`).
