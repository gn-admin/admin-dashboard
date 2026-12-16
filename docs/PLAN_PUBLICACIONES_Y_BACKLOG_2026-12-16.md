> **Resumen unificado:** ver [`ESTADO_GENERAL.md`](ESTADO_GENERAL.md). Este documento conserva el detalle de publicaciones y backlog.

# Plan unificado — Publicaciones web y backlog UI/UX

> Documento vivo · 2026-12-16 · Rama `main` · Caché actual `gn-encuestas-v944` (local; pendiente de commit/push)
> Este documento une el **plan de publicaciones** (Recuerdos, Eventos y Finales felices) con el **backlog UI/UX** que quedó fuera de `docs/PLAN_UI_UX_2026-12-15.md`.
> No contiene secretos ni IDs de hojas; el repo es público.
> **P0 cerrada (16/12/2026):** contrato en `docs/CONTRATO_PUBLICACIONES_2026-12-16.md` y entrega externa en `docs/ENTREGA_EXTERNA_MAIN_PUBLICACIONES_2026-12-16.md`.

## 1. Alcance y estado

1. **Plan de publicaciones — P0–P5 implementados en local y backend desplegado (versión 290, 16/12/2026); P7 (QA con `ZZ TEST`) ejecutada el 16/12/2026; P6 (entrega externa) pendiente.** P0 fija decisiones, contrato y entrega externa; P1–P5 implementan el gestor, el canal y el visor. La QA `ZZ TEST 20261216183422` se completó (crear, publicar, ocultar, retirar, restaurar, eliminar y limpieza estática). La migración `historia → recuerdo` no se aplicó: no hay historias reales y las 5 publicaciones no-animal (1 recuerdo y 4 eventos de prueba) se eliminaron por API; el canal queda con 93 fichas de animal y 0 eventos/recuerdos. Quedan pendientes en P7 la revisión móvil/accesibilidad y `auditar:ui`; el commit/push del frontend ya se realizó (`d43685e`, `567acb0`).
2. **Backlog UI/UX — B1, B2 y B5 hechos y desplegados; B3–B4 pendientes.** Detalle en la sección 5.
3. El plan `docs/PLAN_UI_UX_2026-12-15.md` está terminado; su §8 apunta a este documento.

Reglas de trabajo: cada fase se hace en local con pruebas, se despliega solo con autorización y se documenta en `memory.md`. No se toca el proyecto externo `C:\Users\JonEg\Documents\proyectos\main` desde este repositorio.

## 2. Límites que condicionan el plan

- **Google Apps Script (GAS):** 6 minutos por ejecución y cuotas diarias; sin WebSocket; cada lectura o escritura extra cuesta tiempo. No usar polling para vigilar GitHub Actions. Los `.gs` se suben a mano a Apps Script y necesitan una versión nueva del Web App.
- **GitHub Pages/Actions:** el panel es estático; el deploy se lanza con `workflow_dispatch` y dedupe en caché. El fin del workflow no vuelve al backend sin webhook o endpoint nuevo. El cron de 30 min no es puntual. Cada cambio de JS/CSS sube `CACHE_NAME` en `src/sw.js`.
- **Canal público:** la fuente de verdad es la hoja `WebPublicaciones`; el payload viaja por JSONP/GET con whitelist estricta. `ficha` es aditivo, límite 45.000 caracteres, solo en detalle/preview. `borrador` y `oculto` no salen; `retirado` responde 410 lógico y deja lápida.
- **Prerender:** genera una página HTML y una entrada de sitemap por publicación. Los **finales felices no deben tener ficha propia** ni entrada en sitemap ni lápida.
- **FCM:** entrega best-effort; un fallo de aviso nunca debe bloquear guardados ni subidas.
- **Datos y privacidad:** sin migraciones ni limpiezas automáticas sin copia previa. No publicar datos personales de adoptantes ni fichas de animales `fallecido` como tipo `animal`.
- **Repo público:** `.env`, `src/js/config.js`, `apps-script/Config.gs` y el resto de `apps-script/*` quedan fuera de git. Los `.gs` locales no viajan al clonar en otro equipo.

---

## 3. Plan de publicaciones (propuesta)

