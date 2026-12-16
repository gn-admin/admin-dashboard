# Entrega externa para `main` — Publicaciones (Eventos, Recuerdos y Finales felices)

> Documento de la **fase P0** · 2026-12-16 · Repo `admin-dashboard`
> Contrato de origen: `docs/CONTRATO_PUBLICACIONES_2026-12-16.md`.
> **No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repositorio.** Esta entrega es para el equipo de la web externa; aquí solo se documenta y se prueba con datos generados.

## 1. Qué cambia para la web externa

La web externa deja de deducir el tipo de una publicación por su título o categoría. Usa el campo explícito `type` del canal público:

| `type` | Presentación |
|---|---|
| `evento` | Tarjeta de evento con fecha y datos del bloque `event` |
| `recuerdo` | Tarjeta de recuerdo con imagen y título; enlace a ficha `/historias/<slug>` |
| `final_feliz` | Galería de foto cuadrada y nombre, sin enlace, sin botón «Ver ficha» y sin «Me gusta» |
| `animal` / `animal_grupo` | Sin cambios |
| `voluntario_evento` | No sale al canal público |
| `historia` (legado) | Se normaliza a `recuerdo` si aparece en una respuesta antigua |

Reglas:

- `final_feliz` no tiene `slug`, `url`, `canonical` ni ficha individual. No se pide `publicacion?slug=` para él.
- `recuerdo` mantiene la ruta pública `/historias/<slug>`; `evento` mantiene `/eventos/<slug>`.
- El canal público no incluye `final_feliz` en `publicaciones` sin `type`; la galería se pide explícitamente con `type=final_feliz` o con el endpoint `finales-felices-publicos`.
- Ocultar o retirar un final feliz lo quita de la galería; no hay página 410 ni lápida.
- Los campos de origen del animal de un final feliz son internos y no viajan al payload público.

## 2. Endpoints que debe usar la web externa

Mantener los alias actuales y añadir los nuevos:

| Uso | Endpoint |
|---|---|
| Eventos | `eventos-publicos` o `publicaciones?type=evento` o `/v1/eventos` |
| Recuerdos | `recuerdos-publicos` (nuevo) o `historias-publicas` (compatible) o `publicaciones?type=recuerdo` o `/v1/recuerdos` |
| Finales felices | `finales-felices-publicos` (nuevo) o `publicaciones?type=final_feliz` o `/v1/finales-felices` |
| Detalle de evento o recuerdo | `publicacion?slug=<slug>` |
| Redirecciones | `redirects` (nunca contiene finales felices) |
| Sitemap | `sitemap` (nunca contiene finales felices) |

La web externa debe **normalizar** en su cliente API:

- `historia` → `recuerdo`
- `recuerdo`, `evento`, `final_feliz` → se conservan tal cual
- cualquier tipo desconocido → se descarta o se trata como contenido no editorial sin inventar una categoría

## 3. Payload de ejemplo (datos generados, no reales)

Evento:

```json
{
  "id": "web_zz_test_evento",
  "type": "evento",
  "title": "ZZ TEST Evento",
  "excerpt": "Descripción corta de prueba del evento.",
  "url": "/eventos/zz-test-evento-2026-12-20",
  "coverImage": { "src": "https://example.org/evento.jpg", "alt": "ZZ TEST Evento" },
  "seo": {
    "metaTitle": "ZZ TEST Evento",
    "metaDescription": "Descripción corta de prueba del evento.",
    "ogImage": "https://example.org/evento.jpg"
  },
  "event": {
    "startDate": "2026-12-20T00:00:00.000Z",
    "endDate": "",
    "allDay": true,
    "location": { "name": "Lugar de prueba" }
  }
}
```

Recuerdo:

```json
{
  "id": "web_zz_test_recuerdo",
  "type": "recuerdo",
  "title": "ZZ TEST Recuerdo",
  "excerpt": "Primeros 160 caracteres del texto largo de prueba.",
  "url": "/historias/zz-test-recuerdo",
  "coverImage": { "src": "https://example.org/recuerdo.jpg", "alt": "ZZ TEST Recuerdo" },
  "seo": {
    "metaTitle": "ZZ TEST Recuerdo",
    "metaDescription": "Primeros 160 caracteres del texto largo de prueba.",
    "ogImage": "https://example.org/recuerdo.jpg"
  }
}
```

Final feliz:

```json
{
  "id": "web_zz_test_final",
  "type": "final_feliz",
  "title": "ZZ TEST Final",
  "coverImage": { "src": "https://example.org/final-cuadrado.jpg", "alt": "ZZ TEST Final" },
  "orden": 0,
  "publishedAt": "2026-12-16T10:00:00.000Z"
}
```

## 4. Cambios concretos en `main` (fase P6, fuera de este repo)

1. **`blog-render-index.js`**
   - Usar `type` explícito; eliminar la clasificación por título, categoría o texto.
   - `evento`: tarjeta actual con fecha.
   - `recuerdo`: tarjeta con imagen y título; enlace a `/historias/<slug>`.
   - `final_feliz`: galería de foto cuadrada y nombre; sin enlace, sin «Ver ficha» y sin «Me gusta».
   - Normalizar `historia` legado a `recuerdo`.

2. **`publicaciones-api.js`**
   - Normalizar los tipos nuevos.
   - Añadir la consulta de galería de finales felices usando `finales-felices-publicos` o `publicaciones?type=final_feliz`.
   - No pedir detalle por slug para `final_feliz`.
   - Mantener la consulta de recuerdos por `historias-publicas`/`recuerdos-publicos` como alias compatible.

3. **Estilos y componentes**
   - Galería de finales felices con imagen cuadrada y nombre.
   - Estilos de tarjetas de recuerdos y eventos separados por tipo, no por categoría.
   - Sin botón de me gusta en finales felices.

4. **Duplicados entre finales nuevos y antiguos**
   - La fuente nueva `final_feliz` es la única fuente de la galería.
   - Al activar la galería nueva, retirar de la web externa la generación antigua de finales derivados de historias o animales adoptados.
   - No mostrar dos veces el mismo final por combinar ambas fuentes.

## 5. Orden de despliegue y aceptación

1. Este contrato se cierra en P0.
2. P1–P5 implementan tipos, formularios, SEO, visor y prerender en `admin-dashboard`.
3. P6 aplica los cambios anteriores en `main`, con pruebas propias de la web externa.
4. Antes de dar P6 por cerrada, comprobar con datos `ZZ TEST` (nunca con datos reales del gestor):
   - Un evento sale como evento con fecha.
   - Un recuerdo sale como recuerdo y abre `/historias/<slug>`.
   - Un final feliz sale en la galería con foto cuadrada y nombre, sin enlace ni me gusta.
   - Ocultar o retirar un final feliz lo quita de la galería y no deja página 410.
   - No hay finales duplicados entre la fuente nueva y la antigua.
   - Un tipo desconocido o `historia` legado no rompe el render.

## 6. Límite de esta entrega

- En este repositorio no se ha modificado ningún archivo de `C:\Users\JonEg\Documents\proyectos\main`.
- No se incluyen secretos, tokens, IDs de hojas ni datos personales.
- Las pruebas de P0 en `admin-dashboard` se hicieron en local con `npm test` y en producción con comprobaciones de solo lectura sin datos del gestor.
