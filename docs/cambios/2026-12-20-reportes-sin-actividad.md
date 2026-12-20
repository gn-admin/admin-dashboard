# 2026-12-20 — «Reportes» sin actividad y sin descartar 2025

- **Qué cambia:** «Reportes y actividad» pasa a llamarse «Reportes». Se quita el bloque «Registro de actividad» de esa pantalla, la tarjeta «Mantenimiento» (descartar solicitudes de 2025) y la pantalla oculta `#actividad` (ruta, render, permisos, enlaces y código de la tabla/filtro/exportación). El registro de actividad queda solo en el Visor de auditoría; en el inicio, «Actividad reciente» y sus accesos quedan para quien puede ver auditoría y enlazan a `#auditoria`. Se mantienen KPIs, analítica, memoria anual y exportaciones PDF.
- **Archivos:** `src/js/dashboard.js`, `src/js/dashboard-actividad.js`, `src/js/app.js`, `src/sw.js`, `src/index.html`, `tests/cobertura.test.js`, `tests/dashboard.test.js`, `tests/presupuestos-peticiones.test.js`, `tests/sync-vistas.test.js`, tests de caché, `docs/ESTADO_GENERAL.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** caché a v1015; retirados los tests de `_renderActividadTabla` y `_restantes2025`; Reportes refresca 7 listas; `renderActividad` ya no existe; `#actividad` fuera de las páginas sincronizadas; home carga `actividad` solo con permiso de auditoría.
- **Comprobado:** `npm run lint` OK; tests focalizados en verde salvo el fallo preexistente de «recordatorios: autor visible».
- **No comprobado:** revisión visual en navegador.
- **Caché:** `gn-encuestas-v1014` → `gn-encuestas-v1015`.
