# Contrato de publicaciones — Eventos, Recuerdos y Finales felices

> Estado: **cerrado para P1** · 2026-12-16 · Rama `main`
> Fase P0 del plan `docs/PLAN_PUBLICACIONES_Y_BACKLOG_2026-12-16.md`.
> Esta fase no cambia código de producto: fija el contrato que deben cumplir P1–P5.
> Documento público: sin secretos, tokens, IDs de hojas ni datos personales.

## 1. Decisiones confirmadas

Se adoptan las tres propuestas de §3.8 del plan:

1. **Migrar todas las filas `historia` a `recuerdo`** conservando todos sus campos. No se convierten automáticamente en finales felices.
2. **Los recuerdos mantienen la ruta pública `/historias/<slug>`** para no romper enlaces existentes. Los eventos siguen en `/eventos/<slug>`.
3. **La portada de un recuerdo es opcional pero recomendada.** En evento y `final_feliz` la portada es obligatoria para publicar.

Si producto cambia alguna de estas decisiones, se anota aquí antes de tocar código.

## 2. Tipos, estados y rutas

Tipos canónicos (`WEB_TIPOS` tras P1):

| Tipo | Uso | Ruta pública | Pestaña del gestor |
|---|---|---|---|
| `animal` | Ficha individual de animal | `/animales/<slug>` | Animales · Fichas |
| `animal_grupo` | Publicación de grupo | `/animales/<slug>` | Animales · Grupos |
| `evento` | Evento público | `/eventos/<slug>` | Eventos |
| `recuerdo` | Historia o recuerdo | `/historias/<slug>` | Recuerdos |
| `final_feliz` | Galería de finales felices | **Sin ruta individual** | Finales felices |
| `voluntario_evento` | Convocatoria interna de voluntariado | No pública (siempre privada) | Voluntariado |

Reglas de compatibilidad:

- `historia` es un **tipo legado de solo lectura** hasta la migración. El lector y el compositor lo tratan como `recuerdo`. Las escrituras nuevas usan `recuerdo`; P1 no crea filas nuevas con `tipo=historia`.
- Las filas `historia` existentes **no** se convierten en `final_feliz`.
- `animal_grupo` y `voluntario_evento` se conservan sin cambios de contrato.
- `final_feliz` no tiene slug, URL, canonical, ficha, SEO, sitemap, redirección ni lápida 410.

Estados de publicación (`WEB_ESTADOS`): `borrador`, `privado`, `publicado`, `oculto`, `retirado`.

- Solo `publicado` y `listed=true` sale al canal público.
- `borrador`, `privado` y `oculto` no salen al canal público.
- `retirado` en evento/recuerdo/animal/animal_grupo conserva la fila y el slug como lápida 410 y no permite reutilizar el slug.
- `retirado` u `oculto` en `final_feliz` solo lo saca de la galería: **no genera lápida ni 410**. Puede restaurarse a borrador como el resto de publicaciones no animales.

## 3. Modelo de datos y formularios

Los campos existentes de la hoja `WebPublicaciones` se conservan. Los campos nuevos de P1 son aditivos o se guardan dentro de `evento_json`, `media_json` y `seo_json`; no se renombran columnas existentes.

### 3.1 Campos comunes

| Formulario | Campo guardado | Nota |
|---|---|---|
| Título / nombre | `titulo` | Obligatorio para publicar en todos los tipos |
| Descripción larga | `contenido_html` | Obligatoria en evento y recuerdo; no existe en `final_feliz` |
| Descripción corta | `extracto` | Solo evento (`≤ 160`). En recuerdo es automática y no se pide |
| Portada | `media_json.coverImage` | Obligatoria en evento y `final_feliz`; opcional recomendada en recuerdo |
| Galería y vídeos | `media_json.gallery`, `media_json.videos` | Opcionales en evento y recuerdo; no existen en `final_feliz` |
| Estado | `estado_publicacion` | El formulario simplificado ofrece `borrador` y `publicado`; los demás estados se conservan para acciones existentes |
| Etiquetas y CTA | `tags_json`, `cta_json` | Opcionales en evento y recuerdo |
| SEO y dirección web | `slug`, `seo_json`, `indexable`, `listed`, `featured`, `orden` | Avanzado en evento y recuerdo; no existe en `final_feliz` |

