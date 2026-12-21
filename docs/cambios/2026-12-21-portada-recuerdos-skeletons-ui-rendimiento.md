# 2026-12-21 — Portada en recuerdos, esqueletos, UI, contraste por roles y rendimiento

- **Qué cambia:** el botón «Subir foto» de portada de recuerdos/eventos vuelve a abrir el selector (recibía el prefijo `we` como texto y buscaba el input `web-file-portada`). Los esqueletos de carga se renuevan con la forma real de cada pantalla, brillo por compositor y tokens para tema oscuro. La tarjeta de portada y los campos del formulario ganan foco, hover y contraste. Las listas y tarjetas usan miniaturas más ligeras de Drive (`sz=w160/320/480`) y `decoding="async"`.
- **Contraste (auditoría por roles):** `.pipeline-value` y `.bar-chart-value` pasan a `--gray-500`; `.irun-note` a `--gray-600`; `.irun-banner-icon` a `#b45309`. Reglas nuevas de tema oscuro para `.bar-chart-value`, `.bar-tooltip`, `.irun-banner`, `.irun-banner-icon` y `.irun-note`.
- **Archivos:** `src/js/web.js`, `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js`, `tests/web-media-cards.test.js`, tests de caché actualizados a `gn-encuestas-v1032` y pruebas nuevas de roles (`tests/permisos-roles*.test.js`, si aplica).
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/web-media-cards.test.js` (botón de portada con prefijo `we` y `_miniaturaMedia`); expectativas de `CACHE_NAME` actualizadas en 9 tests; `tests/diseno.test.js` sobre los tokens de contraste.
- **Comprobado:** batería dirigida 812/812, tests de `web-media-cards` + `diseno` 83/83, `npm run lint` OK. Auditoría por roles en producción: matriz de permisos correcta para admin, coordinador, voluntario, consulta y revocado; UI revisada en escritorio, tablet y móvil sin desbordes, textos <11 px, controles <24 px ni errores de consola.
- **No comprobado:** la interacción de subir portada en un navegador real con datos reales. La cuenta de tesorería `gn.test.tesoreria@example.test` devuelve `INVALID_LOGIN_CREDENTIALS` en Firebase; no se pudo probar su login real (sí su menú simulado).
- **Caché:** `gn-encuestas-v1031` → `gn-encuestas-v1032`.
