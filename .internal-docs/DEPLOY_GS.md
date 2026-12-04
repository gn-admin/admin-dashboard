# Despliegue del lote `.gs` y rollback

> **Estado (2026-12-04):** el lote actual está desplegado en la **versión 158**; su contenido coincide con `Code.gs`, `Voluntarios.gs`, `WebPublicaciones.gs` y `Push.gs` locales. No se creó versión nueva porque no había cambios de contenido. Las comprobaciones funcionales y el gate siguen pendientes de token. Este runbook sirve para repetir el despliegue con seguridad, verificar el contrato y volver a la versión anterior si el gate falla.
>
> **Sin secretos:** aquí se usan `<DEPLOY_ID>`, `<VERSION>`, `<COMMIT>` y `<API_URL>`. Los valores reales viven en `.env`, en las propiedades del script o en `.internal-docs/`, nunca en este documento ni en capturas.
>
> **Runbooks específicos de esta entrega:** §8, cierre de apadrinamientos al registrar una baja; §9, lote del gestor Web (`con_publicacion`, orden en servidor y eco de contadores). Los dos preparados y **no ejecutados**.

## 1. Alcance y regla de oro

- Aplica al **Web App de Apps Script** (`Code.gs`, `WebPublicaciones.gs`, `Config.gs`), no al deploy de GitHub Pages.
- Producción se sirve siempre desde una **versión concreta**, nunca desde `HEAD`.
- El gate `contract-smoke` es **solo lectura**: no publica, no guarda, no retira y no dispara GitHub.
- El token es **obligatorio** para el gate y va **solo** en `?token=`; no se pega en el chat, en el runbook ni en capturas.
- Las columnas nuevas son **aditivas**: el backend las crea al vuelo. Un rollback de código no las borra ni requiere migración.

## 2. Preflight (antes de tocar el despliegue)

1. **Fijar el commit**
   ```bash
   git status --short
   git rev-parse --short HEAD
   ```
   Anotar `<COMMIT>`. No desplegar con cambios sin commitear en `apps-script/`.

2. **Generar la configuración desde el entorno**
   ```bash
   npm run build
   ```
   Genera `src/js/config.js` y `apps-script/Config.gs` (ignorados por git). No imprime secretos.

3. **Generar el informe de columnas aditivas (`test-results/columnas.json`)**
   Es la evidencia que consume `P0-14` del gate. Solo lectura: abre las hojas y lee la fila 1; no escribe, no publica y no despliega.

   1. Abrir el proyecto de Apps Script del despliegue (`script.google.com` → `GN-Backend`).
   2. **Archivo → Nuevo → Secuencia de comandos**, nombre `DiagnosticoColumnas`, y pegar íntegro `scripts/diagnostico-columnas.gs`.
   3. Guardar (Ctrl+S) y ejecutar `diagnosticoColumnasWeb` desde el selector de la barra. Aceptar la autorización de Sheets si la pide.
   4. Abrir **Ejecuciones → última ejecución → Registros** y copiar el JSON completo (de `{` a `}`).
   5. Guardarlo como `test-results/columnas.json`, en UTF-8 **sin BOM** (la carpeta está ignorada por git).
   6. Borrar el archivo `DiagnosticoColumnas` del proyecto (menú ⋮ → Eliminar) cuando ya esté el JSON guardado.

   Validación local antes de usarlo:

   ```bash
   node -e "const r=require('./test-results/columnas.json');console.log(r.ok, Object.keys(r.sheets), Object.values(r.sheets).map(s=>s.missing.length))"
   ```

   Debe imprimir `true [ 'WebPublicaciones', 'Animales' ] [ 0, 0 ]`. Forma esperada del informe:

   ```json
   {
     "ok": true,
     "generado_en": "2026-11-23T…",
     "diagnostico": "columnas-aditivas",
     "sheets": {
       "WebPublicaciones": { "pestana": "Hoja 1", "presentes": ["…"], "missing": [] },
       "Animales":         { "pestana": "Hoja 1", "presentes": ["…"], "missing": [] }
     }
   }
   ```

   Columnas exigidas: `WebPublicaciones` → `ficha_json`, `documents_json`, `media_folder_id`, `origen_tipo`; `Animales` → `portada_url`, `portada_alt`, `galeria`, `videos`, `documentos_internos`.

   El mismo JSON trae `pestanas` y `resumen_pestanas` (informativo: el gate solo lee `sheets`). Para cada hoja de `CONFIG.sheets` y cada encuesta informa de la pestaña **esperada** según `Config.gs` y de la(s) **real(es)** del documento, sin abrir cada Sheet:

   | `resultado` | Significado |
   |---|---|
   | `nombre` | Existe una pestaña con el nombre configurado |
   | `unica_pestana` | No coincide, pero el documento tiene una sola pestaña y `getSheet()` la acepta (caso de «Hoja 1») |
   | `ambigua` | Varias pestañas y ninguna coincide: el backend falla a propósito en vez de escribir en la primera |
   | `sin_configurar` / `error` | Falta el ID o el documento no se pudo abrir |

   `resumen_pestanas.desajustadas` cuenta las que no coinciden por nombre: con eso se revisan de una pasada las 20 pestañas por defecto y el caso de `Animales` (pestaña real «Hoja 1»). El diagnóstico **no escribe** y no cambia el resultado del gate.

   > **Pestaña con otro nombre.** El backend acepta un documento de una sola pestaña aunque se llame «Hoja 1» (`getSheet`), y el diagnóstico actual hace lo mismo: no exige el nombre si no hay ambigüedad. Si sale `"error": "No existe la pestaña …"` con `ok:false`, se ejecutó una versión antigua del script, que buscaba el nombre exacto.
   >
   > **Varias pestañas y ninguna con el nombre configurado.** El informe devuelve `error` y todas las columnas en `missing`: renombrar la pestaña o corregir `sheetName` en `Config.gs`. Nunca se lee la primera a ciegas.
   >
   > Lo que se comprueba es la **cabecera** de la hoja, no los datos: el canal público no distingue una columna vacía de una ausente. El JSON no lleva IDs ni filas, solo nombres de columna, así que puede adjuntarse a una incidencia.

