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
| Publicaciones (P0–P7 / Fase A) | ✅ Cerrada y desplegada (2026-12-17) | Solo queda P6 (entrega externa a `main`, Fase B). |
| Backlog avisos push B1/B2/B5 | 🟡 Hecho/desplegado | Verificación manual de B5 en Android/Chrome real. |
| Backlog UI/UX B3/B4 | 🟡 Desplegado (2026-12-17) | B3 búsqueda global/atajos y B4 avisos push desplegados en `d5a397e`; falta revisión visual y prueba en dispositivo real. |
| Backup nocturno y Excel completo | ✅ Trigger instalado (2026-12-17) | `BackupDatos.gs` en Apps Script y trigger diario 00:00 `crearBackupNocturno` instalado; botones «Excel completo» desplegados en `d5a397e`. |
| Revisión adopciones Ayuntamiento de Irun | 🟡 Mejoras locales (17/12/2026) | `AdopcionesIrun.gs` local mejora el cruce de referencias combinadas/alias y adjunta imágenes de gestor y web; el frontend (`v953`) quita el panel del dashboard, añade botón/modal en dashboard y Animales, y muestra fecha e imágenes. Pendiente: subir `AdopcionesIrun.gs` a Apps Script, publicar `v953` y repetir la revisión. Solo informe: no crea ni da de baja animales. |

## Fases de ejecución (lo que falta)

Objetivo: cerrar lo pendiente con el menor riesgo, sin tocar datos reales y sin tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.

### Fase A — Cierre técnico de publicaciones (frontend, este repo)

**Estado:** ✅ completada y desplegada (2026-12-17)

**Cierre:** revisión móvil/accesibilidad de P7 y `npm run auditar:ui` en verde (13 rutas × escritorio/tablet/móvil, sin errores de consola ni desbordes 1440/390). Correcciones de desborde en la tabla del gestor, estado sucio/ESC en formularios editoriales, contraste y dianas táctiles del visor público, y `CACHE_NAME` en `gn-encuestas-v946`. Pruebas versionadas en verde (2242 tests, 0 fallos) y deploy automático de GitHub Pages desde `59c48a4`.

### Fase B — Entrega externa de la web pública (coordinación, fuera de este repo)

**Estado:** 🟡 en curso (2026-12-17)

**Handoff:** [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md) (contrato de `type`, rutas, endpoints, payload y checklist de aceptación).

Pasos:
1. No modificar `C:\Users\JonEg\Documents\proyectos\main` desde aquí.
2. Entregar a quien mantenga `main` el documento de handoff.
3. Pedir confirmación de que `main` usa `type` explícito y no infiere por título/categoría.
4. Validar en la web pública: eventos/listado, recuerdos/listado+ficha `/historias/<slug>`, finales felices solo galería (sin ficha/enlace/«Me gusta»), y que no se pidan `publicacion?slug=` para final feliz.
5. Criterio de cierre: web externa consume el canal nuevo sin regresiones y sin tocar animales/voluntariado.

### Fase C — Verificación manual de notificación (dispositivo real)

**Estado:** ⚠️ pendiente manual

**Qué incluye:** B5 botón «Abrir» en notificación.

Pasos:
1. Usar un Android/Chrome real con una suscripción push activa del panel.
2. Disparar una notificación de prueba (flujo ya existente / plantilla de prueba) desde entorno autorizado.
3. Comprobar que aparece la acción «Abrir» y que abre la URL prevista.
4. Criterio de cierre: confirmación manual registrada en este documento/`memory.md`.

### Fase D — Backlog de producto

**Estado:** 🟡 implementado en local y `.gs` subidos (2026-12-17); falta commit/deploy frontend y prueba real.

**Qué incluye:** B3 y B4.

