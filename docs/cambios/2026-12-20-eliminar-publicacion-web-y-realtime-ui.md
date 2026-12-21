# 2026-12-20 — Eliminar publicaciones web y mejoras de tiempo real/UI

- **Qué cambia:**
  - El gestor web permite eliminar borradores de eventos, recuerdos y finales felices desde el menú «Más» de cada fila, con confirmación modal (`Dashboard._confirm`) antes de borrar. Publicadas y retiradas no se pueden eliminar (siguen el flujo de retirar/restaurar).
  - Tiempo real: el toggle de superadmin lleva `aria-pressed` y pide confirmación modal antes de desactivarlo.
  - `_DOMINIO_DE_LISTA` cubre todos los dominios de `DATA_DOMINIOS` (`estados`/`surveys` → `encuestas`, `notas`, `contenido`).
  - `_vistaRefresco` añade `milanuncios` e `irun` (se refrescan al cambiar `animales`).
  - Empty states con CTA en backups («Generar backup») y en Milanuncios/Irun («Revisar ahora»).
  - La delegación `eliminarWebGrupo` conserva el título del grupo para el modal.
- **Archivos:** `src/js/web.js`, `src/js/dashboard.js`, `src/js/dashboard-web.js`, `src/js/dashboard-backups.js`, `src/css/styles.css`, `src/sw.js`, `tests/web.test.js`, `tests/realtime-fase2.test.js`, `tests/realtime-fase3.test.js`, `tests/sync-vistas.test.js`, `tests/backups-panel.test.js`, `tests/fase5-plan-a.test.js`, `tests/milanuncios-ui.test.js`, `tests/papelera.test.js`, `tests/plan-a-cierre.test.js`, `tests/push-panel.test.js`, `tests/recordatorios-pagina.test.js`, `docs/AUDITORIA_REALTIME_UIUX.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/web.test.js` (botón eliminar solo en borradores, confirmación modal y cancelación, delegación), `tests/realtime-fase2.test.js` (`aria-pressed`, confirmación al desactivar, activar sin confirmación), `tests/realtime-fase3.test.js` (caída de RTDB y vuelta al ritmo de sondeo), `tests/sync-vistas.test.js` (Milanuncios/Irun y cobertura de dominios), y actualización de `CACHE_NAME` a v1030 en los 9 tests de caché.
- **Comprobado:** `npm test` 2633 pass / 6 skip / 0 fail; `node scripts/tests-de-cambios.mjs --estricto` 359/359 pass; `npm run lint` OK. Prueba funcional local con Playwright contra el backend real usando un evento `ZZ TEST` en borrador: aparece «Eliminar borrador», el modal explica que no se puede deshacer, cancelar conserva la publicación, confirmar la borra en backend y la fila desaparece de la UI sin errores de consola; resto limpiado (0 restos `ZZ TEST`).
- **No comprobado:** el toggle de tiempo real en UI real (no hay usuario `superadmin` de prueba) y los endpoints `realtime-config` en el backend desplegado (siguen pendientes de desplegar `apps-script/`). `backups`, `papelera`, `push` y el resto de pantallas sin dominio de sync conservan el sondeo.
- **Caché:** `gn-encuestas-v1029` → `gn-encuestas-v1030`.
