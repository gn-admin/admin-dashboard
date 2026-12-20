# 2026-12-20 — Restauración de backup desactivada (comentada)

- **Qué cambia:** se comenta el botón «Probar restauración» de Copias de seguridad, su método en `dashboard-backups.js`, la llamada en `api.js`, la ruta `backup-probar-restauracion` en `Code.gs` y la lógica `backupValidarRestauracion_`/`backupProbarRestauracion` en `Mantenimiento.gs`. Se mantiene la descarga y eliminación de copias. Motivo: restaurar desde Drive crea hojas/archivos con IDs nuevos y rompe las referencias fijas de `Config.gs` y de las filas; una restauración real necesita un procedimiento de remapeo de IDs.
- **Archivos:** `src/js/dashboard-backups.js`, `src/js/api.js`, `src/sw.js`, `apps-script/Code.gs`, `apps-script/Mantenimiento.gs`, `tests/fase5-plan-a.test.js`, `docs/RUNBOOK_RECUPERACION_BACKUP.md`, `docs/PLAN_MEJORAS_APP.md`, `docs/ESTADO_GENERAL.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** tests de caché actualizados a v1014; la suite de dry-run de restauración queda omitida mientras la función esté comentada; el test de endpoints comprueba que la ruta está comentada.
- **Comprobado:** `npm run lint` OK; tests focalizados de fase 5, backups y plan A OK (136 pass). Backend desplegado como **v366**: `backups` responde 200 y `backup-probar-restauracion` devuelve 404 «Endpoint no encontrado».
- **No comprobado:** prueba de restauración real en sandbox (pospuesta).
- **Caché:** `gn-encuestas-v1013` → `gn-encuestas-v1014`.
