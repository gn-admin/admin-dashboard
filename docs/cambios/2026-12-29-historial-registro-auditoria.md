# 2026-12-29 — Botón «Historial de cambios» en las fichas de animal, socio y voluntario

- **Qué cambia:** las fichas de animal, socio y voluntario añaden un botón «Historial de cambios» (visible solo para quien puede abrir la auditoría). Abre un modal con las entradas de auditoría de ese registro (mismo `registro_id` y entidades de su tipo), ordenadas de más reciente a más antigua, y un enlace «Ver en el visor completo» que lleva a `#auditoria`. La búsqueda de la API de auditoría acepta ahora `q`, `accion`, `desde` y `hasta` como parámetros opcionales.
- **Archivos:** `src/js/dashboard-auditoria.js`, `src/js/dashboard.js`, `src/js/api.js`, `src/css/styles.css`, `src/sw.js` (`gn-encuestas-v1111` → `gn-encuestas-v1112`), 10 tests de versión de caché, `tests/plan-a-cierre.test.js`, `tests/historial-registro.test.js` (nuevo), `tests/REGISTRO_TESTS.json`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/historial-registro.test.js` cubre el botón y su permiso, el filtro exacto por registro y entidad, el modal con carga, datos, vacío y error, el enlace al visor, la navegación, los estilos y los parámetros de `API.getAuditoria`. `tests/plan-a-cierre.test.js` actualiza la firma de `getAuditoria` y la caché.
- **Comprobado:** `node --test tests/historial-registro.test.js tests/plan-a-cierre.test.js tests/mejoras-ui-ux-diciembre.test.js tests/diseno.test.js` (103/103), `node scripts/tests-de-cambios.mjs --estricto` (507/507) y `npm run lint` OK.
- **No comprobado:** el botón en el navegador con datos reales. El backend ya admite el filtro `q` en `GET auditoria`; no hace falta desplegar nada nuevo. Sin commit ni despliegue.
- **Caché:** `gn-encuestas-v1111` → `gn-encuestas-v1112`.
