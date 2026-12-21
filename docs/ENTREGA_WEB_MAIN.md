# Entrega a la web pública (`main`) — canal de publicaciones

> **Fase B / P6.** Documento de handoff para el equipo que mantiene la web pública.
> **Regla:** desde este repositorio **no se modifica** `C:\Users\JonEg\Documents\proyectos\main`. Este documento describe lo que `main` debe consumir y cómo comprobarlo.
> **Fecha:** 2026-12-19 (actualizado 2026-12-21). **Canal:** backend de Apps Script ya desplegado (hoy **v373** en el despliegue del canal de publicaciones; **v369** en el panel; QA de publicaciones del 16/12/2026 y backend consolidado en 13 módulos).
> **Estado en `main` (2026-12-18):** `bf9acaf` (`feat: Historias por categorías y nueva categoría Prensa`). Producción sirve `/historias/` (Eventos, Recuerdos, Finales felices, Otras historias y Prensa), subpáginas `/historias/<categoría>/` y fichas canónicas `/publicaciones/<slug>.html` y `/post/?slug=...`. El menú superior solo tiene «Historias» (sin desplegable).
> **Cierre pendiente (imprescindible, fuera de este repo):** que el responsable de `main` confirme el checklist de §5, añada el desplegable «Historias» y registre la evidencia.

## 1. Qué tiene que hacer `main`

1. Leer el contenido publicado desde el canal público (solo lectura, sin token).
2. Usar **`type` explícito** para decidir qué renderiza cada ficha. **No inferir el tipo por el título, la categoría o la ruta.**
3. Respetar las rutas públicas y los estados (`publicado`, `oculto`, `retirado`, etc.).
4. Tratar `final_feliz` como **galería**: sin ficha, sin enlace de detalle y sin `publicacion?slug=`.
5. Mantener sin regresiones las secciones de animales, acogidas y voluntariado.

## 2. Tipos y rutas

| `type` | Ruta pública | Ficha/detalle | Sitemap | Notas |
|---|---|---:|---:|---|
| `animal` | `/animales/<slug>` (canónica en producción: `/publicaciones/<slug>.html`) | Sí | Sí | Ficha individual. Puede quedar superada por su grupo. |
| `animal_grupo` | `/animales/<slug>` | Sí | Sí | Si el grupo está publicado, la ficha individual responde 301 al grupo. |
| `evento` | Listado `/historias/eventos/`; ficha `/publicaciones/<slug>.html` o `/post/?slug=...` | Sí | Sí | Evento con fechas, sesiones, ubicación y cierre. |
| `recuerdo` | Listado `/historias/recuerdos/`; ficha `/publicaciones/<slug>.html` o `/post/?slug=...` | Sí | Sí | Mantiene la ruta histórica `/historias/`. |
| `final_feliz` | Galería `/historias/finales-felices/` | **No** | **No** | Solo galería. Sin `slug`, `url`, `canonical` ni SEO. |
| `voluntario_evento` | — | No | No | Interno/privado. No debe pedirse desde la web pública. |
| `historia` | `/historias/<slug>` (legado) | Sí | Sí | **Legado**: se trata como `recuerdo`. Solo lectura; no crear nuevas. |

**Estados de publicación:** `borrador`, `privado`, `publicado`, `oculto`, `retirado`.

- Solo sale al canal lo que está `publicado` y con `listed !== false`.
- `borrador`, `privado` y `oculto` no salen del canal.
- `retirado` deja una lápida: el detalle responde `status: "gone"` (410 lógico), el slug no se reutiliza y no aparece en sitemap ni listados.
- La web debe servir una página de retirada `noindex` en la canónica antigua (o un 410 real si su hosting lo permite).

## 3. Endpoints públicos

Base: `<API_URL>` (el `/exec` del Web App de Apps Script). Todos son **GET**, **sin token**, y devuelven JSON.

- **JSONP:** añadir `callback=<nombre>` si se consume desde otro origen sin CORS.
- **Caché:** interna de ~60 s. `nocache=1` fuerza lectura fresca.
- **Estado lógico:** Apps Script responde HTTP 200; el contrato real es `status` (`success`, `error`, `gone`, `warning`).

| Endpoint | Alias | Para qué |
|---|---|---|
| `?endpoint=publicaciones` | `/api/publicaciones`, `/v1/publicaciones` | Listado general con filtros. |
| `?endpoint=publicacion&slug=<slug>` | `/api/publicaciones/<slug>` | Detalle completo de una ficha. |
| `?endpoint=eventos-publicos` | `/v1/eventos` | Listado de eventos. |
| `?endpoint=recuerdos-publicos` | `historias-publicas`, `/v1/recuerdos`, `/v1/historias`, `/v1/blog` | Listado de recuerdos. |
| `?endpoint=finales-felices-publicos` | `/v1/finales-felices` | Galería de finales felices. |
| `?endpoint=animales-publicos` | `/v1/animales` | Listado de animales. |
| `?endpoint=taxonomias&type=<tipo>` | `/v1/taxonomias` | Vocabulario acotado a un tipo. |
| `?endpoint=sitemap` | `sitemap.xml`, `/v1/sitemap` | URLs publicadas con `lastmod`. |
| `?endpoint=redirects` | `/v1/redirects` | Mapa de 301 por slugs antiguos o ficha superada por grupo. |
| `?endpoint=retiradas` | — | Slugs retirados para generar páginas `noindex`. |
| `?endpoint=config-publica` | `/v1/config-publica` | Configuración pública del sitio. |

