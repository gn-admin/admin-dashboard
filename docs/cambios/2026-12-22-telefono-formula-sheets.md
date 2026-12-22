# 2026-12-22 — Teléfono con + en Google Sheets

- **Qué cambia:** los teléfonos se guardan como solo dígitos, sin `+` ni separadores. Google Sheets tomaba un texto que empieza por `+` como fórmula y dejaba `#ERROR!`; el enlace de WhatsApp leía ese valor y se quedaba sin número. Se normaliza al guardar en voluntarios (alta, edición y aprobación), familias, adopciones, socios, apadrinamientos y lista negra, y también en el backend local de voluntariado. El enlace `wa.me` usa el mismo teléfono normalizado. Los formularios muestran vacío un `#ERROR!` antiguo para que se pueda corregir.
- **Archivos:** `src/js/dashboard.js`, `src/js/dashboard-blacklist.js`, `src/sw.js`, 9 tests de caché, `tests/voluntarios-fase4.test.js`, `apps-script/Voluntariado.gs` (local, no versionado), `memory.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/voluntarios-fase4.test.js` (normalización, guardado sin `+`, `#ERROR!` vacío en formularios y WhatsApp) y `tests/voluntarios-backend.test.js` local (alta y edición guardan solo dígitos).
- **Comprobado:** `npm run lint` OK; 330/330 tests dirigidos (voluntariado, caché y relacionados); 3/3 de familia/lista negra en `dashboard.test.js`; `git diff --check` limpio. `dashboard.test.js` completo mantiene los 2 fallos previos de devoluciones de adopciones.
- **No comprobado:** guardado real en Google Sheets y despliegue del backend local; las fichas que ya contengan `#ERROR!` se corrigen al volver a guardar el teléfono.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1051` → `gn-encuestas-v1052`.