**Decisiones y cierre local:** B3 busca en animales, familias, adopciones, acogidas, voluntariado, socios y solicitudes ya cargadas, con índice en memoria, `Ctrl/Cmd+K`, flechas/Enter/Esc y deep links `#ruta?id=...`. B4 avisa al equipo (`PUSH_ROLES_EQUIPO`) de cupo bajo/completo en eventos próximos (≤14 días, umbral de 2 plazas o menos como el panel), evento cerrado (incluido auto-cierre) y aprobación/rechazo de voluntariado, con textos sin DNI/email, tags estables y deduplicación por `ScriptProperties`; al reabrir se limpian los avisos. `Push.gs`, `VoluntarioActividades.gs` y `Voluntarios.gs` subidos a Apps Script y verificados; `BackupDatos.gs` también subido y trigger diario 00:00 instalado en el editor el 17/12/2026 (`crearBackupNocturno`, 6 activadores en total).

#### D1. B3 — Búsqueda global y atajos de teclado
1. Definir alcance: qué entidades busca (animales, personas, solicitudes, publicaciones, etc.) y desde dónde.
2. Diseñar índice local en memoria (sin nuevas llamadas costosas por pulsación).
3. Implementar UI de búsqueda + navegación por teclado + atajos.
4. Añadir tests de rendimiento/filtrado y auditoría local.
5. Criterio de cierre: búsqueda útil, rápida, accesible y sin romper router/foco.

#### D2. B4 — Cupo bajo/evento cerrado y aprobación/rechazo de voluntariado
1. Definir reglas de negocio: qué es “cupo bajo”, quién recibe aviso, cuándo se considera “evento cerrado”, y si el voluntario recibe aviso de aprobación/rechazo.
2. Definir privacidad del texto (sin datos sensibles en pantalla bloqueada).
3. Implementar backend/frontend según corresponda; `.gs` solo despliegue manual.
4. Probar con datos ZZ TEST / token de prueba, nunca envío masivo.
5. Criterio de cierre: avisos correctos, sin duplicados y sin romper flujos existentes.

### Resumen rápido de ejecución

- **Ahora mismo:** Fase B (handoff a `main`) con la Fase A ya desplegada.
- **Cuando haya móvil real:** cerrar Fase C.
- **Más adelante (con decisiones de producto):** D1 y D2 por separado, con pruebas y despliegue controlado.

## 1. Plan UI/UX 2026-12-15 — COMPLETADO

| Fase / punto | Estado | Nota |
|---|---:|---|
| Fase 0 — línea base y arnés local | ✅ | `npm run auditar:local`, 105 vistas / 5 roles / 0 avisos. |
| Fase 1 — UI/UX bajo riesgo | ✅ | A-01/A-02, vacíos con CTA, frescura, stepper móvil, deshacer estado, borradores por cuenta. |
| Fase 2 — rendimiento percibido / refresco | ✅ | Refresco por vista, arranque diferido, sin doble render, sync pausado al guardar, web lazy por pestaña, overlay solo destructivo/subidas, carga por bloques, presupuestos, preconnect/defer. |
| Fase 3.2 — deep-links `#ruta?id=...` | ✅ | `3e1a895`. |
| Fase 3.1 — plantillas push accionables + tags | ✅ | `.gs` versión 285. |
| Fase 3.3 — 3 alertas push prioritarias | ✅ | Nuevos casos adopción/acogida, contrato firmado/devuelto, recordatorio evento 24 h. |
| Fase 3.4 — log/resumen envíos + limpieza tokens | ✅ | Hoja `Log`, límite 4 min, limpieza 90 días. |
| 15b — salud de avisos push en panel | ✅ | `#push` solo admin, versión 284/288 según lote. |
| Fase 3.5 — prueba push con 1 token | ✅ | Verificada con ZZ TEST. |
| Fase 4.4 — aviso DNI duplicado | ✅ | Bloquea aprobación duplicada; probado en prod con ZZ TEST. |
| Fase 4.6 — validaciones formularios | ✅ | Email/teléfono/fechas/duplicados; probado en prod con ZZ TEST. |
| Fase 4.5 — quitar de todas las sesiones de evento | ✅ | Probado en prod con ZZ TEST. |
| Fase 4.1 — desplegar `VoluntarioActividades.gs` | ✅ | Verificado asistió→cancelado. |
| Fase 4.2 — campos faltantes Google Form voluntariado | ✅ | Descartada por decisión del usuario (16/12/2026). |
| Fase 4.3 — reparación fichas antiguas | ✅ | Simulación en prod: 0 reparables; no aplicada. |
| Fase 5 — verificación final en producción | ✅ | `auditar:ui` 44 comprobaciones en verde; pruebas ZZ TEST en verde. |
| Revisión UI/UX (18/12/2026) | ✅ | Revisión visual con datos de ejemplo en 1440/820/390 px y `auditar:local` (114 vistas, 0 avisos). Ronda 1 (`237d92a`, v970): frescura de Avisos push en móvil, tarjetas 2×2 en tablet, plurales y botón «Cerrar» en la búsqueda. Rondas 2 y 3: acogidas, adopciones, apadrinamientos, donaciones, almacén, reportes, Irun, herramientas y fichas de acogida/adopción; plurales, textos de tarjetas, enlaces táctiles de 24 px, KPIs de Irun en tablet, memoria anual/PDF, botón «Ver web municipal», orden de secciones y menús. `CACHE_NAME` v971 en `main`. |
| Revisión formularios/modales (18/12/2026) | ✅ | Revisión visual 1440/820/390 de formularios y modales de acogidas, adopciones, apadrinamientos, donaciones y almacén: toast con modal abierto arriba, material de acogida táctil (44 px) y tildes. `CACHE_NAME` v972 en `main`. |

