# Estado general y plan — admin-dashboard

> **Documento único para continuar desde cualquier ordenador.**
> Última actualización: 2026-12-18 · Rama: `main` · Caché local y desplegada: `gn-encuestas-v972` · Último commit UI: `c169dec` · Commit de la Fase A: `59c48a4`
>
> Este documento unifica los planes de `docs/`. El detalle y la evidencia viven en `memory.md` y en `.internal-docs/` (no versionado).

## Cómo leer este documento

- ✅ Hecho / desplegado o verificado
- 🟡 Hecho en local o parcialmente hecho
- ⏳ Pendiente
- ⚠️ Requiere acción manual, decisión o ventana controlada

## Resumen ejecutivo

| Área | Estado | Qué falta |
|---|---|---|
| UI/UX (plan 2026-12-15) | ✅ Completado (Fases 0–5) | Nada del plan UI/UX; solo backlog B3/B4 aparte. |
| Publicaciones (P0–P7 / Fase A) | ✅ Cerrada y desplegada (2026-12-17) | Solo queda el cierre formal de P6 (Fase B). |
| Web pública (`main`) — Historias | ✅ Desplegada en `main` (`bf9acaf`) | El menú superior sigue con «Historias» sin desplegable; falta la confirmación formal del checklist de Fase B. |
| Backlog avisos push B1/B2/B5 | 🟡 Hecho/desplegado | Verificación manual de B5 en Android/Chrome real. |
| Backlog UI/UX B3/B4 | 🟡 B3 desplegado; avisos B4 retirados | B3 búsqueda global/atajos desplegada en `d5a397e`; falta revisión visual. Los avisos push B4 (cupo, evento cerrado, aprobación/rechazo de voluntariado) se retiraron el 18/12/2026 (ver §3). |
| Backend Apps Script (`backend local`) | 🟡 Consolidado en 9 módulos y subido (2026-12-18) | Pendiente subir `backend local`, `backend local` y `backend local` restaurados y crear versión nueva del Web App. Verificar triggers, backup y «Revisar ahora» de Irun si no se ha hecho tras la subida. |
| Backup nocturno y Excel completo | ✅ Trigger instalado (2026-12-17) | `backend local` (antes `backend local`) con trigger diario 00:00 `crearBackupNocturno` instalado; botones «Excel completo» desplegados en `d5a397e`. |
| Revisión adopciones Ayuntamiento de Irun | ✅ Desplegada (`516a859`, `v969`) | Backend en `backend local` subido; informe con imágenes y cruce de todos los estados; limpieza de filas duplicadas de Sasha hecha. Pulsar «Revisar ahora» si no se ha hecho tras la subida. Solo informe: no crea ni da de baja animales. |

## Fases de ejecución (lo que falta)

Objetivo: cerrar lo pendiente con el menor riesgo, sin tocar datos reales y sin tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.

### Fase A — Cierre técnico de publicaciones (frontend, este repo)

**Estado:** ✅ completada y desplegada (2026-12-17)

**Cierre:** revisión móvil/accesibilidad de P7 y `npm run auditar:ui` en verde (13 rutas × escritorio/tablet/móvil, sin errores de consola ni desbordes 1440/390). Correcciones de desborde en la tabla del gestor, estado sucio/ESC en formularios editoriales, contraste y dianas táctiles del visor público, y `CACHE_NAME` en `gn-encuestas-v946`. Pruebas versionadas en verde y deploy automático de GitHub Pages desde `59c48a4`. `CACHE_NAME` actual en producción: `gn-encuestas-v971`.

### Fase B — Entrega externa de la web pública (coordinación, fuera de este repo)

**Estado:** 🟡 en curso; `main` ya tiene desplegadas las pantallas nuevas de Historias (`bf9acaf`, 2026-12-18)

**Handoff:** [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md) (contrato de `type`, rutas, endpoints, payload y checklist de aceptación).

