# 2026-12-22 — Galería: fotos y vídeos ordenados en una sola lista

- **Qué cambia:** el gestor pinta las fotos y los vídeos de la galería en una sola lista de tarjetas (arrastrar o flechas ↑↓). Al guardar, los vídeos llevan un `order` decimal (`fotos_antes - 0.5`) y los textos de vídeo pasan a `título|url|orden`; el formato antiguo `título|url` se sigue leyendo y deja el vídeo al final. El backend conserva `order` en los vídeos (lista blanca) y la web ordena el mosaico mezclado por `order`.
- **Archivos:** `src/js/web.js`, `src/js/dashboard-web.js`, `apps-script/WebPublicaciones.gs` (local, no versionado), `src/sw.js`, `tests/web-media-cards.test.js`, `tests/fase5-plan-a.test.js`, tests de caché, `memory.md`. En `../main`: `js/post-template.js`, `post/index.html`, `scripts/prerender-paginas.js`, `CHANGELOG.md`, `MEMORY.md`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `web-media-cards.test.js` (order en vídeos y en la lista mezclada; acción `moverPiezaGaleriaWeb`), `fase5-plan-a.test.js` (`webVideosSeguros` y `webNormalizarFicha` conservan `order`), tests de caché a `gn-encuestas-v1041`.
- **Comprobado:** tests dirigidos OK (193/193). Prueba sintética de la plantilla: 3 fotos y 2 vídeos con `order` `0.5` y `2.5` salen intercalados; sin `order`, el vídeo queda al final. `prerender.js --dry` OK.
- **No comprobado:** arrastrar tarjetas en el navegador real del panel; orden mezclado en una publicación guardada de verdad tras desplegar el backend.
- **Caché:** `CACHE_NAME` `gn-encuestas-v1040` → `gn-encuestas-v1041`.
