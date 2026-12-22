# 2026-12-22 — WhatsApp del modal de enlace con el teléfono de la ficha

- **Qué cambia:** el botón «Enviar por WhatsApp» del modal de enlace usa el teléfono de la ficha (`https://wa.me/<teléfono>?text=...`) cuando existe. Solo usa dígitos; si tiene 9 cifras añade el prefijo 34, y quita el prefijo `00` internacional. Los números de menos de 10 cifras sin prefijo internacional se descartan. Si la ficha no tiene teléfono válido, el botón mantiene el enlace genérico `https://wa.me/?text=...`.
- **Archivos:** `src/js/dashboard.js`, `src/sw.js` y 9 tests de caché, `tests/voluntarios-fase4.test.js`, `docs/cambios/2026-12-22-whatsapp-telefono-ficha.md`, `memory.md`.
- **¿Necesita tests?:** Sí; prueba nueva en `tests/voluntarios-fase4.test.js` con teléfono, fijo, prefijo internacional, vacío y enlace genérico.
- **Comprobado:** `node --check src/js/dashboard.js`, `npm run lint`, tests dirigidos de voluntariado y de caché; `git diff --check`.
- **No comprobado:** no se ha abierto el enlace de WhatsApp en el navegador con un teléfono real.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1049` → `gn-encuestas-v1050`.
