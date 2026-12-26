# Restaurar backup en sitio, por pasos (v1084)

> Estado: **desarrollado, sin publicar ni probar contra producción** (2026-12-26). No se ha hecho commit, push ni despliegue; no se han ejecutado restauraciones reales.

## Qué cambia

La pantalla **Herramientas → Copias de seguridad** vuelve a ofrecer la restauración de copias, ahora **en sitio** y pensada para no romper `Config.gs`:

- Se reemplazan los **valores y las fórmulas** de las pestañas configuradas en `CONFIG.sheets` / `CONFIG.surveys` dentro de los libros actuales. Se conservan los IDs de los libros y de las pestañas, y también formatos, validaciones y columnas extra de las hojas de destino.
- Solo se restauran las pestañas configuradas que existan en la copia. Las que no estén en la copia o no se puedan emparejar se dejan intactas y se informan en el plan y en el resultado.
- Antes de modificar cada libro se guarda una **copia previa completa** en la carpeta de copias, subcarpeta `antes-de-restaurar`.
- **No se restauran** los archivos binarios de Drive (fotos, documentos; cambiarían de ID) ni las propiedades del proyecto (roles, versiones, triggers). Se avisa en la UI y se documenta en el runbook.
- Las copias ZIP antiguas sin manifiesto no se pueden restaurar desde el panel: el preflight lo explica y remite a la descarga/restauración manual.

## Flujo

1. **Restaurar** (botón por fila) → `backup-probar-restauracion`: preflight sin escrituras. Valida manifiesto, estado completo, partes en Drive, tamaño, SHA-256 por metadatos si Drive lo da, cobertura de entradas y plan de hojas.
2. Modal de confirmación con el resumen de la copia, hojas que se restaurarán, hojas que se conservarán, avisos/errores, comprobaciones plegables, aviso de pérdida de cambios posteriores, nota de lo que no se restaura y casilla obligatoria.
3. **Restaurar datos** → `backup-restaurar` crea el trabajo (bloqueo de script, estado persistido en `_restauracion_temporal` dentro de la carpeta de copias, puntero en la propiedad `BACKUP_RESTAURACION_ACTIVA`).
4. Bucle `backup-restaurar-paso` con presupuesto de 3 min por paso (`BACKUP_RESTAURACION_TIEMPO_MS`): cada paso descarga la parte que necesita, verifica tamaño y SHA-256 completa, descomprime, localiza el xlsx de cada libro, guarda copias previas, convierte el xlsx a hoja temporal con la API de Drive (`files.copy` con `mimeType` de Google Sheets) y escribe pestaña por pestaña. Se guarda el avance tras cada libro.
5. Al terminar (o al fallar) se mueven todas las versiones de sync, la de animales, se invalida la caché pública web si existe, se difunde por tiempo real si está configurado, se registra auditoría `backup_restaurar` con el resumen, se manda a la papelera la carpeta temporal y se limpia el puntero.
6. Modal de resultado con hojas restauradas, omitidas, incidencias, avisos y copias previas; botón **Recargar panel**.
7. Si se recarga la página o se corta la conexión con el trabajo en curso, al volver a Copias de seguridad se consulta `backup-restauracion-estado` y se reanuda automáticamente. El botón de restaurar y las demás acciones de backups quedan bloqueados mientras dura.
8. El avance se guarda por pestaña (`hoja_siguiente` dentro de cada libro) y el presupuesto de tiempo se comprueba también entre pestañas: un libro grande no obliga a repetir las pestañas ya escritas. El resumen final se guarda en `BACKUP_RESTAURACION_ULTIMA`, de modo que un reintento del último paso tras perderse la respuesta devuelve el mismo resultado en vez de un error.

## Archivos

- `apps-script/Mantenimiento.gs`: preflight (`backupProbarRestauracion`), validación y plan, estado del trabajo, inicio, paso, carga/verificación de partes, copias previas, conversión xlsx y escritura de pestañas. Se retiró el bloque comentado del dry-run antiguo y la marca `simulado` de las respuestas.
- `apps-script/Code.gs`: GET `backup-probar-restauracion` y `backup-restauracion-estado`; POST `backup-restaurar` y `backup-restaurar-paso`, solo admin.
- `apps-script/SyncComun.gs`: permisos solo admin y exclusión de los POST del bump automático (el bump se hace al finalizar el trabajo).
- `src/js/api.js`: `probarRestauracionBackup`, `getEstadoRestauracionBackup`, `restaurarBackup`, `pasoRestaurarBackup`.
- `src/js/dashboard-backups.js`: botón Restaurar, modal de confirmación, progreso, resultado, reanudación y bloqueos.
- `src/css/styles.css`: estilos del modal de restauración (claro y oscuro).
- `src/sw.js` y tests de caché: `gn-encuestas-v1083` → `gn-encuestas-v1084`.
- Tests actualizados (sin ejecutar en esta tanda): `tests/fase5-plan-a.test.js` y `tests/roles-permisos.test.js`.

## Pendiente antes de publicar

- Desplegar el backend (`apps-script/*.gs`) en el proyecto de Apps Script. El frontend nuevo no funcionará hasta que existan los endpoints.
- Probar en un entorno de pruebas con una copia y hojas de prueba (nunca contra producción desde el panel hasta validar el despliegue).
- Revisar que la copia real (`backup-bbdd-2026-12-25.zip`, 11 partes) pasa el preflight y que el plan agrupa correctamente los libros con varias pestañas configuradas (voluntariado, etc.).
- Ejecutar las pruebas automáticas habituales y la comprobación visual del modal en escritorio y móvil.
