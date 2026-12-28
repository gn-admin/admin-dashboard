# Vídeos de TikTok e Instagram sin zoom ni recorte en móvil

## Motivo

En pantallas de móvil con poca altura el reproductor de TikTok/Instagram se veía recortado o «zoomeado» al reproducir, aunque la galería se viera bien.

Causas encontradas en el visor:

- **Visor de galería (`#pub-galeria`):** `.pub-galeria-embed .pub-embed` tenía `max-height` (`82vh` / `74vh` en móvil) pero mantenía el `width` al 100 %, de modo que en un móvil de 375×667 el iframe de TikTok quedaba en 341×491,6 (proporción 0,69) en vez de 9:16. El reproductor de TikTok ajusta su tarjeta a la altura disponible y recorta el vídeo. Ahora el ancho se calcula también desde la altura disponible (`calc(82dvh * 16 / 9)` para 16:9 y `calc(82dvh * 9 / 16)` para verticales, y `74dvh` en móvil), manteniendo la proporción sin usar `max-height` sobre el iframe. También se corrige `.pub-galeria-drive` con el mismo criterio para que no deforme el reproductor de Drive.
- **Instagram vertical:** usaba un marco 4:5. Como la cabecera del embed ocupa unos 54 px, el vídeo (4:5 dentro del iframe) se salía por abajo y se recortaba. TikTok e Instagram comparten ahora marco vertical 9:16 (`width: min(100%, 380px)`), con lo que el vídeo completo queda visible en detalle y en galería.

## Cambios

- `src/css/publico.css`: ancho acotado por altura disponible en `.pub-galeria-embed` y `.pub-galeria-drive`; TikTok e Instagram con marco común 9:16 y `width: min(100%, 380px)`.
- `src/sw.js`: `CACHE_NAME` de `gn-encuestas-v1106` a `gn-encuestas-v1107` (el CSS está precacheado y sin subir la caché los usuarios con el service worker antiguo seguirían viendo el CSS anterior).
- 10 tests de versión de caché actualizados a `gn-encuestas-v1107`.
- `tests/publicaciones-publico.test.js`: pruebas de regresión de las reglas CSS (marco 9:16 común, ancho calculado con `dvh` y ausencia de `max-height` en los iframes de galería).

## Comprobado

- `node --test` dirigido (publicaciones-publico, publico, publico-embed y los 10 tests de versión de caché): 277 pass, 0 fail.
- Playwright a 360×640, 375×667, 390×844, 1440×900 y 844×390 (vertical): iframe y tarjeta de TikTok/Instagram mantienen proporción 9:16 en detalle y en galería, sin desbordes; en 375×667 la galería pasa de 341×491,6 a 275,6×493 (0,5625). En 1440×900 y 844×390 el vídeo de galería se limita por altura y queda centrado.
- `git diff --check`: limpio.

## Pendiente fuera de este repo

El visor de `admin-dashboard` (`publico.html`) es la referencia/simulación. La web publicada en `www.gruponebak.net` usa los estilos y la plantilla del proyecto externo `main` (no tocado desde aquí): para que el arreglo llegue al dominio público hay que replicar allí el mismo criterio de ancho limitado por altura en el marco de vídeo/galería y el marco 9:16 para Instagram, sin recortar la altura del iframe con un ancho fijo.
