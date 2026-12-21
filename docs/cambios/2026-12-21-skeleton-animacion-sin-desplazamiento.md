# 2026-12-21 — Animación de skeletons sin desplazamiento

## Causa
- Tres skeletons usaban `animation: skeletonShimmer`, cuyos fotogramas mueven la caja entera con `transform: translateX(-100%)` → `translateX(100%)`. Esos elementos son a la vez fondo y forma (no tienen `::after` recortado con `overflow: hidden`):
  - menú lateral (`.nav-skel-item`, `.nav-skel-section`),
  - barra inferior (`.nav-skel-tab`),
  - ficha de voluntariado y aviso de publicación (`.vol-skel-avatar`, `.vol-skel-icon`, `.vol-skel-dot`).
- Al animarse, la pieza salía de su contenedor hacia la derecha. El degradado ya estaba preparado con `background-size: 200% 100%`, pero la animación no movía el fondo.

## Fix
- Nuevo `@keyframes skeletonSweep` que anima `background-position` (200% → -200%) y no toca `transform`. Aplicado a los skeletons de menú, barra inferior y ficha de voluntariado.
- Los skeletons de contenido (`.skeleton-line`, `.skeleton-chip`, `.skeleton-thumb`, etc.) siguen con `skeletonShimmer` sobre `::after`, recortado por `overflow: hidden` del padre: no mueven la caja.
- `prefers-reduced-motion` cubre también los skeletons de la ficha de voluntariado.
- `CACHE_NAME` sube a **gn-encuestas-v1033** y se actualizan los 9 tests de caché.

## Comprobado
- `node test-results/comprobar-skeleton-animacion.mjs`: con el CSS local servido, todos los skeletons (menú, pestañas, avatar/icono/punto de voluntariado y línea/chip de contenido) mantienen `dx = 0` y `dy = 0` durante 1,4 s de animación; sin desbordes del menú lateral.
- Dirigidos (9 de caché + `diseno` + `web-media-cards`): 231/231. `npm run lint` OK.