4. **Smoke de línea base (solo lectura)**
   ```bash
   mkdir -p test-results
   npm run smoke:contract -- --json > test-results/contract-before.json || true
   ```
   Es una foto de línea base: si sale `FAIL`/`WARN`, revisar el JSON antes de desplegar. No se usa para aprobar el despliegue.

5. **Anotar el despliegue actual**
   - ID de despliegue: `<DEPLOY_ID>`.
   - Versión que sirve ahora: `<VERSION_ACTUAL>`.
   - URL `/exec`: `<API_URL>`.
   - Confirmar que la versión anterior está disponible en **Manage deployments**.

## 3. Despliegue (no ejecutado)

1. Abrir el editor de Apps Script del proyecto.
2. Revisar que `Code.gs`, `WebPublicaciones.gs` y `Config.gs` son los del commit `<COMMIT>`.
3. **Deploy > Manage deployments > Edit** (el despliegue activo).
4. Crear o seleccionar una **versión nueva** (`vYYYY-MM-DD-N`), no `HEAD`.
5. Mantener **Execute as: Me** y **Who has access: Anyone** (el canal público no usa sesión).
6. Desplegar y copiar el ID/URL resultantes.
7. Si la URL cambió, actualizar `API_URL` en `.env` y en los Repository secrets/variables de GitHub Pages. No commitear ninguno de los dos.
8. Anotar la versión nueva en `test-results/deploy.txt` (ignorado por git): commit, versión, ID, hora y responsable.

## 4. Post-despliegue

1. **Contrato**
   ```bash
   EXPECTED_BACKEND_VERSION="<VERSION_NUEVA>" \
   CONTRACT_RETIRED_SLUG="<SLUG_RETIRADO>" \
   npm run smoke:contract -- \
     --columns-report test-results/columnas.json \
     --json > test-results/contract-after.json
   ```
   El gate debe salir `PASS`. Si falla, aplicar rollback antes de seguir.

2. **Verificación funcional P0**
   - Ejecutar el **Gate P0 F0–F5** de `PENDIENTES.md` §1.
   - Guardar la plantilla de evidencia rellenada en `test-results/p0-<fecha>.md`.
   - Repetir el gate con caché fría y tras el deploy de la estática.

3. **Estática**
   - Publicar una ficha de prueba con slug reservado.
   - Esperar 2–4 minutos y comprobar página, canonical, sitemap y `robots.txt`.
   - Retirar la ficha y verificar `410` lógico y desaparición del sitemap.

## 5. Rollback

### Cuándo aplicarlo

- El smoke falla en `P0-01`, `P0-02`, `P0-03`, `P0-12`, `P0-13` o `P0-14`.
- Aparece un `500`, un `401` inesperado, una fuga de datos privados o una ficha pública rota.
- El deploy de estática no termina o sirve contenido de la versión anterior.
- Cualquier regresión que impida publicar, ocultar o retirar.

