# 2026-12-21 — Pulido UI/UX: contadores, auditoría legible y contraste (v1037)

- **Qué cambia:**
  - Contadores en singular/plural real: Web Publicaciones (píldoras y metadatos: «1 privada», «1 pendiente»…), dashboard (solicitudes, familias libres, en acogida, pendientes, encuestas con cola, históricos, Excel, grupos e Irun), históricos («1 de 2 históricos») y Lista negra (personas, registros y manuales).
  - Visor de auditoría: el detalle JSON de campos se muestra como «Campo: antes → después» en una lista legible, con línea limitada a 3 renglones para textos largos, «Ver N campos más» en `<details>` y escape de HTML. Los textos planos y objetos simples también se escapan y se resumen; sin detalle se muestra «—».
  - Contraste AA: `.dash-action-sub` usa `var(--text-muted)` en claro y oscuro (desaparece el aviso axe en tablet/encuestas).
  - Donaciones: el botón de eliminar por fila es discreto (`btn-row-action`, gris y solo se tiñe de rojo al pasar por encima) y tiene `aria-label` con el nombre del donante; el botón de estado vacío usa `mt-2` en vez de estilo en línea.
  - Lista negra: «Anadir» → «Añadir» en cabecera, formulario y títulos.
- **Archivos:** `src/js/dashboard.js`, `src/js/web.js`, `src/js/dashboard-auditoria.js`, `src/js/dashboard-blacklist.js`, `src/js/dashboard-finanzas.js`, `src/css/styles.css`, `src/sw.js`, `.gitignore`, `tests/mejoras-ui-ux-diciembre.test.js`, los 9 tests de caché, `tests/REGISTRO_TESTS.json`, `tests/REGLAS_TESTS.md`, esta nota y `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/mejoras-ui-ux-diciembre.test.js` (10 pruebas: singular/plural en Web, Dashboard y Lista negra; detalle de auditoría con escape, texto plano, objeto simple y sin detalle; contraste `.dash-action-sub` y acción discreta de Donaciones). Actualizados los 9 tests de caché a `gn-encuestas-v1037`.
- **Comprobado:** `node --test tests/mejoras-ui-ux-diciembre.test.js` 10/10; `tests-de-cambios --estricto` 336/336; `npm run lint` OK; `git diff --check` limpio; `npm run auditar:local` 138 vistas · 6 roles · 0 avisos (284 s); axe con Playwright en tablet (820 px) y tema claro sobre `#encuestas`: 0 violaciones graves/críticas (antes fallaba `color-contrast .dash-action-sub`); capturas revisadas en escritorio y móvil de auditoría, donaciones, publicaciones y encuestas, sin errores de consola.
- **Producción:** commit `fa7a0b9` en `main` (2026-12-21); GitHub Pages sirve `gn-encuestas-v1037` con el CSS y los JS nuevos (`aud-detalle`, `aud-cambio`, `_plural`, «Añadir»); `health` del backend 200.
- **No comprobado:** lector de pantalla real; datos reales de producción; estado hover del botón de eliminar no capturado en imagen.
- **Caché:** `gn-encuestas-v1036` → `gn-encuestas-v1037`.
