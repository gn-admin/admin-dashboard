# 2026-12-22 — Clic y toque único en móvil y escritorio

- **Qué cambia:** `html, body` usan `touch-action: manipulation` para que un toque active botones, enlaces y tarjetas sin el retardo de doble toque, manteniendo el pellizco para ampliar. En dispositivos táctiles (`hover: none`, `pointer: coarse`) se anulan las elevaciones `:hover` con `transform` en tarjetas y botones, porque en Safari iOS el primer toque aplica el hover, el objetivo se desplaza bajo el dedo y puede hacer falta un segundo toque.
- **Archivos:** `src/css/styles.css`, `src/sw.js`, 9 tests de caché, `docs/cambios/2026-12-22-clic-toque-unico.md`, `memory.md`.
- **¿Necesita tests?:** Manual en iPhone/iPad real.
- **Tests preparados:** no se añaden tests nuevos; la auditoría sintética `test-results/auditar-clic-unico.mjs` recorre menús, modales, formularios, galería, tarjetas y fichas en escritorio (1280×900) y móvil (390×844).
- **Comprobado:** `auditar-clic-unico.mjs` (todas las secciones OK, sin errores JS), `npm run lint`, tests de caché y `mejoras-panel-rendimiento.test.js`.
- **No comprobado:** el comportamiento real de Safari iOS (hover táctil); no se pudo reproducir un control concreto que pidiera doble clic en escritorio con los datos sintéticos.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1050` → `gn-encuestas-v1051`.
