# 2026-12-22 — Revisión de acciones que requieren doble clic

- **Qué cambia:** todas las acciones (abrir/cerrar modales, formularios, PDFs) funcionan con un solo clic. Todos los modales usan `_prepararModalParaAbrir` al abrir y `_cerrarModalConSalida` al cerrar, con guard `opening` y orden `_modalScrollLock` → `_modalRemove` → `_modalRestoreFocus`.
- **Archivos:** `src/js/dashboard.js` (contrato, preview, perfil), `src/js/web.js` (preview y `web-gen-datos-modal`), `src/sw.js` y 9 tests de caché, `memory.md`.
- **¿Necesita tests?:** No; los tests existentes (`mejoras-panel-rendimiento.test.js`, `mejoras-ui-ux-diciembre.test.js`) ya validan el patrón.
- **Comprobado:** `npm run lint` OK; `mejoras-panel-rendimiento.test.js` 10/10; `sync-version.test.js` 24/24; 9 tests de caché OK salvo 2 fallos previos de backend (`fase5-plan-a`, orden de vídeos).
- **No comprobado:** subida real de PDF 12 MB al backend (requiere redesplegar `Config.gs`; producción aún responde «máx. 5 MB»).
- **Caché:** `CACHE_NAME` `gn-encuestas-v1044` → `gn-encuestas-v1046`.
