# Plan unificado — Publicaciones web y backlog UI/UX

> Documento vivo · 2026-12-16 · Rama `main` · Caché actual `gn-encuestas-v940`
> Sustituye como hoja de ruta al §8 de `docs/PLAN_UI_UX_2026-12-15.md`, que queda cerrado.
> No contiene secretos ni IDs de hojas; el repo es público.

## 1. Objetivo y alcance

Unificar en un solo plan dos líneas de trabajo:

1. **Plan de publicaciones web:** potenciar tres tipos de contenido público: **Recuerdos**, **Eventos** y **Final feliz**.
2. **Backlog UI/UX:** mejoras que quedaron fuera del plan UI/UX del 15/12/2026, ordenadas por riesgo e impacto.

Regla común: cada fase se hace en local con pruebas, se despliega solo con autorización y se documenta en `memory.md`. No se toca el proyecto externo `C:\Users\JonEg\Documents\proyectos\main` desde este repositorio.

## 2. Límites que condicionan el plan

- **Google Apps Script (GAS):** 6 minutos por ejecución y cuotas diarias; sin WebSocket; cada lectura o escritura extra cuesta tiempo. No usar polling para vigilar GitHub Actions. Los `.gs` se suben a mano a Apps Script y necesitan una versión nueva del Web App.
- **GitHub Pages/Actions:** el panel es estático. El deploy se lanza con `workflow_dispatch` y dedupe en caché; el fin del workflow no vuelve al backend sin webhook o endpoint nuevo. El cron de 30 min no es puntual. Cada cambio de JS/CSS sube `CACHE_NAME` en `src/sw.js`.
- **Canal público:** la fuente de verdad es la hoja `WebPublicaciones`; el payload viaja por JSONP/GET con whitelist estricta. `ficha` es aditivo, límite 45.000 caracteres, solo en detalle/preview. Los estados `borrador` y `oculto` no salen; `retirado` responde 410 lógico y deja lápida.
- **FCM:** entrega best-effort; un fallo de aviso nunca debe bloquear guardados ni subidas.
- **Datos:** sin migraciones ni limpiezas automáticas sin copia previa. No se publican datos personales de adoptantes ni fichas de animales `fallecido` como tipo `animal`.
- **Repo público:** `.env`, `src/js/config.js`, `apps-script/Config.gs` y el resto de `apps-script/*` quedan fuera de git. Los `.gs` locales no viajan al clonar en otro equipo.

## 3. Estado de partida

- El plan `docs/PLAN_UI_UX_2026-12-15.md` está terminado: todas sus fases figuran como ✅.
- **Backlog UI/UX ya ejecutado en local (sin desplegar):** fases B1 y B2 (avisos push de documento de voluntariado pendiente y de fallo al lanzar deploy web). Probado con `node --test tests/push-backend.test.js tests/push-panel.test.js tests/voluntarios-reparacion.test.js` → 61/61.
- **Plan de publicaciones:** el canal ya soporta `animal`, `animal_grupo`, `evento` e `historia`; el visor ya tiene secciones Animales, Grupos, Eventos e Historias y la sección Historias habla de «casos, finales felices y novedades». No existe todavía una categoría canónica específica de Recuerdos ni de Final feliz.

## 4. Fases del plan de publicaciones

### Fase P1 — Categorías y alta guiada (bajo riesgo / alto impacto)

Objetivo: publicar **Recuerdos** y **Final feliz** sin tocar el esquema de datos ni romper el contrato público. Se reutiliza el tipo `historia` con categorías canónicas; **Eventos** sigue usando el tipo `evento`.

- [ ] Añadir `Recuerdos` y `Final feliz` a `CATEGORIAS_PUBLICAS` en `src/js/web.js` y a la normalización de `webCategoriaCanonica` en `apps-script/WebPublicaciones.gs` (aceptar variantes con mayúsculas, guiones o sin tildes).
- [ ] En el gestor web, ofrecer acciones rápidas «Nuevo recuerdo» y «Nuevo final feliz» que abran el formulario actual con `tipo: 'historia'`, la categoría prefijada y la plantilla `ficha` tipo `historia`; «Nuevo evento» mantiene `tipo: 'evento'`.
- [ ] Mantener la portada opcional en historias y el CTA sin datos personales; no publicar un animal `fallecido` como ficha de animal: para Recuerdos se usa la publicación de tipo historia.
- [ ] Pruebas: canonicalización de categorías en backend, opciones del formulario y acción rápida en frontend, y actualización de pruebas de categorías existentes. Subir `CACHE_NAME` si cambia JS.
- **Archivos:** `src/js/web.js`, `apps-script/WebPublicaciones.gs`, `src/sw.js`, `tests/web-*.test.js`, `memory.md`.
- **Criterio de salida:** se crean borradores de Recuerdos/Eventos/Final feliz, se publican y el canal devuelve la categoría canónica; sin columnas nuevas.