### 3.1 Diagnóstico actual

- El gestor mezcla Eventos e Historias en una sola pestaña y en un único modal.
- El modal de evento tiene demasiados campos y secciones plegadas: fecha/hora, sesiones, ubicación, organizador, inscripción, galería, vídeos, documentos, iconos, CTA, etiquetas, presentación de ficha y SEO.
- El tipo `historia` se usa para cosas distintas. La web externa intenta separar finales, eventos y recuerdos por texto de categoría o título; eso no es fiable.
- Finales felices no existe como publicación: se deriva de historias o animales adoptados.
- El backend exige portada, slug, categoría, contenido y meta descripción a todos los tipos. Un final feliz de foto + nombre no encaja en esas reglas.
- El prerender genera una ficha HTML y una entrada de sitemap para cada publicación. Un final feliz no debe tener ficha propia.
- Grupos es un tipo real y no debe desaparecer, aunque no esté en la lista de cuatro tipos pedidos.

### 3.2 Tipos de publicación propuestos

| Tipo | Uso | Campos principales |
|---|---|---|
| `animal` | Fichas de animales | Se mantiene como está |
| `animal_grupo` | Grupos | Se conserva; pasa a vista o pestaña secundaria dentro de Animales |
| `evento` | Eventos públicos | Título, fecha/hora, descripción corta, descripción larga, portada; galería y vídeos opcionales |
| `recuerdo` | Historias y recuerdos | Título, descripción larga, portada; galería y vídeos opcionales |
| `final_feliz` | Galería de finales felices | Nombre del animal + foto |
| `voluntario_evento` | Convocatorias internas | Se conserva como está |

- Las filas antiguas `historia` se tratan como `recuerdo` para no perder datos. **No se convierten automáticamente en finales felices.**
- `animal_grupo` y `voluntario_evento` se conservan.

### 3.3 Navegación del gestor

Pestañas principales, en este orden:

1. **Animales** — segmento «Fichas / Grupos».
2. **Eventos**.
3. **Recuerdos**.
4. **Finales felices**.

Cada pestaña tiene su propia acción principal:

- Animales → «Publicar animal» o «Publicar grupo».
- Eventos → «Nuevo evento».
- Recuerdos → «Nuevo recuerdo».
- Finales felices → «Nuevo final feliz».

Desaparece el selector oculto de tipo dentro de «Más opciones». Cada formulario es específico y no una plantilla única con campos escondidos.

### 3.4 Formularios simplificados

#### Evento

- **Básico, siempre visible:** título obligatorio; fecha de inicio obligatoria, fecha de fin, todo el día y horas; descripción corta obligatoria (máximo 160 caracteres); descripción larga obligatoria con el editor visual; portada obligatoria con subida y recorte cuadrado; lugar principal opcional como un único campo; estado de publicación (borrador o publicado).
- **Avanzado, plegado por defecto:** multimedia (galería y vídeos); logística e inscripción (dirección, ciudad, URL online, organizador, contacto, público, modalidad, inscripción y sesiones); SEO y dirección web (slug, meta title, meta description y opciones de indexación); opciones (etiquetas y CTA).

#### Recuerdo

- **Básico:** título obligatorio; descripción larga obligatoria; portada opcional pero visible y destacada (propuesta); estado de publicación.
- **Avanzado:** galería y vídeos; SEO y dirección web; etiquetas y CTA.
- No hay campo de descripción corta. Para listados y SEO se obtiene un extracto automático de la descripción larga, limpio de HTML y limitado a 160 caracteres.

#### Final feliz

Formulario mínimo, sin secciones avanzadas:

- Elegir «Animal adoptado» o «Subir a mano».
- En «Animal adoptado»: buscador de animales con estado adoptado; al elegir uno se rellenan nombre y foto.
- En «Subir a mano»: nombre y foto.
- Vista previa cuadrada y botón principal «Publicar»; opción secundaria «Guardar borrador».

Reglas:

- Solo se muestran animales adoptados y datos mínimos: nombre, foto y especie.
- Si el animal no tiene foto, se pide subir una.
- El nombre y la foto se pueden corregir antes de publicar.
- Al publicar, el animal interno no se modifica.
- La foto se guarda en la carpeta `finales-felices`. Si se reutiliza la foto del animal, conviene copiarla para que el final no dependa de cambios futuros en su ficha.
- No se piden slug, SEO, descripción corta, descripción larga, galería ni vídeos.

#### Campos que se quitan de Evento y Recuerdo

- «Presentación de la ficha».
- «Archivos y datos extra» e iconos.
- Atajos de fecha repetidos.
- El bloque redundante «Se rellena solo»; se sustituye por una línea de resumen del SEO automático.
- Los datos antiguos que existan en esos campos se conservan en el backend, aunque no se muestren.

### 3.5 SEO automático

Reglas únicas para gestor y backend:

- **Evento:** slug `slug(título)-AAAA-MM-DD` usando la fecha de inicio del evento; meta title = título; meta description = descripción corta; imagen social = portada. Si cambia el título, la descripción corta o la fecha, los campos automáticos se actualizan.
- **Recuerdo:** slug `slug(título)`; meta title = título; meta description = primeros 160 caracteres de la descripción larga sin HTML; imagen social = portada. Mismas reglas de edición manual y restablecimiento.
- Si una persona edita el slug, meta title o meta description, ese campo deja de ser automático. Aparece un botón «Restablecer automático».
- Una publicación ya publicada no cambia de URL sola al cambiar la fecha; el slug se conserva y los cambios quedan en el historial de slugs.
- Si el slug ya existe, se añade `-2`, `-3`, etc.
- El backend debe aplicar las mismas reglas cuando falten esos campos, no solo el formulario.
- El slug de evento usa la fecha local (`startDate`), no una fecha convertida a UTC.

### 3.6 Canal público, visor y web externa

- Añadir `recuerdo` y `final_feliz` a `WEB_TIPOS`.
- `historias-publicas` puede mantenerse como endpoint compatible, pero el contrato nuevo debe distinguir los tipos. Propuesta: añadir consultas explícitas por tipo o un endpoint de editoriales.
- `final_feliz` no tiene ficha propia, no tiene URL individual y no entra en `sitemap.xml`.
- El prerender no debe generar páginas para finales felices ni lápidas de retirada para ellos.
- En el visor público:
  - **Eventos:** tarjetas actuales con fecha.
  - **Recuerdos:** tarjetas con imagen y título.
  - **Finales felices:** galería de foto cuadrada + nombre, sin enlace, sin botón «Ver ficha» y sin «Me gusta».
- Los recuerdos pueden mantener la ruta `/historias/<slug>` para no romper enlaces existentes. Los eventos siguen en `/eventos/<slug>`.
- En la web externa (`main`) hay que cambiar, como entrega separada:
  - `blog-render-index.js`: usar el tipo explícito y quitar la clasificación por título/categoría.
  - `publicaciones-api.js`: normalizar los tipos nuevos.
  - Vista de galería de finales felices y estilos de tarjetas/recuerdos.
  - Evitar duplicados entre los finales nuevos y los antiguos derivados de historias.

### 3.7 Puntos a corregir antes de implementar

- **Migración de `historia`:** decidir si todas pasan a `recuerdo` o si queda un estado legado de solo lectura. Propuesta: migrarlas a `recuerdo` conservando todos sus campos.
- **Grupos:** no deben perderse al reorganizar las pestañas; quedan dentro de Animales.
- **Finales duplicados:** al cortar la fuente antigua de finales, hay que evitar que aparezcan dos veces.
- **Portada de recuerdo:** propuesta de opcional pero recomendada. Si debe ser obligatoria, es un cambio de una línea en la validación.
- **Validación por tipo:** el backend actual bloquea publicar sin categoría, slug y meta descripción. Hay que separar las reglas de evento, recuerdo y final feliz.
- **Resumen y salud del gestor:** los contadores actuales agrupan evento e historia; hay que separar evento, recuerdo y `final_feliz` y no marcar como incompleto un final feliz por no tener SEO.
- **Multimedia:** al subir una foto antes de guardar, el sistema crea un borrador. Hay que hacerlo visible en el formulario de final feliz para no crear borradores sin avisar.
- **Retirar u ocultar un final feliz:** debe quitarlo de la galería sin crear una página 410 ni una lápida.
- **SEO con fechas:** el slug debe usar la fecha local del evento (`startDate`), no una fecha convertida a UTC.
- **Pruebas y caché:** hacen falta pruebas de validación por tipo, slug automático, SEO automático, galería, prerender sin ficha de final feliz y contadores. Si se toca `web.js` o `publico.js`, hay que subir `CACHE_NAME`.