Categoría pública: deja de ser obligatoria para evento, recuerdo y `final_feliz`. Si falta:

- evento → `Eventos`
- recuerdo → `Recuerdos`
- `final_feliz` → sin categoría pública

Los valores existentes de filas antiguas se conservan.

### 3.2 Evento

Básico visible:

- `titulo` obligatorio.
- `evento_json.startDate` obligatorio (`YYYY-MM-DD` en la zona horaria del evento; por defecto `Europe/Madrid`).
- `evento_json.endDate` opcional; `allDay`, `startTime`, `endTime` y `timezone` opcionales.
- `extracto` obligatorio, texto plano, máximo 160 caracteres.
- `contenido_html` obligatorio con el editor visual; se mantiene el mínimo actual de 40 caracteres.
- Portada obligatoria con subida y recorte cuadrado.
- Lugar principal opcional: `evento_json.location.name` (un único campo visible en básico).
- Estado de publicación: borrador o publicado.

Avanzado plegado:

- Galería y vídeos (`media_json.gallery`, `media_json.videos`).
- Logística e inscripción: `location.address`, `location.city`, `location.onlineUrl`, `organizer`, `audience`, `registration`, `sessions`, `agenda` (los campos actuales de `evento_json`).
- SEO y dirección web: slug, meta title, meta description, opciones de indexación.
- Opciones: etiquetas y CTA.

No se piden presentación de ficha, archivos extra, iconos ni atajos de fecha repetidos.

### 3.3 Recuerdo

Básico visible:

- `titulo` obligatorio.
- `contenido_html` obligatorio con el editor visual; mínimo actual de 40 caracteres.
- Portada opcional pero visible y recomendada.
- Estado de publicación: borrador o publicado.

Avanzado plegado:

- Galería y vídeos.
- SEO y dirección web.
- Etiquetas y CTA.

Reglas propias:

- **No existe campo de descripción corta.** Para listados, `excerpt` y meta description se obtienen de `contenido_html`: texto plano, sin etiquetas HTML, espacios normalizados y máximo 160 caracteres. El valor antiguo de `extracto` se conserva en la fila, pero no se usa como entradilla pública de un recuerdo nuevo.
- No se piden fecha de evento ni logística.
- No se piden presentación de ficha, archivos extra ni iconos.

### 3.4 Final feliz

Formulario mínimo, sin secciones avanzadas:

- Elegir origen: **Animal adoptado** o **Subir a mano**.
- Animal adoptado: buscador limitado a animales con estado `adoptado`; solo se muestran nombre, foto y especie. Al elegir uno se rellenan nombre y foto.
- Subir a mano: nombre y foto.
- El nombre y la foto se pueden corregir antes de publicar.
- Vista previa cuadrada y acción principal «Publicar»; acción secundaria «Guardar borrador».

Guardado:

- `titulo` = nombre.
- `media_json.coverImage` = foto.
- `origen_tipo: 'animal'` y `origen_id` se guardan solo como referencia interna cuando se elige un animal adoptado; **nunca salen al canal público**.
- Si se reutiliza la foto del animal, el backend copia el archivo a la carpeta de media `finales-felices` y guarda la copia como portada. El archivo y la ficha del animal no se modifican.
- Si el animal no tiene foto, se exige subir una portada antes de publicar.
- No tiene `slug`, `categoria`, `estado_publico`, `contenido_html`, `extracto`, SEO, galería, vídeos, etiquetas ni CTA.
- El alta que necesita subir una foto antes de guardar debe indicar que se está creando un borrador (P3).

### 3.5 Datos antiguos que no se muestran

Se conservan en la fila y en el backend aunque desaparezcan de los formularios nuevos:

- `ficha_json` y `css_publicacion` («Presentación de la ficha»).
- `documents_json`, `media_json.icons` («Archivos y datos extra» e iconos).
- Campos de logística, sesiones, organizer, contacto y CTA de eventos que no se muestren en el básico.
- `extracto` y `categoria` antiguos de recuerdos.
- `slug_historial` y cualquier dato SEO manual existente.

`WEB_FICHA_PLANTILLAS` sigue aceptando `ficha` e `historia` para leer filas antiguas; no se ofrece presentación de ficha en los formularios nuevos.

## 4. Validación por tipo

La validación se aplica al **publicar** (`estado_publicacion = 'publicado'`). Guardar borrador, privado u oculto no bloquea por campos incompletos; devuelve avisos si se intenta publicar.