### Fase P2 — Plantillas de contenido y presentación (riesgo medio)

Objetivo: que cada línea tenga una plantilla clara y un resultado visual coherente, reutilizando `ficha` y el compositor actual.

- [ ] Definir valores por defecto de `ficha` por categoría: bloques de datos/etiquetas/contenido/galería/videos/fichaAnimal/CTA, orden recomendado y tiempo de lectura.
- [ ] Para **Recuerdos**: sin CTA de adopción; texto de despedida/recuerdo, galería y datos del animal si procede.
- [ ] Para **Final feliz**: relato de adopción, foto/portada y CTA a la web o a la ficha pública del animal si existe.
- [ ] Para **Eventos**: revisar que el formulario actual y la plantilla cubren título, fecha, horario, lugar, portada e inscripción; no duplicar campos de evento si ya existen.
- [ ] Validar en backend `webNormalizarFicha` (45.000 caracteres, whitelist) y en visor/prerender; sin cambios en listados ni en payload de `fields=card`.
- **Archivos:** `src/js/web.js`, `src/js/publico.js`, `scripts/prerender-publico.js`, `apps-script/WebPublicaciones.gs`, fixtures/pruebas de prerender.
- **Criterio de salida:** HTML estático de una ficha de cada línea sin errores, con bloques en el orden pedido y sin `ficha` en el listado.

### Fase P3 — Enlace editorial con animales y adopciones (riesgo medio)

Objetivo: enlazar un Recuerdo o un Final feliz con el animal o caso real sin publicar datos privados.

- [ ] Añadir una relación opcional y manual (por ejemplo en `ficha` o en el JSON de la publicación) al animal público; nunca enlazar a datos de personas.
- [ ] Mostrar el enlace solo si el animal ya está publicado o se permite su ficha; si se retira, la historia sigue funcionando sin enlace roto.
- [ ] No generar publicaciones automáticas desde adopciones cerradas: el equipo cura y publica; se evita ruido y riesgo de privacidad.
- **Riesgo:** medio; requiere contrato con `main` y pruebas de retirada/oculto. No empezar hasta cerrar P1 y P2.

### Fase P4 — Prerender, SEO y contrato con la web externa `main` (riesgo medio, coordinado)

Objetivo: que la web pública externa muestre Recuerdos y Final feliz como contenido real y posicionable.

- [ ] Actualizar el contrato de entrega para `main` (secciones, categorías, `ficha` opcional, canonical, `BlogPosting`/Article, OG y sitemap).
- [ ] Ejecutar `npm run prerender` y revisar páginas estáticas, `sitemap.xml` y `robots.txt`; el deploy debe bloquear si falla.
- [ ] Si `main` necesita URLs propias (`/recuerdos/`, `/finales-felices/`), valorar un tipo nuevo `recuerdo`/`final_feliz` solo entonces: obliga a tocar `WEB_TIPOS`, visor, taxonomías, carpetas de Drive, prerender y contrato. No hacerlo por defecto.
- **Límite:** no tocar el proyecto `main` desde aquí; entregar contrato y pruebas al equipo externo.

### Fase P5 — QA y publicación controlada (bajo riesgo)

- [ ] Crear borradores `ZZ TEST` de Recuerdos, Evento y Final feliz.
- [ ] Publicar, ocultar, volver a publicar y retirar; verificar canal, página estática, sitemap y 410 lógico.
- [ ] Limpiar los datos de prueba y revisar que no queden restos en `WebPublicaciones`.
- [ ] Ejecutar `npm test`, `npm run auditar:local` y, con permiso, `npm run auditar:ui` contra producción.

