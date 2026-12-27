# Restaurar backup v1092 — simplificación

Fecha: 2026-12-27

## Cambios aplicados (revert de funcionalidades de bajo valor)

Se revirtieron las funcionalidades que añadían complejidad sin suficiente valor:

### Revertidos
- Notificación por email al completar (redundante: el resultado ya se guarda en BACKUP_RESTAURACION_ULTIMA)
- Persistencia de progreso en localStorage (redundante: el backend ya rastrea restauraciones activas via PropertiesService)
- Reintento de hojas fallidas (marginal: si una hoja falló por error de datos, reintentar no ayuda)
- Restore selectivo con checkboxes (rara vez usado: el usuario normalmente restaura todo)

### Mantenidos
- Simplificación de código: surveys excluidas de restore, campo `tipo` eliminado de hojas del plan
- Audit trail detallado: duración, hojas restauradas (clave, pestaña, estado, filas, columnas), errores, hojas omitidas

## Backend desplegado
- Versión 402 en Apps Script
- Deployment ID: AKfycbw4_FLxXrizvhP-Xq7wkeLVafrWkd13boi13bNi1KKaZijoWvTmpQAnwjy3n9LgmCv3

## Frontend
- CACHE_NAME: gn-encuestas-v1090 (sin cambios)
- src/js/dashboard-backups.js: modal de preflight con lista simple de hojas (sin checkboxes)
- src/js/api.js: restaurarBackup(id, confirmar) sin parámetro de selección

## Tests
- tests/backups-panel.test.js: 0 fallos
- tests/restauracion-backup-v1084-smoke.test.js: 1/1 OK
- Fase 5.5: skippeado (requiere sandbox con Apps Script + Drive access)