## 2. Plan de publicaciones — FASE A CERRADA (P6 pendiente)

| Fase | Estado | Nota |
|---|---:|---|
| P0 — contrato y decisiones | ✅ | Tipos/rutas/estados/SEO/compatibilidad cerrados. |
| P1 — backend/API + migración `historia → recuerdo` | ✅ | Apps Script versión 290 desplegada. Migración no aplicada: no había historias reales; publicaciones no-animal de prueba eliminadas. |
| P2 — gestor web (pestañas Recuerdos/Eventos/Finales felices) | ✅ | Implementado en local y desplegado. |
| P3 — formulario Eventos simplificado | ✅ | Campos esenciales visibles; avanzado opcional. |
| P4 — SEO automático | ✅ | Metas generadas; edición manual solo en avanzado. |
| P5 — visor público y prerender | ✅ | Evento/recuerdo con ficha; final feliz solo galería (sin slug/sitemap/410 individual). |
| P6 — entrega externa para `main` | 🟡 | Handoff en `docs/ENTREGA_WEB_MAIN.md`; pendiente confirmación y validación en `main`. No tocar repo externo desde aquí. |
| P7 — QA y cierre | ✅ | QA funcional ZZ TEST, revisión móvil/accesibilidad y `auditar:ui` en verde; desplegado en `59c48a4` con `CACHE_NAME` v946. |

### Datos de la QA de publicaciones (16/12/2026)

- Backend versión **290**.
- ZZ TEST `20261216183422`: evento, recuerdo y final feliz creados/publicados/ocultados/retirados/restaurados/eliminados; sin restos ZZ TEST.
- El canal público quedó con **93 fichas de animal** y **0 eventos/recuerdos**.
- Evidencia local no versionada: `test-results/qa-publicaciones-zz-test-2026-12-16.log`.

## 3. Backlog UI/UX / avisos (pendiente)

| ID | Estado | Nota |
|---|---:|---|
| B1 — aviso push documento voluntariado pendiente de validar | ✅ | `.gs` versión 288; plantilla probada 3/3. |
| B2 — aviso push deploy web fallido | ✅ | `.gs` versión 288; plantilla probada 3/3. No vigila fin de workflow GitHub. |
| B5 — acción «Abrir» en notificación | 🟡 | Código desplegado (SW v946, `3594f81`). Falta prueba manual en Android/Chrome real. |
| B3 — búsqueda global y atajos de teclado | 🟡 | Implementado y desplegado (`Ctrl/Cmd+K`, modal accesible, índice en memoria, deep links); revisado visualmente en escritorio/tablet/móvil el 18/12/2026 (botón «Cerrar» en la búsqueda). `CACHE_NAME` v971, commit `bd60a76`. |
| B4 — cupo bajo/evento cerrado y aprobación/rechazo voluntariado | 🟡 | `.gs` subidos (Push/VoluntarioActividades/Voluntarios); pruebas locales en verde; falta prueba push real. |