**Filtros de `publicaciones`:** `type`, `category`, `status`, `featured`, `sponsor`, `species`, `q`, `page`, `pageSize` (máx. 50), `sort` (`-publishedAt`, `publishedAt`, `title`, `updatedAt`, `orden`, `-orden`), `desde`, `fields=card`.

**Rendimiento:** los listados no incluyen la ficha completa. `ficha` y el CSS propio solo viajan en el detalle (`publicacion&slug=`), en la vista previa y en el prerender. Para listados, usar `fields=card`.

## 4. Payload que debe consumir `main`

Campos base de una publicación publicada:

```json
{
  "id": "…",
  "slug": "…",
  "type": "evento | recuerdo | animal | animal_grupo | final_feliz",
  "category": "…",
  "status": "…",
  "title": "…",
  "excerpt": "…",
  "publishedAt": "ISO",
  "updatedAt": "ISO",
  "coverImage": { "src": "…", "alt": "…" },
  "contentHtml": "…",
  "gallery": [],
  "videos": [],
  "icons": [],
  "featured": false,
  "orden": 0,
  "listed": true,
  "url": "/…/<slug>",
  "canonical": "…",
  "seo": {
    "metaTitle": "…",
    "metaDescription": "…",
    "ogImage": "…",
    "canonical": "…",
    "robots": "index,follow"
  }
}
```

- **`animal` / `animal_grupo`:** añaden `animal` y/o `group`, con la capa pública curada. No se vuelca la ficha interna completa.
- **`evento`:** añade `event` (fechas, ubicación, agenda, inscripción, cierre).
- **`final_feliz`:** payload mínimo: `id`, `type`, `title`, `coverImage`, `orden`, `publishedAt`. Sin `slug`, `url`, `canonical`, `seo` ni `contentHtml`.
- **`canonical`:** puede venir vacío mientras la base pública sea `*.github.io`; en ese caso no emitir `<link rel="canonical">` ni `og:url` con la ruta relativa.

## 5. Checklist de aceptación en `main`

- [ ] Confirmar que el render usa `type` explícito y **no** infiere por título/categoría/ruta.
- [x] Eventos: listado y ficha (verificado `/historias/eventos/` y fichas `/publicaciones/<slug>.html`).
- [x] Recuerdos: listado y ficha (verificado `/historias/recuerdos/` y fichas canónicas).
- [ ] Finales felices: solo galería; sin enlace a ficha, sin `publicacion?slug=` y fuera del sitemap (galería `/historias/finales-felices/` desplegada; falta confirmar el flujo completo).
- [ ] Animales y grupos: sin cambios; un enlace individual superado por grupo responde 301 al grupo.
- [ ] Retirados: 410 lógico o página `noindex`; nunca en sitemap ni listados.
- [ ] Sitemap, robots y redirects generados desde el canal.
- [ ] Sin regresiones en animales, acogidas y voluntariado.
- [ ] Evidencia registrada (capturas o logs, fecha y commit de `main`).
- [ ] Menú superior con acceso a las categorías (hoy solo muestra «Historias» sin desplegable).

## 6. Comprobaciones de solo lectura

Desde este repositorio:

```bash
npm run verificar:canal
```

Comprueba que cada animal del listado manda `animal.origen` (`ayuntamiento` o `nebak`). No escribe nada.

Consultas manuales (sustituir `<API_URL>`):

```bash
curl "<API_URL>?endpoint=eventos-publicos"
curl "<API_URL>?endpoint=recuerdos-publicos"
curl "<API_URL>?endpoint=finales-felices-publicos"
curl "<API_URL>?endpoint=publicacion&slug=<slug>"
curl "<API_URL>?endpoint=taxonomias&type=evento"
curl "<API_URL>?endpoint=sitemap"
```

- El token de API, si se usa para tareas de gestor, va **solo en `?token=`**, nunca en cabecera `Authorization`.
- No usar datos reales para pruebas de escritura. Si hace falta evidencia, usar `ZZ TEST <TS>` y limpiar al terminar.

## 7. Coordinación y cierre

1. Entregar este documento a quien mantenga `main`.
2. Pedir confirmación por escrito del checklist de la sección 5.
3. Si `main` detecta una diferencia de contrato, documentarla aquí antes de tocar código.
4. La Fase B se cierra cuando `main` consume el canal nuevo sin regresiones y el checklist está completo.
5. Actualizar `docs/ESTADO_GENERAL.md` y `memory.md` con la fecha y la evidencia.