### 3.8 Decisiones confirmadas en P0 (16/12/2026)

1. Migrar todas las `historia` a `recuerdo`.
2. Mantener la ruta `/historias/<slug>` para recuerdos.
3. Dejar la portada de recuerdo como opcional recomendada.

Detalle y consecuencias en `docs/CONTRATO_PUBLICACIONES_2026-12-16.md` §1.

### 3.9 Fases de ejecución del plan de publicaciones

#### Fase P0 — Contrato y decisiones (bajo riesgo) — cerrada el 16/12/2026

- [x] Confirmar las tres decisiones de §3.8.
- [x] Fijar contrato de tipos, validación por tipo, reglas SEO y migración `historia → recuerdo` en `docs/CONTRATO_PUBLICACIONES_2026-12-16.md`.
- [x] Documentar la entrega externa para `main` en `docs/ENTREGA_EXTERNA_MAIN_PUBLICACIONES_2026-12-16.md`.
- **Criterio:** contrato cerrado y sin cambios de código todavía. Verificado: `npm test` 438/438 y comprobación de producción de solo lectura sin datos del gestor.

#### Fase P1 — Backend y API (riesgo medio / alto impacto)

- [x] Añadir `recuerdo` y `final_feliz` a `WEB_TIPOS` en `apps-script/WebPublicaciones.gs`.
- [x] Separar validación por tipo (evento/recuerdo/final feliz); el final feliz no exige slug, categoría, SEO ni descripción larga.
- [x] Añadir carpeta de media `finales-felices` y copiar la foto del animal si se reutiliza.
- [x] Migrar `historia → recuerdo` conservando campos; no convertir automáticamente en finales felices.
- [x] Adaptar resumen/salud y contadores del gestor; separar `evento`, `recuerdo` y `final_feliz`.
- [x] Aplicar las reglas de SEO automático también en backend cuando falten campos.
- [x] Pruebas de validación, slug, SEO, migración y contadores.
- **Despliegue (16/12/2026):** `Code.gs` y `WebPublicaciones.gs` subidos a Apps Script y desplegados en la **versión 290** (misma URL; versión 289 disponible para rollback). Gate de solo lectura en verde: `web-resumen` con `recuerdo`/`final_feliz`, endpoints públicos y alias `v1/recuerdos`/`v1/finales-felices` en `success`, y `web-animales` con eco `con_publicacion=1|0`.
- **Pendiente manual:** aplicar la migración `historia → recuerdo` con autorización y copia previa. La QA con datos `ZZ TEST` (checklist de P7) y la simulación ya se ejecutaron el 16/12/2026.

#### Fase P2 — Gestor web: pestañas, listados y acciones (riesgo medio)

- [x] Pestañas principales: Animales (segmento Fichas/Grupos), Eventos, Recuerdos, Finales felices.
- [x] Acciones principales por pestaña: «Publicar animal/grupo», «Nuevo evento», «Nuevo recuerdo», «Nuevo final feliz».
- [x] Listados y contadores separados; no marcar un final feliz como incompleto por falta de SEO.
- [x] Conservar Grupos dentro de Animales.
- [x] Pruebas de navegación, contadores y acciones; subir `CACHE_NAME`.

#### Fase P3 — Formularios simplificados (riesgo medio / alto impacto)

- [x] Evento: básico visible y avanzado plegado según §3.4.
- [x] Recuerdo: básico y avanzado, sin descripción corta; extracto automático de 160 caracteres.
- [x] Final feliz: formulario mínimo con «Animal adoptado» o «Subir a mano», vista previa cuadrada y borrador visible.
- [x] Quitar de Evento y Recuerdo los campos indicados, conservando datos antiguos en backend.
- [x] Pruebas de validación, borradores y carga de animales adoptados.

