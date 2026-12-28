# Revisión UI en escritorio, tablet y móvil: contraste y tamaño de toque

## Motivo

Revisión completa en navegador real con datos de producción (solo lectura) y arnés local.
La auditoría local quedó verde (138 vistas, 6 roles, 0 avisos).
La auditoría con datos reales encontró contraste bajo en paginación y en el contador de «Hoy», y enlaces de contacto de la lista negra de 20 px de alto.

## Cambios (`src/css/styles.css`)

- `.pagina-btn.is-active`, `.hoy-card-count`, `.voluntario-fase.done span`, `.voluntario-fase.active span`, `.web-evento-paso.is-active`, `.vol-step.done .vol-step-dot`, `.subidas-panel-count`, `.scroll-to-top`, `.skip-link` y `.foto-hero-edit`: fondo `var(--primary)` → `var(--primary-hover)` (`#15863D`) para pasar de 2,20:1 a 4,66:1 con texto o icono blanco.
- `.pagina-puntos`: color `var(--gray-400)` → `var(--gray-600)` (de 2,46:1 a más de 9:1).
- `.bl-card-contacto-item`: `min-height: 24px` para cumplir el mínimo de toque (24×24 px).

## Caché y tests

- `CACHE_NAME`: `gn-encuestas-v1104` → `gn-encuestas-v1105`.
- Tests de versión de caché actualizados.
- `tests/diseno.test.js`: comprobaciones de contraste de paginación/«Hoy» y de `min-height` en lista negra.

## Comprobado

- `node --test tests/diseno.test.js tests/paginacion-hoy.test.js tests/mejoras-ui-ux-diciembre.test.js` y tests de versión.
- Reauditoría focalizada en `animales` y `blacklist` a 1440/820/390 px en claro y oscuro.
