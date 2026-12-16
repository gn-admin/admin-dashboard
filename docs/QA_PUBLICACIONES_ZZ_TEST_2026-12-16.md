# Checklist de QA — Publicaciones con datos ZZ TEST

> 2026-12-16 · Cubre **evento, recuerdo y final feliz**: crear, publicar, ocultar, retirar y limpiar.
> Requiere autorización expresa para escribir en producción. Usa solo datos ficticios con prefijo `ZZ TEST <TS>`; nunca uses animales, fotos ni personas reales.
> Contrato: [`CONTRATO_PUBLICACIONES_2026-12-16.md`](CONTRATO_PUBLICACIONES_2026-12-16.md) · Plan: [`PLAN_PUBLICACIONES_Y_BACKLOG_2026-12-16.md`](PLAN_PUBLICACIONES_Y_BACKLOG_2026-12-16.md) §P7.
> Estado (16/12/2026): QA funcional ejecutada con datos `ZZ TEST 20261216183422` (evento, recuerdo y final feliz; crear → publicar → ocultar → retirar → restaurar → eliminar) y simulación `historia → recuerdo` en seco sin aplicar cambios. Backend versión 290. Evidencia en `test-results/qa-publicaciones-zz-test-2026-12-16.log` (no versionado; sin tokens).
> Ejecución: altas y transiciones por API; UI del gestor, visor y estático verificados en cada estado. Las URLs de portada son ficticias (`example.org`), por lo que el visor muestra 404 de esas imágenes y ningún error JS.
> Notación: todas las llamadas van a `API_URL?endpoint=<endpoint>` (con `&token=<token>` en el gestor y sin token en el canal público). Añade `nocache=1` a las lecturas públicas para saltar la caché de 60 s.

## 0. Preparación y puerta de entrada

- [x] **Backend desplegado (16/12/2026):** `apps-script/Code.gs` y `apps-script/WebPublicaciones.gs` subidos a Apps Script y desplegados en la **versión 290** (misma URL). No se subió `apps-script/Backup.gs`.
- [x] **Gate del canal nuevo (16/12/2026):** con token admin, `GET ?endpoint=web-resumen` devuelve `recuerdo` y `final_feliz` en `data.resumen`; `recuerdos-publicos`, `historias-publicas`, `finales-felices-publicos`, `publicaciones?type=recuerdo|evento|final_feliz`, `v1/recuerdos` y `v1/finales-felices` responden `status: "success"` sin token. Si un entorno devuelve «Token no proporcionado», el `Code.gs` activo es antiguo: **parar** y desplegar antes de escribir datos.
- [x] **Token admin temporal** vigente; no pegar tokens en informes, capturas ni `memory.md`. Se puede regenerar con `.internal-docs/token-admin.js` sin guardarlo. Usado solo en memoria durante la pasada y borrado al terminar.
- [x] **Deploy automático** disponible (`POST ?endpoint=web-deploy-estado`): `configurado: true`, workflow `deploy.yml`. Publicar, ocultar y retirar dispararon deploy; la parte estática tardó ~8–9 min por la instalación de Playwright y el prerender. Las lecturas públicas usan `nocache=1`. El run 1045 (publicado) falló en «Prerender público» por una lectura transitoria de la ficha real `lur`; se relanzó el deploy y el run 1046 quedó en verde.
- [x] **Sin restos `ZZ TEST` previos** en Eventos, Recuerdos ni Finales felices. Preflight 17/17 OK. Baseline: evento `{total:4, publicados:0, borradores:2, retirados:2}`, recuerdo `{total:1, publicados:1}`, final_feliz `{total:0}`; totales base: 81 publicados, 3 retirados, 5 incompletas, 2 sin SEO.
- [x] **Datos de la pasada:** `TS=20261216183422`, `FECHA=2026-12-23`; inicio 16/12/2026 18:30 CET (17:30 UTC); operador: sesión de QA en local.
- [x] **Portada de prueba:** URLs `https://example.org/zz-test-*.jpg` (ficticias); final feliz con `origen_tipo: manual`, sin animal real.
- [x] **Base de la web estática** (`PUBLIC_WEB_BASE_URL`/URL de Pages) y `PROD_URL` del panel disponibles si vas a revisar visor y páginas estáticas. Base de Pages: `https://gn-admin.github.io/admin-dashboard`; gestor y visor revisados en el servidor local `127.0.0.1:8080` contra la API de producción. `sitemap` API vacío por diseño (`Sin dominio público`); se validó el `sitemap.xml` generado por el deploy.