### Cómo volver atrás

1. **No tocar la hoja.** Las columnas aditivas no son un problema y no se revierten.
2. Abrir **Deploy > Manage deployments**.
3. Seleccionar el despliegue activo y pulsar **Edit**.
4. Cambiar **Version** a `<VERSION_ANTERIOR>`.
5. **Deploy**. La URL `/exec` se mantiene.
6. Si el cambio incluyó `Config.gs`, restaurar la configuración anterior desde el entorno/propiedades; no desde git.
7. Invalidar la caché pública si el editor lo permite:
   ```text
   Ejecutar webInvalidarCachePublico() en Apps Script
   ```
   Si no, esperar 60 segundos (TTL de la caché del canal).
8. Repetir el smoke y el subconjunto P0 que cubra la regresión.

### Qué NO hace el rollback

- No revierte filas escritas en `WebPublicaciones` durante el incidente.
- No borra columnas nuevas ni datos de Drive.
- No cambia el deploy de GitHub Pages; si la estática quedó mala, hay que relanzar el workflow o corregir la publicación.
- No rota tokens ni cambia propiedades del script.

Si el problema es de datos y no de código, el rollback de versión no basta: hay que reparar la fila/hoja con una copia de seguridad y dejar constancia en `memory.md`.

## 6. Evidencia mínima

| Campo | Valor |
|---|---|
| Fecha/hora | |
| Responsable | |
| Commit | `<COMMIT>` |
| Versión anterior | `<VERSION_ANTERIOR>` |
| Versión nueva | `<VERSION_NUEVA>` |
| ID de despliegue | `<DEPLOY_ID>` |
| Smoke antes | `test-results/contract-before.json` |
| Smoke después | `test-results/contract-after.json` |
| Columnas | `test-results/columnas.json` |
| Gate P0 | `test-results/p0-<fecha>.md` |
| Resultado | PASS / ROLLBACK |

## 7. Paso final listo (no ejecutado)

Cuando el despliegue esté autorizado, el último paso es este, en orden:

```bash
# 1. Cabeceras reales desde Apps Script (diagnosticoColumnasWeb) -> test-results/columnas.json
# 2. Gate de contrato, solo lectura
EXPECTED_BACKEND_VERSION="<VERSION_NUEVA>" \
CONTRACT_RETIRED_SLUG="<SLUG_RETIRADO>" \
npm run smoke:contract -- \
  --columns-report test-results/columnas.json \
  --json > test-results/contract-after.json

# 3. Gate P0 F0–F5 de PENDIENTES.md §1
```

No se ha ejecutado ninguno de estos pasos en esta preparación.

## 8. Runbook específico — cierre de apadrinamientos al registrar una baja

> **Estado:** preparado y **no ejecutado**. No lanzar el despliegue ni crear datos de prueba sin autorización expresa.
>
> **Objetivo:** desplegar `apps-script/Code.gs` con el cierre en `update-animal` y comprobar en producción que una baja registrada por un **voluntario** deja los apadrinamientos activos como `finalizada`, con `fecha_fin`, sin tocar pagos ni otros animales.

### 8.1. Qué debe quedar desplegado

- Solo cambia `Code.gs`. **No sobrescribir** `Config.gs`, `Auth.gs`, `Roles.gs` ni `DataFilter.gs` con copias locales: el proyecto real puede tener configuración y roles que no están versionados.
- El cambio relevante está en `handlePost('update-animal')` y `_cerrarApadrinamientosActivosAnimal()`; `delete-animal` usa el mismo helper.
- El cierre remoto no depende de que el voluntario tenga permiso de escritura en `apadrinamientos`: lo ejecuta la cuenta del despliegue al actualizar el animal.
- El frontend nuevo (`src/js/dashboard.js`) solo actualiza su copia local y no encola un `update-apadrinamiento` que el backend rechazaría.

### 8.2. Preflight local

1. Fijar el commit y comprobar que no hay cambios de código sin commitear:
   ```bash
   git switch main
   git pull --ff-only
   git status --short
   git rev-parse --short HEAD
   ```
   Anotar `<COMMIT>`. Los únicos elementos sin seguimiento esperados son `capturas/` y `local/`; no forman parte del despliegue.

2. Pasar la suite y la sintaxis antes de tocar Apps Script:
   ```bash
   npm test
   cp apps-script/Code.gs /tmp/Code-runbook.js
   node --check /tmp/Code-runbook.js
   ```
   La suite debe quedar en verde. La prueba de integración `tests/apadrinamientos-backend.test.js` cubre el cierre desde `update-animal` con rol voluntario.

