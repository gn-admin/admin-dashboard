# 2026-12-21 — Esqueletos solo en la zona que carga (v1036)

- **Qué cambia:**
  - Al volver a una pantalla que ya tiene contenido, el esqueleto de carga ya no sustituye toda la pantalla: se conservan cabecera, pestañas, filtros, barras y contadores, y solo se cambia la zona de datos por un bloque esqueleto (`_esqueletoEnZonaDatos` / `_ponerEsqueletoCarga` en `src/js/dashboard.js`).
  - El bloque esqueleto tiene la forma del contenido: filas de tabla para listas, tarjetas de animales para `animales`, y tarjetas KPI + paneles para los hubs (`socios`, `voluntarios`, `acogidas`, `adopciones`, `apadrinamientos`). Reserva altura (`.esqueleto-bloque`, `min-height: 320px`) para que no se desplace nada y usa los tokens `--skeleton-base`/`--skeleton-shine` (claro y oscuro).
  - `_cabeceraConBloques` (encuestas, reportes, push, apadrinamientos, finanzas y similares) también conserva la cabecera, filtros y barras existentes y sustituye solo la zona de datos cuando la pantalla ya estaba pintada.
  - Las pantallas con esqueleto propio (`web`, `web-publicaciones`, `web-consultas`, `irun`, `milanuncios`, `backups`) siguen pintando su esqueleto solo en la zona de datos.
- **Archivos:** `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js`, `tests/mejoras-panel-rendimiento.test.js` y los 9 tests de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** 3 pruebas nuevas en `tests/mejoras-panel-rendimiento.test.js` (conservar chrome y cambiar solo datos en tabla, animales y hub; no usar esqueleto completo con contenido previo). Actualizados los 9 tests de caché a `gn-encuestas-v1036`.
- **Comprobado:** `tests-de-cambios --estricto` y `npm run lint` OK. `test-results/verificar-esqueletos-bloque.mjs` en local (`127.0.0.1:8080`) sobre `socios-activos`, `animales`, `voluntarios-activos`, `socios` y `web-publicaciones`: esqueleto solo dentro de la zona de datos, mismos nodos de cabecera/filtros/barras, `dx=0.00` y `dy=0.00` durante la animación, sin overflow horizontal, animación `skeletonShimmer` y colores distintos en claro (`rgb(233,237,240)`) y oscuro (`rgb(27,42,33)`), y 0 errores de consola.
- **No comprobado:** lector de pantalla real y capturas visuales.
- **Producción:** commit `8698090` en `main`; GitHub Pages sirve `gn-encuestas-v1036` y la misma verificación en `https://gn-admin.github.io/admin-dashboard/` da todo OK (0 fallos, 0 errores de consola).
- **Caché:** `gn-encuestas-v1035` → `gn-encuestas-v1036`.