#### Fase P4 — SEO automático (riesgo medio)

- [x] Slug, meta title, meta description e imagen social automáticos en gestor y backend.
- [x] Edición manual desactiva el automatismo y muestra «Restablecer automático».
- [x] URL publicada estable al cambiar fecha; historial de slugs; sufijos `-2`, `-3`.
- [x] Fecha local del evento (`startDate`) en el slug.
- [x] Pruebas de slugs únicos, cambios de título/fecha y restablecimiento.

#### Fase P5 — Visor público y prerender (riesgo medio)

- [x] `recuerdo` mantiene `/historias/<slug>`; `final_feliz` no tiene ficha ni URL individual.
- [x] Galería de finales felices (foto cuadrada + nombre, sin enlace, sin botón «Ver ficha», sin «Me gusta»).
- [x] Prerender sin páginas ni entradas de sitemap para finales felices; sin lápidas 410 para ellos.
- [x] Retirar u ocultar un final feliz lo quita de la galería.
- [x] Pruebas y fixtures de prerender; subir `CACHE_NAME` si toca `publico.js`.

#### Fase P6 — Entrega externa para `main` (fuera de este repo)

- [ ] `blog-render-index.js`: usar el tipo explícito y quitar la clasificación por título/categoría.
- [ ] `publicaciones-api.js`: normalizar los tipos nuevos.
- [ ] Galería de finales felices y estilos de tarjetas/recuerdos.
- [ ] Evitar duplicados entre finales nuevos y los antiguos derivados de historias.
- **Límite:** no tocar `C:\Users\JonEg\Documents\proyectos\main` desde aquí; entregar contrato y pruebas al equipo externo.

#### Fase P7 — QA y cierre (bajo riesgo)

- [ ] QA de escritorio y móvil, accesibilidad, borradores visibles y caché. Verificados en escritorio local los borradores visibles y las acciones del gestor/visor; pendiente la revisión específica de móvil y accesibilidad.
- [x] Datos `ZZ TEST`: crear evento, recuerdo y final feliz; publicar, ocultar, retirar y limpiar (checklist: [`QA_PUBLICACIONES_ZZ_TEST_2026-12-16.md`](QA_PUBLICACIONES_ZZ_TEST_2026-12-16.md)). Pasada `ZZ TEST 20261216183422` completada por API con gestor, visor y estáticos verificados; contadores de vuelta al baseline; evidencia en `test-results/qa-publicaciones-zz-test-2026-12-16.log` (ignorado).
- [x] Verificar canal, prerender, sitemap y 410 solo donde corresponde. Evento y recuerdo: `gone` y lápida `noindex,nofollow`; final feliz sin ficha, lápida, sitemap ni `gone`; páginas y sitemap de prueba eliminados al limpiar. Deploys 1046–1050 en verde.
- [ ] `npm test`, `npm run auditar:local` y, con permiso, `npm run auditar:ui`. `npm run auditar:local` en verde (108 vistas, 5 roles, 0 avisos); pruebas relacionadas de publicaciones/web 391/391; `npm test` completo con 2307 tests, 2218 pass, 83 fail y 6 skip, por pruebas locales desfasadas (push/Code.gs, dashboard, cobertura, reset, voluntarios, `publico.test.js`), ajenas a la pasada `ZZ TEST`; `auditar:ui` no ejecutado (requiere permiso).
- [x] Documentar en `memory.md` y actualizar este plan. Simulación de migración `historia → recuerdo`: `total: 93`, `afectadas: 1` (`1º POP UP adopciones`), sin cambios; no se aplicó la migración real.
- **Pendiente para cerrar P7 del todo:** revisión móvil/accesibilidad, `npm run auditar:ui` con permiso, actualizar o corregir las pruebas locales desfasadas y autorizar commit/push del frontend; la migración real sigue pendiente de autorización y copia previa.

---

## 4. Backlog UI/UX

### B1 · Documento de voluntariado pendiente de validar — hecho en local