Pasos:
1. No modificar `C:\Users\JonEg\Documents\proyectos\main` desde aquí.
2. Entregar a quien mantenga `main` el documento de handoff.
3. Pedir confirmación de que `main` usa `type` explícito y no infiere por título/categoría.
4. Validar en la web pública: eventos/listado, recuerdos/listado+ficha, finales felices solo galería (sin ficha/enlace/«Me gusta»), y que no se pidan `publicacion?slug=` para final feliz.
5. Criterio de cierre: web externa consume el canal nuevo sin regresiones y sin tocar animales/voluntariado.

**Estado verificado en producción (2026-12-18):** `www.gruponebak.net` sirve `/historias/` con 5 tarjetas (Eventos 1, Recuerdos 0, Finales felices 0, Otras historias 0, Prensa 1) y subpáginas `/historias/eventos/`, `/historias/recuerdos/`, `/historias/finales-felices/`, `/historias/otras-historias/` y `/historias/prensa/` (entrevista Cadena SER). Las fichas canónicas siguen en `/publicaciones/<slug>.html` y `/post/?slug=...`; `/eventos/<slug>` y `/historias/<slug>` dan 404. El menú superior solo muestra «Historias» (sin desplegable).

### Fase C — Verificación manual de notificación (dispositivo real)

**Estado:** ⚠️ pendiente manual

**Qué incluye:** B5 botón «Abrir» en notificación.

Pasos:
1. Usar un Android/Chrome real con una suscripción push activa del panel.
2. Disparar una notificación de prueba (flujo ya existente / plantilla de prueba) desde entorno autorizado.
3. Comprobar que aparece la acción «Abrir» y que abre la URL prevista.
4. Criterio de cierre: confirmación manual registrada en este documento/`memory.md`.

### Fase D — Backlog de producto

**Estado:** 🟡 B3 desplegado; avisos B4 retirados; falta verificación manual y subir los archivos del backend local restaurados.

**Qué incluye:** B3 y B4.

**Decisiones y cierre local:** B3 busca en animales, familias, adopciones, acogidas, voluntariado, socios y solicitudes ya cargadas, con índice en memoria, `Ctrl/Cmd+K`, flechas/Enter/Esc y deep links `#ruta?id=...`. B4 añadió el 17/12/2026 avisos push al equipo (`PUSH_ROLES_EQUIPO`) de cupo bajo/completo en eventos próximos (≤14 días, umbral de 2 plazas o menos), evento cerrado (incluido auto-cierre) y aprobación/rechazo de voluntariado. Esos cuatro avisos se retiraron el 18/12/2026 porque avisaban al mismo equipo que hacía la acción (ver §3); se conserva la lógica de eventos, cupo y validaciones. `backend local` (antes `backend local`) está subido a Apps Script; trigger diario 00:00 `crearBackupNocturno` instalado el 17/12/2026 (6 activadores en total). `backend local`, `backend local` y `backend local` restaurados quedan pendientes de subir.

#### D1. B3 — Búsqueda global y atajos de teclado
1. Definir alcance: qué entidades busca (animales, personas, solicitudes, publicaciones, etc.) y desde dónde.
2. Diseñar índice local en memoria (sin nuevas llamadas costosas por pulsación).
3. Implementar UI de búsqueda + navegación por teclado + atajos.
4. Añadir tests de rendimiento/filtrado y auditoría local.
5. Criterio de cierre: búsqueda útil, rápida, accesible y sin romper router/foco.

#### D2. B4 — Cupo bajo/evento cerrado y aprobación/rechazo de voluntariado (avisos retirados el 18/12/2026)
1. Definir reglas de negocio: qué es “cupo bajo”, quién recibe aviso, cuándo se considera “evento cerrado”, y si el voluntario recibe aviso de aprobación/rechazo.
2. Definir privacidad del texto (sin datos sensibles en pantalla bloqueada).
3. Implementar backend/frontend según corresponda; `backend local` solo despliegue manual.
4. Probar con datos ZZ TEST / token de prueba, nunca envío masivo.
5. Criterio de cierre: avisos correctos, sin duplicados y sin romper flujos existentes.

