# 2026-12-21 — Transiciones de salida en modales restantes (v1044)

- **Qué cambia:**
  - Los modales de confirmación, tutorial, perfil y vista previa de publicación usan la misma salida suave que los modales de formulario e información: `_prepararModalParaAbrir` al abrir y `_cerrarModalConSalida` al cerrar, con `is-closing` y ocultado a los 160 ms (o al instante con movimiento reducido).
  - Se conserva la captura de foco, el bloqueo de scroll, la pila de modales y el cierre con Escape.
  - `CACHE_NAME` sube a `gn-encuestas-v1044` y se actualizan los 9 tests de caché.
- **Archivos:** `src/js/dashboard.js`, `src/js/web.js`, `src/sw.js`, tests de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** actualizados los 9 tests de caché a `gn-encuestas-v1044`.
- **Comprobado:** `npm run lint` OK.
- **No comprobado:** verificación visual en navegador de todos los modales.
- **Caché:** `gn-encuestas-v1043` → `gn-encuestas-v1044`.