## 1. Datos y payloads `ZZ TEST`

Sustituye `<TS>` por el valor de esta pasada. Los slugs explícitos evitan colisiones y permiten comprobar URLs; el prefijo `ZZ TEST <TS>` es el que se usa para buscar y limpiar. Si quieres probar el slug automático, omite `slug` y anota el que genere el backend.

### 1.1 Evento

Datos: título `ZZ TEST <TS> Evento`, slug `zz-test-evento-<TS>`, fecha futura, modalidad `mercadillo`, lugar `Parque de prueba`.

```json
{
  "tipo": "evento",
  "titulo": "ZZ TEST <TS> Evento",
  "slug": "zz-test-evento-<TS>",
  "estado_publicacion": "borrador",
  "extracto": "Evento de prueba ZZ TEST para validar el ciclo de publicaciones.",
  "contenido_html": "<p>Actividad ficticia de prueba ZZ TEST para comprobar el ciclo completo de publicación, ocultación y retirada.</p>",
  "media": {
    "coverImage": {
      "src": "https://example.org/zz-test-evento-<TS>.jpg",
      "alt": "ZZ TEST <TS> Evento"
    }
  },
  "event": {
    "startDate": "<FECHA>",
    "endDate": "<FECHA>",
    "allDay": true,
    "timezone": "Europe/Madrid",
    "kind": "mercadillo",
    "location": { "name": "Parque de prueba" }
  }
}
```

Campos obligatorios para publicar: `titulo`, `event.startDate` válida, `extracto` (1–160), `contenido_html` ≥ 40 caracteres y portada. El backend completa `categoria: "Eventos"` y el SEO automático si faltan.

### 1.2 Recuerdo

Datos: título `ZZ TEST <TS> Recuerdo`, slug `zz-test-recuerdo-<TS>`, contenido ≥ 40 caracteres, sin `extracto` ni `event`.

```json
{
  "tipo": "recuerdo",
  "titulo": "ZZ TEST <TS> Recuerdo",
  "slug": "zz-test-recuerdo-<TS>",
  "estado_publicacion": "borrador",
  "contenido_html": "<p>Recuerdo ficticio de prueba ZZ TEST para comprobar el ciclo de publicación y su ruta /historias/.</p>",
  "media": {
    "coverImage": {
      "src": "https://example.org/zz-test-recuerdo-<TS>.jpg",
      "alt": "ZZ TEST <TS> Recuerdo"
    }
  }
}
```

Campos obligatorios para publicar: `titulo` y `contenido_html` ≥ 40 caracteres. La portada es opcional (se incluye aquí para revisar la tarjeta). El backend completa `categoria: "Recuerdos"`, `excerpt` y meta description desde el texto plano (máximo 160).

### 1.3 Final feliz

Datos: nombre `ZZ TEST <TS> Final`, sin `slug`, sin contenido y sin SEO; origen manual (no usar un animal real).

```json
{
  "tipo": "final_feliz",
  "titulo": "ZZ TEST <TS> Final",
  "estado_publicacion": "borrador",
  "origen_tipo": "manual",
  "media": {
    "coverImage": {
      "src": "https://example.org/zz-test-final-<TS>.jpg",
      "alt": "ZZ TEST <TS> Final"
    }
  }
}
```

Campos obligatorios para publicar: `titulo` y portada cuadrada. El backend guarda `slug: ""`, `categoria: ""`, `seo_json: {}` y no crea ficha ni URL individual.

### 1.4 Credenciales de prueba para la tabla de evidencia

| Tipo | ID devuelto | Slug | Estado inicial |
|---|---|---|---|
| Evento | `web_40eec020-19f7-4aa3-842c-467ed3bd1fad` | `zz-test-evento-20261216183422` | `borrador` |
| Recuerdo | `web_5b571d9b-07a0-4f54-93f0-bc237709705d` | `zz-test-recuerdo-20261216183422` | `borrador` |
| Final feliz | `web_332b4202-8e48-4953-a248-d9f176c0408c` | *(no tiene)* | `borrador` |