### Resumen rápido de ejecución

- **Ahora mismo:** cierre formal de Fase B (checklist y confirmación en `main`) y subida a Apps Script de `backend local`, `backend local` y `backend local` restaurados.
- **Cuando haya móvil real:** cerrar Fase C.
- **Frontend:** B3 y B5 desplegados; falta verificación manual (revisión visual de B3 y prueba de B5 en móvil real). Los avisos B4 se retiraron.

## 1. Plan UI/UX 2026-12-15 — COMPLETADO

| Fase / punto | Estado | Nota |
|---|---:|---|
| Fase 0 — línea base y arnés local | ✅ | `npm run auditar:local`, 105 vistas / 5 roles / 0 avisos. |
| Fase 1 — UI/UX bajo riesgo | ✅ | A-01/A-02, vacíos con CTA, frescura, stepper móvil, deshacer estado, borradores por cuenta. |
| Fase 2 — rendimiento percibido / refresco | ✅ | Refresco por vista, arranque diferido, sin doble render, sync pausado al guardar, web lazy por pestaña, overlay solo destructivo/subidas, carga por bloques, presupuestos, preconnect/defer. |
| Fase 3.2 — deep-links `#ruta?id=...` | ✅ | `3e1a895`. |
| Fase 3.1 — plantillas push accionables + tags | ✅ | `backend local` versión 285. |
| Fase 3.3 — 3 alertas push prioritarias | ✅ | Nuevos casos adopción/acogida, contrato firmado/devuelto, recordatorio evento 24 h. |
| Fase 3.4 — log/resumen envíos + limpieza tokens | ✅ | Hoja `Log`, límite 4 min, limpieza 90 días. |
| 15b — salud de avisos push en panel | ✅ | `#push` solo admin, versión 284/288 según lote. |
| Fase 3.5 — prueba push con 1 token | ✅ | Verificada con ZZ TEST. |
| Fase 4.4 — aviso DNI duplicado | ✅ | Bloquea aprobación duplicada; probado en prod con ZZ TEST. |
| Fase 4.6 — validaciones formularios | ✅ | Email/teléfono/fechas/duplicados; probado en prod con ZZ TEST. |
| Fase 4.5 — quitar de todas las sesiones de evento | ✅ | Probado en prod con ZZ TEST. |
| Fase 4.1 — desplegar `backend local` | ✅ | Verificado asistió→cancelado. Ahora está dentro de `backend local`. |
| Fase 4.2 — campos faltantes Google Form voluntariado | ✅ | Descartada por decisión del usuario (16/12/2026). |
| Fase 4.3 — reparación fichas antiguas | ✅ | Simulación en prod: 0 reparables; no aplicada. |
| Fase 5 — verificación final en producción | ✅ | `auditar:ui` 44 comprobaciones en verde; pruebas ZZ TEST en verde. |
| Revisión UI/UX general (18/12/2026) | ✅ | Revisión visual con datos de ejemplo en 1440/820/390 px y `auditar:local` (114 vistas, 0 avisos). Primera ronda: frescura de Avisos push en móvil, tarjetas 2×2 en tablet, plurales y botón «Cerrar» en la búsqueda (`v970`, commit `237d92a`). Segunda ronda: acogidas, adopciones, apadrinamientos, donaciones, almacén, reportes, Irun, herramientas y fichas de acogida/adopción; plurales, textos de tarjetas, enlaces táctiles de 24 px, KPIs de Irun en tablet y memoria anual. Tercera ronda: botón «Ver web municipal» junto a «Revisar ahora», «Referencias a revisar» antes de los listados, orden de Herramientas y menú móvil sin separadores redundantes. `CACHE_NAME` v971 desplegado en `main` (commit `c169dec`). |
| Revisión formularios/modales (18/12/2026) | ✅ | Revisión visual 1440/820/390 de formularios y modales de acogidas, adopciones, apadrinamientos, donaciones y almacén: toast con modal abierto arriba, material de acogida táctil (44 px) y tildes. `CACHE_NAME` v972 en `main`. |