3. Anotar el estado actual del despliegue de Apps Script:
   - Proyecto: `<PROYECTO_GAS>`.
   - Implementación activa: `<DEPLOY_ID>`.
   - Versión que sirve ahora: `<VERSION_ACTUAL>`.
   - URL `/exec`: `<API_URL>`.
   - Confirmar que `<VERSION_ACTUAL>` sigue disponible en **Implementar → Gestionar implementaciones** para el rollback.

4. Confirmar que el commit contiene el helper:
   ```bash
   git show HEAD:apps-script/Code.gs | grep -n "_cerrarApadrinamientosActivosAnimal"
   ```
   Debe aparecer la definición y las llamadas desde `update-animal` y `delete-animal`.

### 8.3. Desplegar `Code.gs` (lo ejecuta una persona autorizada)

1. Abrir el proyecto de Apps Script del backend y el archivo `Code.gs`.
2. Reemplazar **solo `Code.gs`** por el contenido íntegro de `apps-script/Code.gs` del commit `<COMMIT>`.
3. Guardar (Ctrl+S). No hace falta tocar propiedades, token, Firebase ni `Config.gs`.
4. **Implementar → Gestionar implementaciones → editar la implementación activa**.
5. Crear una **versión nueva** con nombre `vYYYY-MM-DD-N`; no desplegar `HEAD`.
6. Mantener **Ejecutar como: Yo** y **Quién tiene acceso: Cualquier persona** (el Web App público no usa sesión).
7. Implementar. La URL `/exec` debe seguir siendo `<API_URL>`.
8. Anotar en `test-results/deploy-apadrinamientos.txt` (ignorado por git): commit, versión nueva, ID de implementación, URL, fecha/hora y responsable. No guardar tokens ni credenciales.
9. **Migrar los cobros antes de probar con el voluntario.** Rellenar las columnas de las donaciones antiguas y confirmar que no queda ninguna pendiente:
   ```bash
   npm run migrar:apadrinamientos             # dry-run: cuántas filas faltan
   npm run migrar:apadrinamientos --aplicar   # escribe apadrinamiento_id y apadrinamiento_mes
   npm run migrar:apadrinamientos             # debe decir 0 por migrar
   ```
   Sin `--aplicar` no escribe nada. Solo rellena el vínculo de las donaciones cuyo marcador estaba únicamente en `notas`: no cambia importe, fecha, donante ni notas. Usa el mismo token de administración que el diagnóstico (`GN_TOKEN`, o `GN_ADMIN_EMAIL` + `GN_ADMIN_PASS`) y escribe cada fila con `update-donacion`. La última pasada debe mostrar **0 por migrar**; si queda alguna fila sin migrar, apúntala en la evidencia y no sigas con la prueba.

**Orden recomendado:** desplegar primero el backend y después dejar terminar el deploy de GitHub Pages del frontend. Si el frontend nuevo llega antes que el backend, el voluntario puede ver el cierre local pero el remoto seguirá activo hasta que se despliegue `Code.gs`.

### 8.4. Verificación funcional en producción

Usar datos de prueba identificables, nunca un animal o un apadrinamiento real. Si no hay autorización para crear datos temporales en producción, parar aquí.

#### Preparar el caso (administración)

1. Entrar como administración y crear un animal de prueba `RUNBOOK APAD-<fecha>`:
   - estado `disponible`;
   - check **Acepta apadrinamiento** activo;
   - sin publicación web.
2. Crear un apadrinamiento externo de prueba, con nombre `RUNBOOK VOLUNTARIO`, aporte simbólico y sin registrar ningún cobro.
3. Anotar:
   - `<ANIMAL_PRUEBA_ID>`;
   - `<APADRINAMIENTO_PRUEBA_ID>`;
   - estado inicial `activo` y `fecha_fin` vacía;
   - número de filas de `apadrinamientos` y `donaciones` antes de la prueba (para comprobar que no se toca nada más).
4. Confirmar en la hoja `apadrinamientos` que la fila de prueba está `activo` y que el animal tiene el check.

#### Registrar la baja como voluntario

5. Abrir una sesión limpia (incógnito o perfil distinto) con la cuenta de **voluntario de prueba** `<VOLUNTARIO_PRUEBA>`. No usar una cuenta de administración ni la sesión del navegador donde se está verificando.
6. Abrir la ficha de `<ANIMAL_PRUEBA_ID>`, pulsar **Editar** y cambiar el estado a **Fallecido (baja)**. Guardar.
7. Comprobar que la interfaz de voluntario **no** ofrece crear, editar, finalizar ni borrar apadrinamientos; solo puede editar la ficha del animal.
8. Cerrar esa sesión o cambiarse a administración en otro perfil.

