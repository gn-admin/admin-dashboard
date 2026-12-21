# 2026-12-21 — Fix «El registro ha cambiado desde que lo abriste» al guardar recuerdos

## Causa
- El backend desplegado en producción (Apps Script v372) tenía una versión antigua de `WebPublicaciones.gs`: `webGuardarFilaPublicacion` asignaba a `registro.version` un UUID nuevo **antes** de llamar a `updateSheetRow`. `updateSheetRow` comparaba ese UUID con la versión real de la hoja y lanzaba el conflicto `El registro ha cambiado desde que lo abriste. Recarga antes de guardar.` en **cualquier** edición con `id`.
- Al crear un recuerdo con portada, el gestor crea primero un borrador (da `id` y `version`) y el guardado final ya es una edición: por eso el alta con imagen fallaba siempre.
- El código local ya tenía la corrección (`WebPublicaciones.gs`, `webVersionNueva` / `_escribirVersionFilaPublicacion_`), pero no se había subido a Apps Script.

## Fix
- Subido `apps-script/WebPublicaciones.gs` local a GN-Backend y publicado como versión **373** (misma URL de implementación). Incluye también `webGenerarDescripcionRecuerdo` (Groq).

## Comprobado
- Local: `node --test tests/web-backend.test.js` 190/190 (incluye «editar un evento con la versión correcta guarda y renueva el token» y el rechazo con versión antigua).
- Producción:
  - Reproducido antes del despliegue: `POST web-eventos` con `id`+`version` devolvía `No se pudo guardar la publicación — El registro ha cambiado desde que lo abriste. Recarga antes de guardar.`
  - Tras desplegar v373 (`test-results/verificar-fix-recuerdo-prod.mjs`): alta de recuerdo, edición con `id`+`version`, y flujo UI real (Nuevo recuerdo → guardar → reabrir → editar → guardar) en verde, contra producción y contra el frontend local (`127.0.0.1:8080`). Publicaciones de prueba borradas; sin restos.