## 2. Plan de publicaciones — FASE A CERRADA (P6 en curso en `main`)

| Fase | Estado | Nota |
|---|---:|---|
| P0 — contrato y decisiones | ✅ | Tipos/rutas/estados/SEO/compatibilidad cerrados. |
| P1 — backend/API + migración `historia → recuerdo` | ✅ | Apps Script versión 290 desplegada. Migración no aplicada: no había historias reales; publicaciones no-animal de prueba eliminadas. |
| P2 — gestor web (pestañas Recuerdos/Eventos/Finales felices) | ✅ | Implementado en local y desplegado. |
| P3 — formulario Eventos simplificado | ✅ | Campos esenciales visibles; avanzado opcional. |
| P4 — SEO automático | ✅ | Metas generadas; edición manual solo en avanzado. |
| P5 — visor público y prerender | ✅ | Evento/recuerdo con ficha; final feliz solo galería (sin slug/sitemap/410 individual). |
| P6 — entrega externa para `main` | 🟡 | `main` ya tiene desplegadas las categorías de Historias (`bf9acaf`); falta confirmación formal del checklist en `docs/ENTREGA_WEB_MAIN.md`. No tocar repo externo desde aquí. |
| P7 — QA y cierre | ✅ | QA funcional ZZ TEST, revisión móvil/accesibilidad y `auditar:ui` en verde; desplegado en `59c48a4` con `CACHE_NAME` v946. |

### Datos de la QA de publicaciones (16/12/2026)

- Backend versión **290**.
- ZZ TEST `20261216183422`: evento, recuerdo y final feliz creados/publicados/ocultados/retirados/restaurados/eliminados; sin restos ZZ TEST.
- El canal público quedó con **93 fichas de animal** y **0 eventos/recuerdos**.
- Evidencia local no versionada: `test-results/qa-publicaciones-zz-test-2026-12-16.log`.

## 3. Backlog UI/UX / avisos

| ID | Estado | Nota |
|---|---:|---|
| B1 — aviso push documento voluntariado pendiente de validar | ✅ | `backend local` versión 288; plantilla probada 3/3. |
| B2 — aviso push deploy web fallido | ✅ | `backend local` versión 288; plantilla probada 3/3. No vigila fin de workflow GitHub. |
| B5 — acción «Abrir» en notificación | 🟡 | Código desplegado (SW v969, desde v946). Falta prueba manual en Android/Chrome real. |
| B3 — búsqueda global y atajos de teclado | 🟡 | Implementado y desplegado (`Ctrl/Cmd+K`, modal accesible, índice en memoria, deep links); revisado visualmente en escritorio/tablet/móvil el 18/12/2026 (botón «Cerrar» en la búsqueda). `CACHE_NAME` v971 desplegado, commit `c169dec`. |
| B4 — cupo bajo/evento cerrado y aprobación/rechazo voluntariado | 🟡 | Lógica de eventos y validaciones desplegada; los avisos push de aprobación/rechazo de voluntariado, evento cerrado y cupo bajo/completo se retiraron el 18/12/2026 (avisaban al mismo equipo que hacía la acción). El resto de avisos push se restauró en `backend local`; pendiente subir y probar en real. |

## 4. Reglas operativas (no olvidar)