#### Comprobar el resultado en el servidor

9. Como administración, recargar sin caché (o cerrar y volver a abrir) y abrir la ficha del animal de prueba. El apadrinamiento debe aparecer **Finalizado**.
10. Abrir **Apadrinamientos → Histórico** y localizar el animal. No debe aparecer como activo ni con `Cierre pendiente`; debe mostrar el periodo cerrado.
11. En la hoja `apadrinamientos`, verificar la fila `<APADRINAMIENTO_PRUEBA_ID>`:
    - `estado = finalizada`;
    - `fecha_fin` con la fecha de la baja;
    - `animal_id` intacto;
    - ninguna otra fila del mismo animal ni de otro animal modificada.
12. En `donaciones`, confirmar que no se ha creado, borrado ni modificado ningún cobro.
13. En Apps Script, abrir **Ejecuciones**, la última ejecución de `doPost` y sus **Registros**. Debe aparecer una línea similar a:
    ```text
    Apadrinamientos cerrados por fallecido: 1
    ```
    El texto tras `por` es el `motivo` que recibe el helper: el valor de `estado` enviado en `update-animal` (`fallecido` en esta prueba); desde `delete-animal` es `animal eliminado`.
    Si no aparece, el despliegue activo no está usando la versión nueva o el helper no encontró la fila.
14. Si el animal tenía una publicación web, comprobar que la baja no la deja publicada; la retirada/ocultación de la web es un flujo aparte y no se prueba en este runbook.
15. Ejecutar el diagnóstico de solo lectura de apadrinamientos y guardar el informe:
    ```bash
    npm run diagnostico:apadrinamientos
    ```
    Termina en 0 y deja `test-results/diagnostico-apadrinamientos.json` (ignorado por git). Necesita token de administración (`GN_TOKEN`, o `GN_ADMIN_EMAIL` + `GN_ADMIN_PASS`): solo lee, no escribe en producción. Debe salir **sin hallazgos** en las siete comprobaciones: activos huérfanos, dos activos por animal, `fecha_fin` con estado activo, cobros duplicados, cobros por encima del aporte, cobros sin apadrinamiento y cobros con la referencia de columnas y nota distinta (el aviso de que una donación tiene `apadrinamiento_id`/`apadrinamiento_mes` que no coinciden con su marcador de `notas`). Si lista algo, no sigas con la limpieza: apunta los ids en la evidencia y revísalos con coordinación antes de tocar nada.

**Criterio de PASS:** el animal queda `fallecido`, el apadrinamiento de prueba queda `finalizada` con `fecha_fin`, no hay cobros alterados, no hay otras filas afectadas, el log del servidor confirma el cierre y el diagnóstico de apadrinamientos sale sin hallazgos.

### 8.5. Limpieza de los datos de prueba

1. Como administración, abrir la ficha del animal de prueba y **borrar primero el apadrinamiento de prueba**. Debe tener cero cobros; si tuviera alguno, no borrarlo: conservarlo y avisar antes de continuar.
2. Después borrar el animal de prueba. Comprobar que no queda ninguna fila de prueba en `animales`, `apadrinamientos` ni `donaciones`.
3. No borrar ni modificar animales, apadrinamientos o donaciones reales. Si la prueba se hizo por error sobre datos reales, parar y restaurar desde copia de seguridad con autorización; no usar este runbook como reparación.

### 8.6. Rollback

1. Si el endpoint falla, el cierre no ocurre o la verificación deja datos incoherentes, volver a **Implementar → Gestionar implementaciones → editar la implementación activa**.
2. Seleccionar `<VERSION_ACTUAL>` y desplegar. La URL `/exec` se mantiene.
3. No revertir a mano las filas ya cerradas: un `fecha_fin` escrito es un cierre válido y las donaciones no se tocan. Si la prueba fue sobre datos reales, revisar el caso con coordinación antes de reabrirlo.
4. Repetir la comprobación con un caso de prueba **nuevo** antes de volver a intentar el despliegue.
5. Si el problema es de permisos o de configuración, no cambia el runbook: revisar `Auth.gs`, `Roles.gs` y `Config.gs` en el proyecto real, sin pegar las copias locales.

### 8.7. Evidencia mínima