Pasada: `ZZ TEST 20261216183422`, fecha de evento `2026-12-23`, portadas ficticias `https://example.org/zz-test-*.jpg`.

## 2. Crear los tres borradores

Ruta recomendada en el gestor: `#web` → pestaña **Eventos / Recuerdos / Finales felices** → botón **Nuevo evento / Nuevo recuerdo / Nuevo final feliz**. La ruta API equivalente es `POST ?endpoint=web-eventos` con los payloads del §1.

- [x] **Evento:** alta por API con el payload de §1.1 (`kind: mercadillo`, lugar `Parque de prueba`, portada ficticia, estado `borrador`). Fila **Borrador / Completa** verificada en la pestaña Eventos.
- [x] **Recuerdo:** alta por API con el payload de §1.2; sin descripción corta, fecha de evento ni logística. Fila **Borrador / Completa** en Recuerdos.
- [x] **Final feliz:** alta por API con `origen_tipo: manual`, nombre y portada ficticia. Fila **Borrador / Completa** en Finales felices; sin slug, categoría ni SEO.
- [x] Los tres aparecen en su pestaña con badge **Borrador**; contadores `web-resumen`: evento 4→5, recuerdo 1→2, final_feliz 0→1. IDs en §1.4.
- [x] **No salen al canal público:** `GET publicaciones&type=evento`, `GET publicaciones&type=recuerdo` y `GET finales-felices-publicos` (con `nocache=1`) no contienen los títulos `ZZ TEST <TS>` antes de publicar. En evento y recuerdo, el detalle por slug devuelve `Publicación no encontrada` (no `gone`). Los finales felices no tienen slug ni detalle.
- [x] **Validación mínima (opcional):** ejecutada con borradores extra (eliminados después): evento incompleto avisa `startDate, extracto, contenido_html, coverImage`; recuerdo corto avisa `contenido_html`; final sin nombre/foto avisa `titulo, coverImage`; recuerdo sin portada guarda como borrador con `completitud.ok=true`.
  - Evento sin fecha / extracto / portada → `status: "warning"` y `data` con los campos que faltan (`startDate`, `extracto`, `contenido_html`, `coverImage`).
  - Recuerdo con menos de 40 caracteres de texto → aviso con `contenido_html`; sin portada debe poder publicarse.
  - Final feliz sin nombre o sin foto → aviso con `titulo` o `coverImage`.
  - Un borrador incompleto se guarda sin error; solo falla al publicar.

## 3. Publicar

En cada fila usa el menú **⋮ → Publicar**; respuesta API equivalente: `POST ?endpoint=web-eventos-estado` con `{ "id": "<ID>", "estado_publicacion": "publicado" }`. Si la respuesta trae `deploy`, anota si se disparó o quedó en cola.

- [x] **Evento:** pasa a **Publicado**. En `GET eventos-publicos&nocache=1` aparece `type: "evento"`, `url: "/eventos/zz-test-evento-20261216183422"`, categoría `Eventos` y bloque `event` completo (`startDate: 2026-12-23`, `allDay: true`, `kind: mercadillo`, `location.name: Parque de prueba`). Detalle por slug `success`. Tras el redeploy 1046, el sitemap incluye la URL y existe la página estática.
- [x] **Recuerdo:** pasa a **Publicado**. En `GET recuerdos-publicos&nocache=1` (y alias `historias-publicas`) aparece `type: "recuerdo"`, `url: "/historias/zz-test-recuerdo-20261216183422"`, categoría `Recuerdos` y sin bloque `event`. `excerpt` y `seo.metaDescription` salen del texto plano (≤160 caracteres). Detalle `success`. Sitemap y página estática presentes tras el redeploy 1046.
- [x] **Final feliz:** pasa a **Publicado**. Aparece en `GET finales-felices-publicos&nocache=1` y en `GET publicaciones&type=final_feliz&nocache=1`, y **no** en `GET publicaciones` sin `type`. Payload mínimo exacto (`id`, `type`, `title`, `coverImage`, `orden`, `publishedAt`), sin campos prohibidos.
- [x] **Final feliz, sin ficha:** sin petición de `publicacion` por slug; sitemap no lo incluye; fuera de `retiradas`, `redirects` y `publicaciones/index.json`; sin detalle por id, sin lápida 410 y sin página estática (404).
- [x] **Visor público:** en local (`127.0.0.1:8080/publico`) las tarjetas de evento y recuerdo enlazan a `#/publicacion/<slug>` y abren su ficha; en `#/finales-felices` el final se pinta en `figure.pub-final` con foto y nombre, sin enlace, botón «Ver ficha» ni «Me gusta». Sin errores JS; solo 404 de las imágenes ficticias `example.org`.
- [x] Las filas publicadas muestran **Ocultar** y **Retirar** (evento/recuerdo); el final feliz muestra **Ocultar** y **Quitar**. La completitud no marca SEO pendiente al final feliz.