- No subir secretos: `.env`, `src/js/config.js`, `backend local` y `backend local` locales no se versionan (salvo `backend local` y `backend local`, sin secretos).
- Backend `backend local`: 9 módulos (`Code`, `Config`, `Acceso`, `SyncComun`, `Voluntariado`, `Push`, `WebPublicaciones`, `Irun`, `Mantenimiento`). Lo sube manualmente el responsable a Apps Script y crea versión nueva del Web App.
- **Backup nocturno:** `backend local` (antes `backend local`) está en Apps Script con el trigger diario 00:00 `crearBackupNocturno` instalado (17/12/2026). Desinstalar con `desinstalarTriggerBackupNocturno`.
- **Revisión adopciones Irun:** en `backend local` (antes `backend local`). Activador diario a las 08:00 instalado (`instalarTriggerAdopcionesIrun`); `revisarAdopcionesIrun` guarda solo un informe en `ScriptProperties` (sin tocar hojas ni animales). Desinstalar con `desinstalarTriggerAdopcionesIrun`.
- Frontend: `git push` a `main` despliega tras CI; si cambia JS/CSS, subir `CACHE_NAME`.
- Datos de prueba: usar `ZZ TEST <TS>`, limpiar y no tocar datos reales.
- No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.
- Fase 4.3 (reparación fichas antiguas): ya simulada con 0 cambios; **nunca aplicar sin copia previa y ventana controlada**.

## 5. Referencia clave (compacta)

