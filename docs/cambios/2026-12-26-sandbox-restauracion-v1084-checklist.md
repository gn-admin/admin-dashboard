# Checklist sandbox — Restauración de backup v1084

Entorno aislado. No tocar la hoja real ni producción. Datos de prueba marcados `ZZ TEST`.

## Preparación
- [ ] Copiar la hoja real en Drive («Hacer una copia»). Anotar ID de la copia.
- [ ] Desplegar el backend de pruebas con `CONFIG` apuntando a la copia (mismo `.gs`, nueva versión). No sobrescribir `Config.gs` de producción.
- [ ] Entrar con cuenta admin de prueba. Verificar `health` y `inicio`.
- [ ] Crear 2-3 filas `ZZ TEST` en `Animales` y `Socios` (u otras hojas configuradas).

## Backup de prueba
- [ ] Generar un backup completo con manifiesto: `backup-generar` + `backup-paso` hasta `completo`.
- [ ] Confirmar que tiene partes con `sha256` y que `backups` lo lista.
- [ ] Modificar la copia: añadir filas `ZZ TEST EXTRA` y borrar una fila original para simular daño.

## Restauración (preflight)
- [ ] Pulsar **Restaurar** en la copia. El preflight (`backup-probar-restauracion`) devuelve `restaurable: true`.
- [ ] Revisar plan: hojas configuradas presentes en la copia, omitidas si falta alguna, avisos/errores vacíos.
- [ ] Marcar la casilla y pulsar **Restaurar datos**.

## Verificación de escritura y conversión
- [ ] La carpeta `_restauracion_temporal` aparece en la carpeta de copias durante el proceso y se borra al final.
- [ ] Las pestañas configuradas recuperan los valores/fórmulas de la copia (las filas `ZZ TEST EXTRA` desaparecen; las originales vuelven).
- [ ] Las pestañas no configuradas del mismo libro no se tocan.
- [ ] Si hay un xlsx en la copia, se convierte a hoja temporal con la API de Drive y se escribe sin error.

## Copias previas
- [ ] En la carpeta de copias aparece `antes-de-restaurar/<fecha>-<clave>` por cada libro modificado.
- [ ] El nombre es estable por clave (no se duplica por libro).

## Reanudación
- [ ] Interrumpir a mitad (cerrar pestaña) y volver a Copias de seguridad: se reanuda automáticamente.
- [ ] Reintentar el último paso devuelve el mismo resultado (idempotente).
- [ ] El avance se guarda por pestaña (`hoja_siguiente`).

## Post-restauración
- [ ] `BACKUP_RESTAURACION_ULTIMA` contiene el resumen final.
- [ ] Las versiones de sync y animales se incrementan.
- [ ] La caché pública web se invalida (si está configurada).
- [ ] Se registra auditoría `backup_restaurar`.
- [ ] No quedan archivos temporales huérfanos en `_restauracion_temporal`.

## Limpieza
- [ ] Borrar filas `ZZ TEST` / `ZZ TEST EXTRA` creadas.
- [ ] Eliminar la copia de la hoja y el despliegue de pruebas.
- [ ] Anotar fecha, copia usada, resultado e incidencias en `docs/ESTADO_GENERAL.md`.