- [x] `Push.gs`: `enviarPushDocumentoVoluntario(tipo, id)` para `admin` y `coordinador`, enlace `#voluntarios-formacion?id=...`, tag `gn-voluntario-doc-<tipo>-<id>`, texto sin nombres ni DNI. Plantilla de prueba `documento-voluntario`.
- [x] `Voluntarios.gs`: aviso tras subida pública y tras subida desde el gestor solo si queda pendiente de validación; en `try/catch` para no romper la subida.
- [x] Pruebas en `tests/push-backend.test.js`.
- [x] **Producción (16/12/2026):** `.gs` subidos a Apps Script y desplegados en la **versión 288**; plantilla `documento-voluntario` probada con `granado92@gmail.com`: 3/3 enviados, 0 errores.

### B2 · Deploy web fallido — hecho en local

- [x] `Push.gs`: `enviarPushDeployWebError(destino)` para `admin` y `coordinador`; textos `Web · Deploy fallido` / `Web · Deploy main fallido`, enlace `#web`, tags `gn-web-deploy-error` / `gn-web-deploy-main-error`, texto genérico sin tokens. Plantilla `deploy-web`.
- [x] `Code.gs`: `_webAvisarDeployFallido_` se llama tras `webDispararDeploy`/`webDispararDeployMain` en `_webAnotarDeploy`, `web-deploy` y `web-deploy-acogida`; nunca cambia la respuesta.
- [x] Pruebas en `tests/push-backend.test.js`.
- [x] **Producción (16/12/2026):** versión **288**; plantilla `deploy-web` probada con `granado92@gmail.com`: 3/3 enviados, 0 errores.
- **No incluye:** vigilar el fin del workflow de GitHub. Exigiría webhook/endpoint nuevo o polling que gasta cuota de GAS.

### B3 · Búsqueda global y atajos de teclado (pendiente, riesgo medio / esfuerzo alto)

Alto impacto diario, pero toca cabecera, router y muchas listas. Requiere diseño de índice local, navegación y pruebas de rendimiento; no meter en un lote de bajo riesgo.

### B4 · Cupo bajo/evento cerrado y aprobación/rechazo de voluntariado (pendiente, riesgo medio)

Requiere definir datos de cupo y canales de aviso antes de codificar; separar de los avisos aditivos ya hechos.

### B5 · Acciones en notificación — hecho y desplegado

- [x] `sw.js`: acción «Abrir» en las notificaciones y `CACHE_NAME` **v941**; prueba en `tests/push-panel.test.js`.
- [x] Commit `3594f81` publicado; GitHub Pages desplegó `sw.js` v941 con la acción (run `49814644011`, en verde).
- [ ] **Pendiente de verificación manual:** probar el botón «Abrir» en un Android/Chrome real; no se puede automatizar desde este entorno.

### Descartado por límites

- Polling frecuente a GitHub Actions desde GAS.
- Envíos masivos sin control.
- Limpiezas o migraciones de datos automáticas sin copia.

---

## 5. Orden combinado recomendado

1. **P0 · Cerrar decisiones del plan de publicaciones** — cerrada el 16/12/2026 (contrato y entrega externa documentados).
2. **P1 · Backend/API de publicaciones** y migración `historia → recuerdo`.
3. **B1/B2 · Avisos push** ya desplegados en Apps Script versión 288 y probados en producción; queda la verificación manual de B5 en un Android/Chrome real.
4. **P2–P4 · Gestor web, formularios simplificados y SEO automático.**
5. **P5 · Visor público y prerender.**
6. **P6 · Entrega externa para `main`.**
7. **P7 · QA y cierre.**
8. **B3–B4 · Backlog restante** según prioridad.

## 6. Comprobaciones y despliegue

- Tests locales: `npm test` (o los tests afectados) y `npm run auditar:local`.
- Frontend: subir `CACHE_NAME` en `src/sw.js`, commit/push a `main`; GitHub Pages despliega tras tests y CI.
- Backend `.gs`: subir a mano a Apps Script, crear versión nueva del Web App y verificar con un email autorizado; no enviar pruebas masivas.
- Publicaciones: usar datos `ZZ TEST` y limpiar; no escribir datos personales reales.
- Documentar cada fase cerrada en `memory.md` y actualizar este plan.