| Campo | Valor |
|---|---|
| Fecha/hora | |
| Responsable | |
| Commit | `<COMMIT>` |
| Versión anterior | `<VERSION_ACTUAL>` |
| Versión nueva | `<VERSION_NUEVA>` |
| ID de implementación | `<DEPLOY_ID>` |
| Animal de prueba | `<ANIMAL_PRUEBA_ID>` |
| Apadrinamiento de prueba | `<APADRINAMIENTO_PRUEBA_ID>` |
| Voluntario de prueba | `<VOLUNTARIO_PRUEBA>` |
| Antes | animal `disponible`, apadrinamiento `activo`, sin `fecha_fin` |
| Después | animal `fallecido`, apadrinamiento `finalizada`, `fecha_fin` correcta |
| Cobros | sin cambios |
| Log del servidor | `Apadrinamientos cerrados por fallecido: 1` |
| Diagnóstico de apadrinamientos | `test-results/diagnostico-apadrinamientos.json` sin hallazgos |
| Resultado | PASS / ROLLBACK |

> Este runbook **no se ha ejecutado**: no se ha desplegado `Code.gs`, no se ha creado ningún dato de prueba en producción y no se ha modificado Apps Script.

## 9. Runbook específico — lote del gestor Web (filtro, orden y eco)

> **Estado:** preparado y **no ejecutado**. Solo cambia `apps-script/WebPublicaciones.gs`; no toca `Code.gs`, `Auth.gs` ni `Config.gs`.
>
> **Objetivo:** que el listado filtre por publicación **antes** de paginar, que el orden (`nombre|estado|actualizado`) lo aplique el backend sobre todo el listado y que el gestor sepa cuándo puede fiarse de sus contadores.

### 9.1. Qué entra en el lote

- `webListarAnimales`:
  - `con_publicacion=1|0` filtra por `publicacion_id` **antes** de paginar y la respuesta incluye `filtro_con_publicacion` con el valor aplicado (`'1'`, `'0'` o `''`). Es el eco que autoriza al gestor a mostrar el pie «Mostrando X de Y» y el recuento del selector; sin él, el frontend oculta ambos.
  - `orden=nombre|estado|actualizado` ordena antes del `slice()`. Estado: publicado → borrador → oculto → retirado → sin publicar. Actualizado: más reciente primero. Un valor desconocido cae en `nombre`.
  - `q` busca sin tildes ni mayúsculas y filtra **antes** de ordenar y paginar; `estado_publicacion` e `incompletas=1` hacen lo mismo. El total de `pagination` es el del listado ya filtrado.
  - La clave de nombre es la misma en cliente y servidor: minúsculas, sin diacríticos (NFD + `U+0300–U+036F`) y comparación simple, para que la «ñ» cuente como «n» y no haya saltos al cruzar de página.
- `webResumen`: una sola lectura de la hoja `Animales` con índices, en lugar de `2 + P` lecturas y bucles `O(A×P)`.
- `webResumen.salud`: cuatro chequeos sobre todas las publicaciones, con `{ total, items }` en cada uno y hasta 10 items por chequeo:
  - `huerfanas`: publicaciones de animal/grupo cuyo origen ya no existe (item marcado, sin enlace a ficha).
  - `slugs_duplicados`: dos o más publicaciones con el mismo slug normalizado.
  - `sin_portada`: la validación devuelve `coverImage` en `faltan`.
  - `borradores_antiguos`: en borrador y sin tocar desde hace más de 60 días.
  Las retiradas no entran en ningún chequeo. Es informativo: no bloquea guardar ni publicar.
- No cambia el contrato público ni el disparo del deploy (`_webAnotarDeploy` sigue viviendo en `Code.gs`).

### 9.2. Preflight local

```bash
npm test                       # 1164/1164 en verde
git status --short             # sin cambios en apps-script/ sin commitear
git rev-parse --short HEAD     # anotar <COMMIT>
npm run build                  # regenera Config.gs desde .env (no imprime secretos)
```

### 9.3. Despliegue

Seguir §3 con el mismo `<DEPLOY_ID>`. Basta con subir `WebPublicaciones.gs`; si el proyecto arrastra `Config.gs` regenerado, entra en la misma versión. Anotar versión y commit en `test-results/deploy.txt`.

### 9.4. Comprobaciones posteriores (solo lectura)

El token va **solo** en `?token=`. Las lecturas se pueden hacer con `curl` o con el gate de contrato; no se publica, guarda ni retira nada.

1. **Eco del filtro (tabla).**
   ```bash
   curl -s "<API_URL>?endpoint=web-animales&token=<TOKEN>&con_publicacion=1&pageSize=1&page=1"
   ```
   - `filtro_con_publicacion` == `"1"`.
   - `pagination.total` coincide con las publicaciones de animal que lista el gestor.
   - `data[0].publicacion_id` no vacío.