## 5. Fases del backlog UI/UX

### B1 · Documento de voluntariado pendiente de validar — hecho en local

- [x] `Push.gs`: `enviarPushDocumentoVoluntario(tipo, id)` para `admin` y `coordinador`, enlace `#voluntarios-formacion?id=...`, tag `gn-voluntario-doc-<tipo>-<id>`, texto sin nombres ni DNI. Plantilla de prueba `documento-voluntario`.
- [x] `Voluntarios.gs`: aviso tras subida pública y tras subida desde el gestor solo si queda pendiente de validación; en `try/catch` para no romper la subida.
- [x] Pruebas en `tests/push-backend.test.js`.
- [ ] **Pendiente de producción:** subir los `.gs` actualizados a Apps Script, crear versión nueva y probar con un email autorizado.

### B2 · Deploy web fallido — hecho en local

- [x] `Push.gs`: `enviarPushDeployWebError(destino)` para `admin` y `coordinador`; textos `Web · Deploy fallido` / `Web · Deploy main fallido`, enlace `#web`, tags `gn-web-deploy-error` / `gn-web-deploy-main-error`, texto genérico sin tokens. Plantilla `deploy-web`.
- [x] `Code.gs`: `_webAvisarDeployFallido_` se llama tras `webDispararDeploy`/`webDispararDeployMain` en `_webAnotarDeploy`, `web-deploy` y `web-deploy-acogida`; nunca cambia la respuesta.
- [x] Pruebas en `tests/push-backend.test.js`.
- [ ] **Pendiente de producción:** subir los `.gs` y probar que un fallo de configuración avisa y que un guardado normal no se rompe.
- **No incluye:** vigilar el fin del workflow de GitHub. Exigiría webhook/endpoint nuevo o polling que gasta cuota de GAS.

### B3 · Búsqueda global y atajos de teclado (pendiente, riesgo medio / esfuerzo alto)

Alto impacto diario, pero toca cabecera, router y muchas listas. Requiere diseño de índice local, navegación y pruebas de rendimiento; no meter en un lote de bajo riesgo.

### B4 · Cupo bajo/evento cerrado y aprobación/rechazo de voluntariado (pendiente, riesgo medio)

Requiere definir datos de cupo y canales de aviso antes de codificar; separar de los avisos aditivos ya hechos.

### B5 · Acciones en notificación (pendiente, riesgo bajo / impacto medio)

Añadir `actions` en `sw.js` (por ejemplo «Abrir»); requiere probar en Android/Chrome real, subir `CACHE_NAME` y desplegar frontend. No es urgente.

### Descartado por límites

- Polling frecuente a GitHub Actions desde GAS.
- Envíos masivos sin control.
- Limpiezas o migraciones de datos automáticas sin copia.

## 6. Orden de ejecución recomendado

1. **P1 · Publicaciones base:** categorías canónicas y altas guiadas de Recuerdos/Final feliz. Bajo riesgo, alto impacto; primera fase a ejecutar.
2. **B1/B2 · Desplegar avisos push pendientes:** subir `Push.gs`, `Voluntarios.gs` y `Code.gs` a Apps Script, versión nueva y prueba real con un solo email. Ya está el código local y las pruebas.
3. **P2 · Plantillas de contenido:** defaults de `ficha` y presentación de las tres líneas.
4. **P4 · Prerender y contrato `main`:** páginas estáticas, sitemap y entrega externa.
5. **P3 · Enlace con animal/adopción:** solo si producto lo confirma; mantiene privacidad.
6. **P5 · QA y publicación controlada.**
7. **B3–B5 · Backlog restante:** búsqueda global, cupo/aprobaciones y acciones de notificación según prioridad.

## 7. Comprobaciones y despliegue

- Tests locales: `npm test` (o los tests afectados) y `npm run auditar:local`.
- Frontend: subir `CACHE_NAME` en `src/sw.js`, commit/push a `main`; GitHub Pages despliega tras tests y CI.
- Backend `.gs`: subir a mano a Apps Script, crear versión nueva del Web App y verificar con un email autorizado; no enviar pruebas masivas.
- Publicaciones: usar datos `ZZ TEST` y limpiar; no escribir datos personales reales.
- Documentar cada fase cerrada en `memory.md` y actualizar este plan.
