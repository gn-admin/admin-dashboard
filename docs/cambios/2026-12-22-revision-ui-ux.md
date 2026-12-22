# 2026-12-22 — Revisión UI/UX del gestor (escritorio, tablet y móvil)

- **Qué cambia:** revisión general con `auditoria-local-ui.mjs` (46 rutas × 3 anchos + 6 roles) y prueba dirigida del formulario de galería unificada en 1440, 820 y 390 px.
- **Correcciones:**
  - Contraste: `.empty-state p` pasa de `--gray-400` a `--gray-500` (fallo axe `color-contrast` en `#acogidas-activas` en escritorio).
  - Galería unificada: etiquetas visibles «Título» y «Enlace» en las tarjetas de vídeo; el foco se queda en la pieza movida tras pulsar ↑/↓; ayuda de tamaño corregida a «Máximo 10 MB por foto» (límite real).
- **Arnés de auditoría:** `scripts/auditoria-local-ui.mjs` termina las animaciones CSS de entrada antes de medir/axe; a mitad de `fadeIn` (250 ms) axe marcaba contrastes falsos de forma intermitente.
- **Comprobado:** `auditoria-local-ui.mjs` 138 vistas, 0 avisos; pruebas dirigidas (galería, caché, CSS y web) OK; formulario de galería sin desbordes, sin textos < 11 px ni controles < 24 px en los tres anchos; mover vídeo reordena y conserva el foco.
- **No comprobado:** guardado real contra Apps Script; backend de `order` pendiente de desplegar.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1041` → `gn-encuestas-v1042`.
