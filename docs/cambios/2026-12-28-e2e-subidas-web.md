# 2026-12-28 — E2E de subidas en el gestor web

- **Qué cambia:** nuevo E2E con Playwright para las subidas del gestor web: portada y galería de una publicación de animal y documento de una publicación de grupo. Crea borradores temporales, sube los archivos desde el formulario, guarda y comprueba por API que la media queda guardada; después elimina archivos y borradores.
- **Archivos:** `scripts/e2e-web-subidas.mjs`, `package.json` (`test:e2e:subidas`), `.gitignore`, `tests/REGISTRO_TESTS.json`.
- **¿Necesita tests?:** Manual (E2E real con navegador y backend).
- **Tests preparados:** `scripts/e2e-web-subidas.mjs` (sin test unitario; la lógica del diff no cambia).
- **Comprobado:** ejecución real contra `http://127.0.0.1:8080` y backend de producción: 27 comprobaciones en verde, archivos y borradores temporales eliminados. `npm run lint` y `node --check`.
- **No comprobado:** ejecución contra el panel publicado (`PROD_URL`); el script lo acepta pero se probó contra el panel local.
- **Caché:** sin cambios (`CACHE_NAME` no cambia; no se toca JS del panel).