- **Backend en 9 módulos (2026-12-18):** `backend local`, `backend local`, `backend local` (Auth + Roles + DataFilter), `backend local`, `backend local` (Voluntarios + VoluntarioActividades), `backend local`, `backend local`, `backend local` (CartelConfig + Cartel + AdopcionesIrun) y `backend local` (BackupDatos + ResetDatos + AutorizarCorreo). Retirados `backend local`, `backend local` y `backend local` (copia en `backups/legacy-gs/2026-12-18/`). Subidos a Apps Script el 18/12/2026; los triggers siguen valiendo porque los nombres de función no cambian.
- **backend local restaurado (2026-12-18):** se reconstruyeron en local las funciones perdidas al pisar `backend local` en producción: log de envíos (`Log`), salud `#push` (`estadoAvisosPush`, solo admin), pruebas por plantilla con filtro por email, nuevos casos, contratos firmados/devueltos, documento de voluntariado, deploy web fallido, recordatorio de eventos 24 h, limpieza de tokens y textos sin nombres/DNI. Retirados los avisos B4 (voluntariado aprobado/rechazado, evento cerrado, cupo bajo/completo) y sus llamadas en `backend local`. `tests/push-backend.test.js` 53/53 en verde. Pendiente subir `backend local`, `backend local` y `backend local` a Apps Script y crear versión nueva.
- **Publicaciones contrato (cerrado P0):** tipos `animal`, `animal_grupo`, `evento`, `recuerdo`, `final_feliz`, `voluntario_evento` (interno). `historia` legado = `recuerdo` (solo lectura, no crear nuevas). `recuerdo` mantiene ruta `/historias/<slug>` en el contrato; la web `main` usa fichas canónicas `/publicaciones/<slug>.html` y `/post/?slug=...`; `final_feliz` sin slug/ficha/sitemap/410. Estados: borrador/privado/publicado/oculto/retirado.
- **Migración `historia → recuerdo`:** no aplicada (no había historias reales; publicaciones no-animal de prueba eliminadas). Canal: 93 animales, 0 eventos/recuerdos.
- **QA publicaciones (16/12/2026):** ZZ TEST `20261216183422` (evento, recuerdo, final feliz) crear/publicar/ocultar/retirar/restaurar/eliminar, sin restos. Backend v290.
- **Fase A (17/12/2026):** P7 móvil/accesibilidad + `auditar:ui` en verde; `CACHE_NAME` v946; desplegado en `59c48a4`.
- **B3/B4 y cierre local (17/12/2026):** búsqueda global `Ctrl/Cmd+K`; avisos push de cupo bajo/completo (eventos próximos ≤14 días, ≤2 plazas), evento cerrado y aprobación/rechazo de voluntariado (retirados el 18/12/2026); `backend local` y exportaciones Excel completas. `CACHE_NAME` local v949; `npm test` 2256 tests (2247 pass, 0 fail, 9 skip); `auditar:local` 108 vistas / 5 roles / 0 avisos.
- **Informe Ayuntamiento Irun y adopciones duplicadas (2026-12-18):** `backend local` cruza todos los estados del gestor (MAX Ref. 17961 ya no sale como «En la web y no en el gestor»); informe con imágenes de gestor y web; botón «Revisar ahora» y modal en Dashboard y Animales; `asignarCandidatura` y altas con id fijo evitan adopciones duplicadas. Sasha en producción quedó con una sola fila (`418471e9-7094-4bfb-9b4f-b8531f62c26e`), animal `be87a8c1-22b3-41a2-b6aa-f7ac52a06af4` en `en_adopcion`, candidatura `cand_mxs3du5gx5sr` en `elegido` y encuesta `pre-adopcion-gatos::resp_28` en `finalizada`. Commit `516a859`; `CACHE_NAME` y producción v969.
- **Rediseño Web / Contenido (17/12/2026):** el resumen pasa a una barra única de métricas segmentada; «Grupos» es pestaña principal (Animales, Grupos, Eventos, Recuerdos, Finales felices); los filtros dejan de ser una tarjeta; cada fila de escritorio muestra una acción principal discreta y un menú `⋮` con opciones ligeras (portalizado para no recortarse). `CACHE_NAME` v952.
- **Carnet, informe Irun y topbar (17/12/2026):** carnet de voluntariado con el verde de la agrupación (`#1FC95B`) y logo de Nebak a la izquierda del título; dashboard con botón «Informe Ayuntamiento Irun»; Animales con botón «Informe Ayuntamiento Irun» (revisar ahora o ver el informe); modal con imágenes de gestor y web; topbar sin «Panel / », con búsqueda, frescura y actualizar visibles en escritorio, tablet y móvil.
- **Timeout del poll `sync` (17/12/2026):** cada `sync` tarda 2-6 s; `API.getSync` pasa a 15000 ms con un intento y `_syncAhora` registra un solo aviso por racha de fallos (se rearma al recuperar).
- **Categoría pública «Prensa» (17/12/2026):** añadida a `CATEGORIAS_PUBLICAS` (`src/js/web.js`); el formulario de evento/recuerdo admite la categoría pública «Prensa»; la entrevista de Cadena SER se guardó con esa categoría. Desplegado en `d7fc001`.
- **Entrega externa (P6, Fase B):** la web externa debe usar `type` explícito (`evento|recuerdo|final_feliz|animal|animal_grupo`), no inferir por título/categoría. `final_feliz` sin `slug/url/canonical` y no pedir `publicacion?slug=`. Endpoints: `eventos-publicos`, `recuerdos-publicos` (o `historias-publicas` compatible), `finales-felices-publicos`, `publicacion?slug=`, `redirects`, `sitemap`. Contrato completo en `docs/ENTREGA_WEB_MAIN.md`. **No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.**
- **Despliegue:** frontend por push a `main` (CI). `backend local` manual a Apps Script + versión nueva Web App. Datos de prueba siempre `ZZ TEST <TS>` y limpiar.

## 6. Detalle y evidencia

- [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md): handoff de la Fase B (contrato del canal y checklist de aceptación en `main`).
- [`memory.md`](../memory.md): registro único de lo entregado y verificado.
- `.internal-docs/` (no versionado): `PENDIENTES.md` (trabajo pendiente), `GESTOR_WEB_PLAN_Y_ENDPOINTS.md` (contrato del canal y del gestor) y `DEPLOY_GS.md` (runbook de despliegue y rollback).

## 7. Nota de mantenimiento

Cuando se complete un punto pendiente:
1. Actualizar este archivo (estado y orden).
2. Actualizar `memory.md` si hubo cambio real desplegado/verificado.
3. Si cambia JS/CSS, subir `CACHE_NAME` en `src/sw.js`.
