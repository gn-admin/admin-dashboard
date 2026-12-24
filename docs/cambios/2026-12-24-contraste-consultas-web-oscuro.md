# 2026-12-24 — Contraste AA de los enlaces de contacto en Consultas web (modo oscuro)

- **Qué cambia:** `.webc-contacto-link` (email y teléfono clicables de cada consulta) usaba `--primary-text` (#063015), un verde muy oscuro pensado para fondo claro. En modo oscuro, sobre la tarjeta `#111b15`, daba 1,21:1 y `auditar:ui` marcaba 3 fallos AA (escritorio, tablet y móvil). Se añade `html[data-theme="dark"] .webc-contacto-link { color: #7ce3a4; }`, el mismo verde claro de los acentos activos en oscuro. Contraste resultante: ~11,3:1 sobre `#111b15` (AA y AAA).
- **Archivos:** `src/css/styles.css`, `src/sw.js` (`gn-encuestas-v1067` → `gn-encuestas-v1068`), 9 tests de caché, `tests/mejoras-ui-ux-diciembre.test.js`, `docs/ESTADO_GENERAL.md`, `memory.md`, esta nota.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `mejoras-ui-ux-diciembre.test.js`: el enlace de contacto de Consultas web conserva el token claro y tiene una regla oscura cuya relación de contraste con `--surface` oscuro supera 4,5:1. 9 tests de caché a `gn-encuestas-v1068`.
- **Comprobado en local:** `node --test` de `mejoras-ui-ux-diciembre`, `mejoras-panel-rendimiento`, `mejoras-tablas-confirm-docs`, los 9 tests de caché y `recordatorios-pagina`: 182/182; `node scripts/tests-de-cambios.mjs --estricto`: 369 pruebas, 0 fallos; `node --check src/sw.js` OK; `npm run lint` OK; `git diff --check` OK.
- **Pendiente:** commit, push y deploy de Pages; repetir `auditar:ui` en producción para confirmar que los 3 fallos de `web-consultas` desaparecen.