## 4. Ocultar

Desde la fila publicada, **⋮ → Ocultar**; API equivalente: `POST ?endpoint=web-eventos-estado` con `{ "id": "<ID>", "estado_publicacion": "oculto" }`.

- [x] **Evento y recuerdo:** badge **Oculto**. Con `nocache=1` desaparecen de su listado público y de `publicaciones` sin `type`. El detalle por slug devuelve `Publicación no encontrada` (no `gone`). No aparecen en `retiradas`.
- [x] **Final feliz:** badge **Oculto**. Desaparece de `finales-felices-publicos` y `publicaciones&type=final_feliz`; sigue sin ficha, sin lápida ni entrada en `retiradas`. El visor local en `#/finales-felices` muestra «0 finales felices» sin tarjeta.
- [x] Espera al deploy: run 1047 success; `publicaciones/index.json` y `sitemap.xml` sin los slugs ocultos y sus páginas estáticas responden 404. Verificado también en visor local (`#/eventos`, `#/recuerdos`, `#/finales-felices` sin `ZZ TEST`).
- [x] Las filas ocultas ofrecen **Publicar** y **Retirar/Quitar**; **Restaurar** solo aparece cuando el estado es `retirado`. Comprobado en Eventos y Finales felices.

## 5. Retirar

Desde la fila oculta, **⋮ → Retirar** en evento/recuerdo o **⋮ → Quitar** en final feliz. API equivalente: `POST ?endpoint=web-eventos` con `{ "id": "<ID>", "accion": "archivar" }`. En ambos casos el estado guardado es `retirado`.

- [x] **Evento y recuerdo:** badge **Retirado**; fila con `Enlace 410 · slug reservado` y solo **Restaurar**. `GET web-eventos?id=<ID>`: `estado_publicacion: "retirado"`, `listed: false`, `indexable: false`. En visor local, `#/publicacion/<slug>` muestra «Publicación retirada» con `noindex,nofollow`.
- [x] **Evento y recuerdo, canal:** detalle devuelve `status: "gone"` y `code: "gone"` (410 lógico). `retiradas` incluye cada slug con su tipo (`evento`, `recuerdo`). `web-slug-check` devuelve `disponible: false` (slug reservado). Fuera de los listados públicos.
- [x] **Evento y recuerdo, estático:** run 1048 success; `sitemap.xml` sin URLs retiradas y `publicaciones/<slug>.html` (200) es la página «Publicación retirada» con `noindex,nofollow`, sin canonical ni JSON-LD; no es ficha publicada.
- [x] **Final feliz:** badge **Retirado**; fila `Fuera de la galería` y solo **Restaurar**. Fuera de `finales-felices-publicos`, `publicaciones&type=final_feliz`, `retiradas`, `redirects` y sitemap. Sin `gone`, detalle ni lápida/página estática (404).
- [x] `publicaciones/index.json` no los lista en `publicados` (sí en `retirados`, como lápida esperada) y `sitemap.xml` no tiene ninguna URL `zz-test-...`.

## 6. Restaurar y limpiar los datos ZZ TEST

**Orden obligatorio:** el backend rechaza `accion: "eliminar"` mientras la fila está `publicado` o `retirado` (protege la lápida 410). Para no dejar restos, primero **Restaurar** a `borrador` y después **eliminar** por API. El gestor no muestra «Eliminar borrador» en Eventos, Recuerdos ni Finales felices: la limpieza final se hace por API.

- [x] **Restaurar los tres:** `POST ?endpoint=web-eventos` con `{ "id": "<ID>", "accion": "restaurar" }`; respuesta `success` con `data.estado_publicacion: "borrador"`. Comprobado:
  - Evento y recuerdo: `GET web-eventos?id=<ID>` queda en `borrador`; `GET publicacion&slug=<slug>&nocache=1` devuelve `Publicación no encontrada` (ya no es `gone`); `retiradas` ya no lo incluye.
  - Final feliz: queda en `borrador`; `indexable` sigue en `false`; sigue fuera de la galería y sin lápida.
