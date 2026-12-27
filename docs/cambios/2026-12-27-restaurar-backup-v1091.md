# Restaurar backup v1091 — nuevas funcionalidades

Fecha: 2026-12-27

## Nuevas funcionalidades añadidas

### 1. Audit trail detallado
- `registrarAuditoria` ahora incluye: duración en minutos, detalle de cada hoja restaurada (clave, pestaña, estado, filas, columnas), errores con tipo/nombre/mensaje, y detalle de hojas omitidas.

### 2. Notificación por email
- Al finalizar la restauración, se envía un email al usuario que la inició con el resumen: estado, hojas restauradas/errores/omitidas, y detalle de errores.

### 3. Persistencia de progreso en localStorage
- El jobId se guarda en `localStorage` durante la restauración.
- Al recargar la página, se puede reanudar la restauración automáticamente.

### 4. Reintento de hojas fallidas
- Botón "Reintentar hojas fallidas" en el modal de resultado cuando hay errores.
- Solo reintenta las hojas que fallaron (no todas).
- Pasa las claves fallidas como `hojas_seleccionadas` al backend.

### 5. Restore selectivo
- Checkboxes por hoja en el modal de preflight.
- El usuario puede desmarcar hojas que no quiere restaurar.
- El backend filtra el plan por las hojas seleccionadas.

### 6. Simplificación de código
- Eliminado bloque de surveys de `backupHojasConfigRestaurables_` (no se restauran Google Forms responses).
- Eliminado campo `tipo` no usado en hojas del plan.
- Filtro de selective restore simplificado con `.map().filter()`.

## Backend desplegado
- Versión 401 en Apps Script
- Deployment ID: AKfycbw4_FLxXrizvhP-Xq7wkeLVafrWkd13boi13bNi1KKaZijoWvTmpQAnwjy3n9LgmCv3

## Frontend
- CACHE_NAME: gn-encuestas-v1090
- Archivos modificados: src/js/dashboard-backups.js, src/js/api.js, src/sw.js

## Tests
- tests/backups-panel.test.js: 0 fallos
- tests/restauracion-backup-v1084-smoke.test.js: 1/1 OK
- Fase 5.5: skippeado (requiere sandbox con Apps Script + Drive access)

## Pendiente
- Prueba sandbox completa con copia de hoja y datos ZZ TEST
- Verificación visual del modal en 1440px y 390px con datos reales