2. **Eco del filtro (selector).** El mismo GET con `con_publicacion=0`:
   - `filtro_con_publicacion` == `"0"`; `pagination.total` == animales sin publicación.
   - En el gestor, «Publicar animal» muestra ese recuento en la cabecera del selector.

3. **Paginación real.** Con `pageSize=1`, pedir páginas 1 y 2 con `con_publicacion=1`: ambas filas deben tener `publicacion_id` y el total no cambia entre páginas. Con más publicaciones que el `pageSize` del gestor (500) aparece el pie «Mostrando 1 de N publicaciones» y «Cargar más»; con menos, no hay pie porque no queda nada pendiente.

4. **Orden en servidor.** Con `pageSize=1`:
   - `orden=estado`: página 1 `publicado`, página 2 `borrador`…, según los estados reales.
   - `orden=actualizado`: la primera fila es la de `actualizado_en` más reciente.
   - `orden=nombre`: las tildes y la «ñ» siguen la clave compartida («Ámbar, Ñandú, Nube»), no `localeCompare('es')`.

5. **Búsqueda y filtros en servidor.**
   - `q=nandu` devuelve «Ñandú» (sin tildes ni mayúsculas) y su `pagination.total` ya es el filtrado; `q=zzz` devuelve 0, no una página vacía de un total grande.
   - `estado_publicacion=borrador` y `incompletas=1` filtran antes de paginar: con `pageSize=1`, páginas 1 y 2 deben ser fichas en borrador / incompletas, sin colarse ninguna completa.
   - En el gestor, escribir en «Buscar» pide la página 1 al backend con `q` (180 ms de debounce) y las píldoras `visibles` / `borradores` / `con pendientes` / `retiradas` aplican su filtro; pulsar la activa lo quita y el pie «Mostrando X de Y» sigue apareciendo con filtros si el eco es `1`.

6. **Salud del contenido.**
   - `web-resumen` incluye `salud` con los cuatro chequeos (`huerfanas`, `slugs_duplicados`, `sin_portada`, `borradores_antiguos`), cada uno con `total` e `items`.
   - Los totales cuadran con lo que enseña el gestor: una publicación huérfana en la hoja aparece en `huerfanas`, un borrador con `actualizado_en` de hace más de 60 días en `borradores_antiguos`, y una sin `coverImage` en `sin_portada`.
   - En el gestor, «Salud del contenido» resume los avisos; al abrirlo, cada item normal abre su ficha y los huérfanos se muestran como texto (no son clicables). Con cero avisos debe decir «Todo en orden».
   - Cambiar el estado de una fila desde el menú pinta el chip antes de la respuesta (sin overlay global), muestra «Guardando…» y luego la barra «Deshacer»; `role="status"` y `aria-live="polite"` están presentes. Si el backend falla, el chip vuelve al estado anterior.

7. **Gestor (`#web`).**
   - La pestaña Animales muestra el pie solo con el eco; con la versión anterior, ni pie ni recuento (esperado).
   - Cambiar «Orden» a Estado y a Actualizado: repintado inmediato y, al responder el backend, se mantiene el orden; «Cargar más» lo conserva.
   - «Todas» marca/desmarca las visibles, queda indeterminate con selección parcial y el lote Publicar/Ocultar recarga sin perder el orden.
   - Las píldoras muestran el filtro activo y el selector de estado se sincroniza con ellas.
   - Guardar una publicación no mueve el scroll ni vacía la lista; el selector se abre con esqueleto y luego con recuento.
   - Oscuro y 390 px: sin desbordamiento horizontal, botones de 44 px y la barra de deshacer por encima de la navegación inferior.
   - Consola sin errores nuevos (el aviso de `frame-ancestors` en `<meta>` es conocido y no es de este lote).

### 9.5. Rollback

1. Implementar de nuevo `<VERSION_ACTUAL>`.
2. El frontend sigue funcionando con el backend anterior: `_filtroServidor` queda en `false`, así que **no enseña pie ni recuento del selector**; el filtro de publicación y el orden se aplican en cliente sobre la página cargada, con la misma clave de nombre. No hay migración de datos.
3. Repetir 9.4.1–9.4.2 para confirmar que el eco desaparece de forma limpia y que la app no muestra contadores.

### 9.6. Evidencia mínima