| Tipo | Obligatorio para publicar | No obligatorio |
|---|---|---|
| `animal` / `animal_grupo` | Reglas actuales: título, slug válido, categoría, estado público, contenido ≥ 40, portada, meta descripción o extracto; reglas de grupo y de animal fallecido/baja | — |
| `evento` | Título, `startDate` válida, `extracto` (1–160), `contenido_html` ≥ 40, portada | Categoría, estado público (se completa por defecto), slug (se genera), meta descripción (se genera), presentación de ficha, archivos extra |
| `recuerdo` | Título, `contenido_html` ≥ 40 | Portada, extracto (se genera), categoría (se completa), slug (se genera), meta descripción (se genera), presentación de ficha |
| `final_feliz` | Nombre (`titulo`) y portada | Slug, categoría, estado público, descripción larga/corta, fecha, SEO, meta descripción, galería, vídeos, etiquetas, CTA |
| `voluntario_evento` | Siempre privado; no se publica | — |

Reglas adicionales:

- Si el evento tiene `endDate`, no puede ser anterior a `startDate`.
- Un `final_feliz` que nace de un animal adoptado solo puede elegir origen `adoptado`; el backend comprueba el estado y no modifica al animal.
- Un final feliz incompleto puede guardarse como borrador, pero no publicarse.
- El error de publicación devuelve `faltan` con `campo` y `mensaje`, igual que ahora.

## 5. SEO automático

Las mismas reglas viven en el gestor y en el backend. El backend las aplica cuando faltan los campos, no solo el formulario.

### 5.1 Reglas

| Tipo | Slug | Meta title | Meta description | Imagen social |
|---|---|---|---|---|
| `evento` | `slug(titulo)-AAAA-MM-DD` usando la fecha local de `startDate` | `titulo` | `extracto` (máximo 160) | Portada |
| `recuerdo` | `slug(titulo)` | `titulo` | Primeros 160 caracteres de `contenido_html` en texto plano | Portada; vacía si no hay portada |
| `final_feliz` | — | — | — | — |

- `slug(texto)` = minúsculas, sin acentos, caracteres no alfanuméricos a guiones, guiones repetidos colapsados, máximo 80 caracteres.
- La fecha del slug de evento sale de `startDate` en la zona horaria del evento (`event.timezone`, por defecto `Europe/Madrid`). Nunca se usa un corte UTC de una fecha convertida.
- Si el slug ya existe en el mismo tipo (contando slugs actuales e históricos de otras filas), se prueba `-2`, `-3`, etc.
- `canonical` = dominio público + ruta del tipo (`/eventos/<slug>`, `/historias/<slug>`). `final_feliz` no tiene canonical.

### 5.2 Campos manuales y restablecimiento

- Por defecto, slug, meta title y meta description son automáticos.
- Si una persona edita manualmente uno de esos campos, ese campo deja de ser automático y se respeta su valor. Aparece la acción «Restablecer automático».
- «Restablecer automático» vuelve a calcular el campo con la regla actual y lo marca como automático.
- Los indicadores se guardan en `seo_json` como `autoSlug`, `autoMetaTitle` y `autoMetaDescription` (booleanos). En filas antiguas sin indicador: se considera automático si el valor está vacío o coincide con la regla; si difiere, se conserva como manual.

### 5.3 URL publicada estable

- Mientras la publicación está en borrador (nunca publicada), el slug automático se actualiza al cambiar título o fecha.
- Una publicación que ya estuvo publicada **no cambia de URL sola**: si cambia el título o la fecha, el slug se conserva. Solo cambia si se edita manualmente o si se pulsa «Restablecer automático».
- Cada slug anterior se guarda en `slug_historial` con fecha. `redirects` devuelve 301 del slug antiguo al actual solo para publicaciones servidas.
- Los cambios de meta title y meta description automáticos sí se actualizan al cambiar título, descripción corta o descripción larga, aunque la publicación ya esté publicada, mientras el campo siga en automático.
- `final_feliz` no tiene slug ni historial de slugs.

## 6. Canal público

### 6.1 Endpoints

Se mantiene el contrato actual y se añaden alias explícitos:

| Endpoint | Resultado |
|---|---|
| `publicaciones` sin `type` | Tipos con ficha pública (`animal`, `animal_grupo`, `evento`, `recuerdo`). Excluye `final_feliz` y `voluntario_evento` |
| `publicaciones?type=evento` | Eventos publicados |
| `publicaciones?type=recuerdo` | Recuerdos publicados, incluido legado `historia` normalizado |
| `publicaciones?type=final_feliz` | Galería de finales felices publicados |
| `eventos-publicos` / `/v1/eventos` | Alias de `type=evento` |
| `historias-publicas` / `/v1/historias` / `/v1/blog` | Alias compatible de `type=recuerdo` |
| `recuerdos-publicos` / `/v1/recuerdos` | Alias explícito de `type=recuerdo` (nuevo en P1) |
| `finales-felices-publicos` / `/v1/finales-felices` | Alias explícito de `type=final_feliz` (nuevo en P1) |
| `publicacion?slug=<slug>` o `/api/publicaciones/<slug>` | Detalle de animal, grupo, evento o recuerdo. Nunca devuelve `final_feliz` |
| `redirects` | Solo publicaciones con ruta y slug; nunca `final_feliz` |
| `retiradas` | Solo publicaciones con ruta y slug; nunca `final_feliz` ni `voluntario_evento` |
| `sitemap` | Solo tipos con URL individual e `indexable`; nunca `final_feliz` ni `voluntario_evento` |
| `taxonomias?type=recuerdo` | Vocabulario acotado al tipo; acepta los tipos nuevos |

Un `final_feliz` oculto, privado, borrador o retirado no aparece en `finales-felices-publicos` ni en `publicaciones?type=final_feliz`. Pedir un detalle por su id o inventar un slug no devuelve ficha ni 410: devuelve publicación no encontrada.

### 6.2 Payload de evento y recuerdo

Se mantiene el objeto `Publicacion` actual (`webConstruirPublicacion`) con `type: 'evento' | 'recuerdo'`, ruta correcta, `seo` efectivo y `coverImage`/`excerpt` calculados. Cambios:

- `type` usa `recuerdo` (nunca `historia` en el canal nuevo).
- `excerpt` y `seo.metaDescription` de un recuerdo salen del extracto automático de `contenido_html` si el campo está en automático.
- Un evento conserva el bloque `event` completo y su `category` por defecto `Eventos`; un recuerdo no lleva bloque `event`.
- `ficha` solo viaja en detalle/preview, nunca en listados.

### 6.3 Payload de final feliz

La galería recibe un objeto mínimo, sin campos de ficha:

```json
{
  "id": "web_zz_test_final",
  "type": "final_feliz",
  "title": "ZZ TEST Final",
  "coverImage": {
    "src": "https://example.org/final-cuadrado.jpg",
    "alt": "ZZ TEST Final"
  },
  "orden": 0,
  "publishedAt": "2026-12-16T10:00:00.000Z"
}
```

- Sin `slug`, `url`, `canonical`, `category`, `status`, `seo`, `contentHtml`, `excerpt`, `animal` ni `origen_id`.
- Se ordena por `orden` y, después, por `publishedAt` como el resto del listado cuando se pide `sort=orden` o por defecto.
- La foto sale en formato cuadrado en el visor; la galería no tiene enlace, botón «Ver ficha» ni «Me gusta».

## 7. Media

Carpetas dentro de la raíz de media (`DRIVE_WEB_FOLDER_ID`):

| Tipo | Carpeta de tipo | Subcarpeta de ficha |
|---|---|---|
| `animal` / `animal_grupo` | `animales` | slug de la publicación |
| `evento` / `voluntario_evento` | `eventos` | slug de la publicación |
| `recuerdo` y legado `historia` | `historias` (se conserva para no mover archivos) | slug de la publicación |
| `final_feliz` | `finales-felices` | id de la publicación (no tiene slug) |

- `webCarpetaPublicacion` y `webRutaCarpeta` usan este mapa en P1.
- La foto de un `final_feliz` se sube o se copia dentro de `finales-felices/<id>`; si se copia desde un animal, la copia es independiente y el archivo original no se toca.
- Las imágenes y vídeos públicos se comparten con enlace de solo lectura como ahora; los documentos siguen privados.

## 8. Migración `historia → recuerdo`

Alcance y garantías:

- Solo cambia `tipo` de `historia` a `recuerdo` en filas de `WebPublicaciones`.
- Conserva todas las columnas: `id`, `origen_id`, `slug`, `slug_historial`, `estado_publicacion`, `indexable`, `listed`, `featured`, `orden`, `titulo`, `extracto`, `contenido_html`, `css_publicacion`, `categoria`, `estado_publico`, `especie`, `autor`, `tags_json`, `media_json`, `documents_json`, `media_folder_id`, `seo_json`, `cta_json`, `animal_json`, `evento_json`, `ficha_json`, fechas y versión.
- No modifica `Animales`, familias, adopciones, archivos de Drive ni publicaciones de otros tipos.
- No crea `final_feliz`.
- Es idempotente: si se repite, no cambia filas ya migradas.
- Se ejecuta con copia previa de la hoja y primero en modo de solo lectura (dry-run) con recuento de filas afectadas. Solo se aplica con autorización y tras revisar el recuento.
- Mientras quede alguna fila `historia` sin migrar, el lector la normaliza a `recuerdo` y el canal público no la duplica ni la expone como `historia`.

## 9. Resumen y salud del gestor

`webResumen` en P1:

- `resumen` contiene `animal`, `animal_grupo`, `evento`, `recuerdo` y `final_feliz`. Las filas legadas `historia` cuentan en `recuerdo`.
- `totales` suma también `recuerdo` y `final_feliz` (y mantiene los totales actuales de animales, grupos y eventos).
- `incompletas` usa la validación por tipo de la sección 4. No marca un `final_feliz` como incompleto por falta de SEO; solo por falta de nombre o portada.
- `sin_seo` excluye `final_feliz`. Un recuerdo con contenido válido y SEO automático no cuenta como sin SEO.
- `salud.huerfanas` sigue limitada a animales y grupos.
- `salud.slugs_duplicados` ignora `final_feliz` (no tiene slug) y compara slugs de los tipos con ruta.
- `salud.sin_portada` solo cuenta tipos con portada obligatoria (`animal`, `animal_grupo`, `evento`, `final_feliz`); un recuerdo sin portada no es incompleto.
- `voluntario_evento` sigue fuera de los totales públicos del gestor como hasta ahora.

## 10. Prerender y retiradas

- El prerender solo genera páginas para publicaciones servidas con ruta y slug: `animal`, `animal_grupo`, `evento` y `recuerdo`.
- `final_feliz` no genera página HTML, no entra en `sitemap.xml`, no genera lápida y no genera redirección.
- `voluntario_evento` nunca entra en el prerender.
- Un recuerdo conserva `/historias/<slug>`; un evento conserva `/eventos/<slug>`.
- Ocultar o retirar un final feliz solo lo quita de la galería y del listado público; no deja página 410.

## 11. Criterios de aceptación para P1

- `WEB_TIPOS` acepta `recuerdo` y `final_feliz`; las escrituras nuevas no crean `historia`.
- Validación por tipo probada con datos `ZZ TEST`: evento, recuerdo y final feliz; borrador pasa, publicado incompleto se bloquea con `faltan`.
- Slug automático de evento con fecha local y de recuerdo; sufijos `-2`, `-3`; URL publicada estable; historial y redirección.
- Meta title/meta description automáticos; edición manual los desactiva; «Restablecer automático» los recupera.
- `final_feliz` sin slug, SEO ni descripción; su portada se guarda en `finales-felices`; si viene de animal adoptado, se copia la foto sin tocar al animal.
- Migración `historia → recuerdo` en dry-run y aplicación con recuento, conservando todos los campos.
- Resumen y salud separados; `final_feliz` no cuenta como incompleto por SEO.
- Pruebas locales en verde y prueba de producción con datos `ZZ TEST` (crear, publicar, ocultar, retirar y limpiar) antes de pasar a P2.

## 12. Verificación de P0

- **Local:** `npm test` → 438 tests, 438 pass, 0 fail, 0 skip (16/12/2026). No se modificó código de producto.
- **Producción:** comprobación de solo lectura de que el frontend publicado responde y sirve `sw.js` v941, y de que el backend responde `config-publica` con éxito. No se crearon ni leyeron datos del gestor para esta prueba; P0 no despliega cambios de código.
- **Commit:** documentación y plan actualizados en `docs/` y `memory.md`; `apps-script/CartelConfig.gs` sigue fuera de git.