## 4. Reglas operativas (no olvidar)

- No subir secretos: `.env`, `src/js/config.js`, `apps-script/Config.gs` y `.gs` locales no se versionan.
- Backend `.gs`: lo sube manualmente el responsable a Apps Script y crea versión nueva del Web App.
- **Backup nocturno:** `BackupDatos.gs` está en Apps Script con el trigger diario 00:00 `crearBackupNocturno` instalado (17/12/2026). Desinstalar con `desinstalarTriggerBackupNocturno`.
- **Revisión adopciones Irun:** activador diario a las 08:00 instalado (`instalarTriggerAdopcionesIrun`); `revisarAdopcionesIrun` guarda solo un informe en `ScriptProperties` (sin tocar hojas ni animales). Desinstalar con `desinstalarTriggerAdopcionesIrun`.
- Frontend: `git push` a `main` despliega tras CI; si cambia JS/CSS, subir `CACHE_NAME`.
- Datos de prueba: usar `ZZ TEST <TS>`, limpiar y no tocar datos reales.
- No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.
- Fase 4.3 (reparación fichas antiguas): ya simulada con 0 cambios; **nunca aplicar sin copia previa y ventana controlada**.

## 5. Referencia clave (compacta)

- **Publicaciones contrato (cerrado P0):** tipos `animal`, `animal_grupo`, `evento`, `recuerdo`, `final_feliz`, `voluntario_evento` (interno). `historia` legado = `recuerdo` (solo lectura, no crear nuevas). `recuerdo` mantiene ruta `/historias/<slug>`; `evento` `/eventos/<slug>`; `final_feliz` sin slug/ficha/sitemap/410. Estados: borrador/privado/publicado/oculto/retirado.
- **Migración `historia → recuerdo`:** no aplicada (no había historias reales; publicaciones no-animal de prueba eliminadas). Canal: 93 animales, 0 eventos/recuerdos.
- **QA publicaciones (16/12/2026):** ZZ TEST `20261216183422` (evento, recuerdo, final feliz) crear/publicar/ocultar/retirar/restaurar/eliminar, sin restos. Backend v290.
- **Fase A (17/12/2026):** P7 móvil/accesibilidad + `auditar:ui` en verde; `CACHE_NAME` v946; desplegado en `59c48a4`.
- **B3/B4 y cierre local (17/12/2026):** búsqueda global `Ctrl/Cmd+K`; avisos push de cupo bajo/completo (eventos próximos ≤14 días, ≤2 plazas), evento cerrado y aprobación/rechazo de voluntariado; `BackupDatos.gs` y exportaciones Excel completas. `Push.gs`, `VoluntarioActividades.gs`, `Voluntarios.gs` y `BackupDatos.gs` subidos y verificados; `CACHE_NAME` local v949. `npm test` 2256 tests (2247 pass, 0 fail, 9 skip); `auditar:local` 108 vistas / 5 roles / 0 avisos.
- **Irun adopciones (17/12/2026):** `AdopcionesIrun.gs` descarga el listado municipal, guarda snapshot e informe troceados en `ScriptProperties` y compara por referencia (primera ejecución = línea base). Además cruza la web con los animales disponibles del Ayuntamiento del gestor: muestra «En la web y no en el gestor», «En el gestor y fuera de la web» y referencias a revisar (varias referencias o sin referencia, con coincidencia por nombre si existe). Endpoints `irun-adopciones` (GET) e `irun-adopciones-revisar` (POST), restringidos a admin/coordinador. Activador diario a las 08:00 instalado. Web App actualizado a la versión 297 (commit `ba89ee5`, `CACHE_NAME` v950). En esta fase solo hay informe: no se crean animales ni se dan de baja fichas automáticamente. Verificado en producción con el admin de prueba (17/12/2026): panel con 63 en la web, 67 en el gestor, 4 en la web sin ficha en el gestor (Ali, Izar, Jackie, Swimming), 8 en el gestor fuera de la web (MIMI, YUKI, NAI, MILO, PANTERA, BLACKY, PERICO, EKI) y 4 referencias a revisar (FLEQUI, MIMI, Bully, ESPERANZA); modal completo; «Revisar ahora» actualizó la revisión a las 07:19:38; sin errores de consola.
- **Rediseño Web / Contenido (17/12/2026):** el resumen pasa a una barra única de métricas segmentada; «Grupos» es pestaña principal (Animales, Grupos, Eventos, Recuerdos, Finales felices); los filtros dejan de ser una tarjeta; cada fila de escritorio muestra una acción principal discreta y un menú `⋮` con opciones ligeras (portalizado para no recortarse). `CACHE_NAME` v952 (ensancha a 240 px la columna de estado para no truncar «Todos los estados»). Verificado en local (1440/390, sin desbordes ni errores de consola) y en producción con el admin de prueba (v951): pestañas y contadores correctos, Grupos carga 2 publicaciones, filtros y menú de fila operativos. El primer despliegue de v952 falló en el prerender por un `fetch failed` puntual en la ficha «dracula» y se relanzó.
- **Carnet, informe Irun y topbar (17/12/2026, local):** carnet de voluntariado con el verde de la agrupación (`#1FC95B`) y logo de Nebak a la izquierda del título; dashboard con botón «Informe Ayuntamiento Irun» que abre el último informe en modal (sin panel en el home); Animales con botón «Informe Ayuntamiento Irun» que pregunta si revisar ahora (loading) o ver el informe actual con fecha; modal con imágenes de gestor (Drive convertido a miniatura) y web; referencias combinadas `Números/Números` y alias de nombre normalizados en `AdopcionesIrun.gs`; topbar sin «Panel / », con búsqueda, frescura y actualizar visibles en escritorio, tablet y móvil. `CACHE_NAME` local `v953`; `npm test` 2259 (2250 pass, 9 skip, 0 fail) y `auditar:local` 108 vistas, 5 roles, 0 avisos. Pendiente de subir `.gs` y desplegar.
- **Timeout del poll `sync` (17/12/2026, local):** medido en producción: cada `sync` tarda 2-6 s; el corte de 8 s podía saltar en un arranque lento de Apps Script y registrar el aviso varias veces en fallos seguidos. `API.getSync` pasa a 15000 ms con un intento y `_syncAhora` registra un solo aviso por racha de fallos (se rearma al recuperar). `CACHE_NAME` local `v954`.
- **Entrega externa (P6, Fase B):** la web externa debe usar `type` explícito (`evento|recuerdo|final_feliz|animal|animal_grupo`), no inferir por título/categoría. `final_feliz` sin `slug/url/canonical` y no pedir `publicacion?slug=`. Endpoints: `eventos-publicos`, `recuerdos-publicos` (o `historias-publicas` compatible), `finales-felices-publicos`, `publicacion?slug=`, `redirects`, `sitemap`. Contrato completo en `docs/ENTREGA_WEB_MAIN.md`. **No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.**
- **Despliegue:** frontend por push a `main` (CI). `.gs` manual a Apps Script + versión nueva Web App. Datos de prueba siempre `ZZ TEST <TS>` y limpiar.

## 6. Detalle y evidencia

- [`docs/ENTREGA_WEB_MAIN.md`](ENTREGA_WEB_MAIN.md): handoff de la Fase B (contrato del canal y checklist de aceptación en `main`).
- [`memory.md`](../memory.md): registro único de lo entregado y verificado.
- `.internal-docs/` (no versionado): `PENDIENTES.md` (trabajo pendiente), `GESTOR_WEB_PLAN_Y_ENDPOINTS.md` (contrato del canal y del gestor) y `DEPLOY_GS.md` (runbook de despliegue y rollback).

## 7. Nota de mantenimiento

Cuando se complete un punto pendiente:
1. Actualizar este archivo (estado y orden).
2. Actualizar `memory.md` si hubo cambio real desplegado/verificado.
3. Si cambia JS/CSS, subir `CACHE_NAME` en `src/sw.js`.