| Campo | Valor |
|---|---|
| Fecha/hora | |
| Responsable | |
| Commit | `<COMMIT>` |
| Versión anterior | `<VERSION_ACTUAL>` |
| Versión nueva | `<VERSION_NUEVA>` |
| ID de implementación | `<DEPLOY_ID>` |
| `con_publicacion=1` | `filtro_con_publicacion=1`, total `<N>` |
| `con_publicacion=0` | `filtro_con_publicacion=0`, total `<M>` |
| Orden `estado` (págs. 1/2) | `<ESTADO_1>` / `<ESTADO_2>` |
| Orden `actualizado` (primera fila) | `<SLUG_MAS_RECIENTE>` |
| `q=nandu` | total `<Q>` (incluye «Ñandú») |
| `incompletas=1` | total `<P>` y datas 1/2 incompletos |
| `salud` | huérfanas `<H>` · duplicados `<D>` · sin portada `<S>` · parados `<B>` |
| Píldoras y barra de deshacer | OK / fallo (con `role="status"`) |
| Pie «Cargar más» | sí / no (según total) |
| «Todas» y lote | OK / fallo |
| Consola | sin errores nuevos |
| Resultado | PASS / ROLLBACK |

> Este runbook **no se ha ejecutado**: el `.gs` del gestor Web sigue sin desplegar y no se ha tocado Apps Script.

## 10. Runbook específico — Push.gs (notificaciones y avisos de encuestas)

> **Cuándo aplica:** al cambiar `apps-script/Push.gs` (suscripciones, recordatorios, avisos de encuestas) o la configuración que consume (`CONFIG.sheets.gn_push`, `CONFIG.surveys`, `PUBLIC_WEB_BASE_URL`, `FIREBASE_PROJECT_ID`).

### 10.1. Despliegue

1. Copiar al proyecto `GN-Backend` los `.gs` tocados (`Push.gs` y, si aplica, `Config.gs`/`Code.gs`). No sobrescribir `Auth.gs`, `Roles.gs` o `DataFilter.gs` con copias locales.
2. **Implementar → Gestionar implementaciones → Editar → Nueva versión**. Las propiedades de script (`PUSH_SHEET_ID`, `PUSH_ENCUESTAS_ESTADO`, `PUSH_ENCUESTAS_MODO`) se leen en cada ejecución; no hace falta redesplegar por cambiarlas.
3. Si `appsscript.json` fija `oauthScopes`, incluir `https://www.googleapis.com/auth/firebase.messaging`. Para triggers `onFormSubmit` por formulario, también `https://www.googleapis.com/auth/forms`; si falta, el instalador cae al sondeo.

### 10.2. Triggers (ejecutar una vez tras el despliegue)

```js
instalarTriggersPush(); // recordatorios diarios + avisos de encuestas
```

- `instalarTriggerPushEncuestas()` prefiere un trigger `onFormSubmit` por encuesta (`pre-adopcion-perros`, `pre-adopcion-gatos`, `pre-acogida`). Si algún formulario no se puede enganchar, borra los de formulario y deja un sondeo cada 5 minutos (`PUSH_ENCUESTAS_MINUTOS`).
- El modo queda en `PUSH_ENCUESTAS_MODO` (`formulario` o `sondeo`). En modo `formulario` el sondeo se omite para no duplicar avisos.
- La primera pasada del sondeo fija la línea base y no notifica el histórico; si se borran filas, rebasa la línea sin avisar.

### 10.3. Verificación

```js
enviarPushPrueba();                          // prueba genérica
enviarPushPruebaEncuesta();                  // abre #encuestas-gatos
enviarPushUltimaRespuestaEncuesta('pre-adopcion-gatos'); // reenvía la última fila real, sin tocar la línea base
```

Comprobar también:

- La notificación muestra icono del proyecto y abre la encuesta correspondiente; sin sesión, la app guarda el destino y lo abre tras el login.
- La hoja de suscripciones queda en la carpeta BBDD (pestaña `Suscripciones` de `CONFIG.sheets.gn_push`); no se crea `GN Push` en la raíz de Drive.
- No hay avisos repetidos de la misma respuesta ni recordatorios diarios de "pendiente de revisar".

### 10.4. Rollback

- Volver a la versión anterior de la implementación. Los triggers ya creados siguen apuntando al handler `enviarPushEncuestasNuevas`; si el rollback elimina ese handler, borrarlos desde **Activadores** o ejecutar la reinstalación tras volver a desplegar.
- No borrar `PUSH_ENCUESTAS_ESTADO` salvo que se quiera rearmar la línea base: borrarlo hace que la siguiente pasada de sondeo tome la base actual sin notificar el histórico.
