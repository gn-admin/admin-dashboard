# 2026-12-23 — Topbar: buscador visible, cuenta solo en móvil y frescura a la derecha

- **Qué cambia:**
  - En tablet y escritorio la barra superior muestra un campo de búsqueda («Buscar animales, familias, adopciones…» con atajo `Ctrl K`) en vez del icono suelto. Al pulsarlo o enfocarlo abre el mismo modal de búsqueda global. En móvil se mantiene el botón con icono.
  - El icono de perfil (`#profile-btn`) queda solo en móvil. En tablet y escritorio se quita de la cabecera porque la cuenta y la guía ya están en el menú lateral y en el menú de más acciones.
  - «Actualizado ahora» y el botón de actualizar pasan de la izquierda al lado derecho de la barra, junto a las alertas.
- **Archivos:** `src/index.html`, `src/css/styles.css`, `src/js/dashboard.js`, `src/sw.js` (`gn-encuestas-v1058` → `gn-encuestas-v1060`), 9 tests de caché, `docs/ESTADO_GENERAL.md`, `docs/PLAN_MEJORAS_APP.md`, `memory.md`.
- **Revisión posterior (misma fecha):** se quita la regla duplicada `.profile-btn` en `@media (min-width:768px)` (basta el `display:none` base), el `id` sin uso del campo de búsqueda y el listener de foco que reabría el modal al restaurar el foco al cerrarlo. Ahora el campo abre con clic o con Enter/Espacio y el modal se cierra sin reabrirse; la tecla `Ctrl K` usa 11 px.
- **Corrección tras el deploy (misma fecha):** la auditoría local UI/UX del commit `1b6fed3` falló con 92 avisos: en escritorio y tablet el campo `input.topbar-search-input` medía 19 px de alto (menos de 24 px, WCAG 2.2). Ahora `.topbar-search-input` ocupa `height: 100%` y `min-height: 24px`, sin padding, para que el campo pinte 32 px dentro de la barra de 34 px. `CACHE_NAME` `gn-encuestas-v1062`.
- **¿Necesita tests?:** Sí; tests de caché y comprobación en navegador de los tres anchos.
- **Comprobado:** `node --check src/js/dashboard.js`; `npm run lint`; tests de `busqueda-global`, `topbar-alertas` y los 9 de caché; `node scripts/tests-de-cambios.mjs --estricto`; en navegador local (1440, 768 y 390 px): perfil oculto en 1440/768 y visible en 390, campo de búsqueda visible en 1440/768 (abre el modal y enfoca el campo) y botón en 390, «Actualizado ahora» y actualizar dentro de la zona derecha junto a alertas, sin errores de consola.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1058` → `gn-encuestas-v1060` (v1059 topbar, v1060 revisión).
