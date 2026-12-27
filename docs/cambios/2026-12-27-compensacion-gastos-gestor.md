# Compensación por gastos del compromiso definida por el gestor

Fecha: 2026-12-27

## Cambios aplicados

- La compensación económica por gastos del apartado V.e del documento de compromiso la define el gestor, no la persona voluntaria. Se pide en un modal al **validar el curso y abrir la fase de compromiso** (el enlace y el email de compromiso salen con ese texto ya guardado) y se puede cambiar después en «Editar ficha de voluntariado» mientras el documento no se haya enviado.
- Backend local (`apps-script/Voluntariado.gs`): columna aditiva `compensacion_gastos` (texto normalizado, máximo 160). Se guarda al crear/editar, `voluntarios-validar-curso` la guarda si llega (si no, conserva la de la ficha) y las respuestas públicas `alta-voluntariado-estado` / `alta-voluntariado-validar` la envían.
- Gestor: campo «Compensación por gastos (compromiso)» en la ficha, dato en «Alta y seguimiento», modal al validar el curso y `API.validarCursoVoluntario(id, data)`.
- Web pública (`../main`): el editor del compromiso muestra la compensación como texto de solo lectura (o «Sin límite definido por la asociación») y quita la casilla y el campo editables; mantiene el comportamiento anterior si el backend no envía `compensacion_gastos`.

## Archivos

- `apps-script/Voluntariado.gs` (ignorado por git; desplegado en GN-Backend como versión 403)
- `src/js/dashboard.js` (incluye guarda `el.querySelector` en `_paginarLista` de eventos: dos tests preexistentes fallaban en HEAD), `src/js/api.js`
- `src/sw.js` (`gn-encuestas-v1093` → `gn-encuestas-v1094`) y 10 tests de caché actualizados
- `tests/voluntarios-backend.test.js`, `tests/voluntarios-frontend.test.js`
- `../main/js/compromiso-voluntariado.js`, `../main/js/alta-voluntariado.js`, `../main/css/main.css`, `../main/alta-voluntariado/index.html` (`main.css?v=64`, `compromiso-voluntariado.js?v=4`, `alta-voluntariado.js?v=9`), `../main/CHANGELOG.md`, `../main/MEMORY.md`, `../main/tests/voluntariado-playwright.js`

## Comprobado

- `node --test` focal (voluntarios-backend, voluntarios-frontend y 10 tests de caché): 340 pass, 0 fail.
- `node scripts/tests-de-cambios.mjs --estricto`: 429 pass, 0 fail.
- `npm run lint`: OK.
- `main`: `node --test` 84 pass, 0 fail; `node tests/voluntariado-playwright.js --headless` completo (compensación «Hasta 50 € al mes, con justificantes» visible en el formulario y en el documento, sin casilla ni campo editables; PDF de 1426 KB enviado; sin errores).
- Arnés Playwright local del gestor (11 OK): campo en la ficha, guardado en `compensacion_gastos`, modal al validar el curso con precarga, envío a la API, actualización de la ficha, cierre del modal y aviso del enlace; sin errores JS.
- Arnés Playwright local del editor (15 OK): texto fijado por el gestor como solo lectura y escrito en el documento, compensación vacía con «Sin límite definido por la asociación» y hueco en blanco, y compatibilidad con backend anterior (campos antiguos editables). Sin errores JS.
- No verificado: no se usaron datos reales ni se crearon fichas en producción.

## Backend desplegado (2026-12-27)

- `Voluntariado.gs` subido al proyecto GN-Backend con la API de Apps Script y copia previa del remoto en `backups/gs-presubida-voluntariado-compensacion-2026-12-27/Voluntariado.gs`.
- Versión nueva **403** activada en la implementación fija que usan el panel y la web pública (misma URL; 402 → 403).
- Comprobado: `content?versionNumber=403` tiene `Voluntariado.gs` igual al local y con `compensacion_gastos`; `health` responde 200; `alta-voluntariado-estado` con token inválido devuelve el JSON de error esperado.

## Publicación y comprobación en producción (2026-12-27)

- **Gestor:** commit `a68e873` enviado a `main`; workflow «Deploy a GitHub Pages» y «Auditoría local UI/UX» en `success`. Comprobado que Pages sirve `sw.js` con `gn-encuestas-v1094` y `js/dashboard.js` con `confirmarValidarCursoVoluntario`.
- **Web pública:** commit `9697799` enviado a `main`; workflows «Tests» y «Deploy GitHub Pages» en `success`. Comprobado que `/alta-voluntariado/` sirve `main.css?v=64`, `compromiso-voluntariado.js?v=4` y `alta-voluntariado.js?v=9`, y que el JS contiene los cambios.
- **Prueba en producción (Playwright, respuestas simuladas, sin datos reales):** la compensación del gestor aparece como texto de solo lectura, sin casilla ni campo editables, y se escribe en el documento; el PDF generado (1.450.497 bytes, cabecera `%PDF-`) se envía como `compromiso` y la página muestra la confirmación; con compensación vacía se muestra «Sin límite definido por la asociación.» y el editor cierra bien. Sin errores JS.
- **No comprobado:** el gestor en producción con sesión iniciada (requiere credenciales); no se usaron datos reales ni se crearon fichas.
