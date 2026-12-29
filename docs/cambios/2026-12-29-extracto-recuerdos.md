# Extracto automático de recuerdos sin cortar palabras

## Motivo

El extracto automático de un recuerdo (también los de prensa) se cortaba a 160 caracteres aunque quedara a mitad de palabra o de frase. El backend ya corta en fin de frase o en palabra completa (`webExtractoAutomatico`); el gestor tenía que usar la misma regla para que la vista previa y la publicación coincidan.

## Cambio

- `src/js/web.js` (`Web.extractoRecuerdo`): hasta 160 caracteres de texto plano. Si cabe un fin de frase de al menos 60 caracteres, corta ahí; si no, en la última palabra completa; si no hay espacios, corta a 160.
- `apps-script/WebPublicaciones.gs` (`webExtractoAutomatico`): misma lógica en el backend local (no versionado). Ya está en producción con el backend v417/v418.
- `CACHE_NAME`: `gn-encuestas-v1110` → `gn-encuestas-v1111`; 10 tests de versión de caché actualizados.

## Tests

- `tests/publicaciones-gestor.test.js`: meta description del recuerdo, noticia de prensa, corte en palabra completa y corte a 160 sin espacios.
- `tests/fase5-plan-a.test.js`: prueba del extracto del backend local (`webExtractoAutomatico`).
- `docs/cambios/2026-12-29-backup-diario-limpieza-lunes.md`: nota del backup diario y limpieza de los lunes (backend v418).

## Comprobado

- `node --test tests/publicaciones-gestor.test.js tests/fase5-plan-a.test.js tests/irun-informe-ui.test.js tests/paginacion-hoy.test.js`: 108/108.
- `node scripts/tests-de-cambios.mjs --estricto`: 395/395.
- `npm run lint`: OK.
- Publicado en `main` (commit `5072ca0`): workflows «Deploy a GitHub Pages» y «Auditoría local UI/UX» en success. Pages sirve `sw.js` v1111 y `js/web.js` idéntico al commit; en el navegador publicado el extracto y el formulario «Nuevo recuerdo» dan la primera frase completa, Irun sigue funcionando y no hay errores. Backup en producción verificado por API (diario 0:00, relevo 5 min, limpieza semanal activa, 1 copia).