- [x] **Eliminar los tres:** `POST ?endpoint=web-eventos` con `{ "id": "<ID>", "accion": "eliminar" }`; respuesta `success`, `success: true`, con `id`, `titulo` y `slug` en `data`.
- [x] **Verificar borrado en el gestor:** `GET web-eventos?tipo=...` sin filas `ZZ TEST`; el gestor local muestra Eventos 4, Recuerdos 1 y Finales felices 0, sin restos; `GET web-eventos?id=<ID>` devuelve `Publicación no encontrada`.
- [x] **Verificar canal y slugs:** ambos slugs fuera de `retiradas`, listados públicos y sitemap; detalle `Publicación no encontrada` (no `gone`); `web-slug-check` devuelve `disponible: true`; final feliz fuera de la galería y de `publicaciones`.
- [x] **Deploy de limpieza:** runs 1049 y 1050 success (1050 redundante, mismo estado limpio). `publicaciones/zz-test-evento-20261216183422.html`, `.../zz-test-recuerdo-20261216183422.html` y la del final responden 404; `index.json` (generado 18:35:56Z y de nuevo 18:53:33Z) tiene `publicados=81`, `retirados=3` y ningún `zz-test`; `sitemap.xml` limpio. El borrado de filas no dispara deploy por sí solo.
- [x] **Restos y contadores:** `web-resumen` vuelve al baseline: evento `{total:4, publicados:0, borradores:2, retirados:2}`, recuerdo `{total:1, publicados:1}`, final_feliz `{total:0}`. Sin filas `ZZ TEST`.
- [ ] **Opcional solo en entorno aislado:** no ejecutado (opción para entorno aislado; no era necesaria).
- [x] Los registros de auditoría de las acciones pueden quedar en Actividad; son el histórico esperado y no se borran (no se tocó Actividad).

## 7. Criterio de aprobado y evidencia

**Aprobado** si:
- Los tres borradores se crean y solo salen al canal público tras publicar.
- Al ocultar desaparecen del canal sin lápida 410; al retirar, evento y recuerdo responden `gone` y final feliz no genera lápida, página ni entrada en sitemap.
- Tras restaurar y eliminar no queda ninguna fila, slug, página estática, entrada de sitemap ni lápida `ZZ TEST <TS>`.
- No se tocaron animales, familias, personas ni publicaciones reales y no se expusieron tokens en evidencias.

| Paso | Evento | Recuerdo | Final feliz | Evidencia / nota |
|---|---|---|---|---|
| Crear borrador | OK | OK | OK | API + gestor; `create` 40/40 OK; IDs en §1.4. |
| Publicar | OK | OK | OK | API, visor y estático; `redeploy-publish` 35/35 OK (run 1046). Run 1045 falló antes por lectura transitoria de `lur`. |
| Ocultar | OK | OK | OK | API, gestor, visor y estático; `hide` 18/18 OK (run 1047). |
| Retirar | OK | OK | OK | API, gestor, visor y estático; `retire` 24/24 OK (run 1048). |
| Restaurar | OK | OK | OK | API y gestor; vuelven a `borrador`; `restore-delete` 33/33 OK. |
| Eliminar | OK | OK | OK | API, gestor y estático; contadores baseline; runs 1049 y 1050. |

### Simulación de migración `historia → recuerdo` (16/12/2026)

- `GET ?endpoint=web-migracion-historias` (admin, solo lectura) con el backend activo: `dryRun: true`, `total: 93`, `afectadas: 1` (`1º POP UP adopciones`, slug `1-pop-up-adopciones`).
- **No se aplicaron cambios:** mismas filas de `recuerdo` y mismos contadores antes y después; `recuerdos-publicos` devuelve la fila legada ya normalizada como `type: "recuerdo"`. `migrate-sim` 6/6 OK.
- La migración real queda pendiente de autorización y copia previa.

Anota el resultado en `memory.md` y marca la casilla de P7 en `docs/PLAN_PUBLICACIONES_Y_BACKLOG_2026-12-16.md` cuando la pasada real esté completada, sin incluir tokens ni IDs de hojas.
