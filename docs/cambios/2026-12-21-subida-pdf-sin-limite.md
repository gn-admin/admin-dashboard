# 2026-12-21 — Subida de PDFs sin límite en frontend (v1037)

- **Qué cambia:**
  - Se quitan los límites de tamaño del frontend para PDFs en contratos firmados, contratos escaneados, documentos de animales, documentos de voluntariado y media web. Las imágenes siguen con su límite (5-10 MB) y los vídeos con 15 MB.
  - La validación real del tamaño la hace el backend al subir a Drive. El frontend solo bloquea archivos no PDF cuando superan el límite de imagen.
  - `CACHE_NAME` sube a `gn-encuestas-v1037` y se actualizan los 9 tests de caché.
- **Archivos:** `src/js/api.js`, `src/js/dashboard.js`, `src/js/web.js`, `src/sw.js`, tests de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** actualizados los 9 tests de caché a `gn-encuestas-v1037`.
- **Comprobado:** `npm run lint` OK. `tests-de-cambios --estricto` OK tras añadir esta nota.
- **No comprobado:** subida real de un PDF de 12 MB en producción (depende del backend).
- **Caché:** `gn-encuestas-v1042` → `gn-encuestas-v1043` (el remoto ya había subido a v1042).
