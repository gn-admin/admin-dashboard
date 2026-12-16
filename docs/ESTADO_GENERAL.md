# Estado general y plan — admin-dashboard

> **Documento único para continuar desde cualquier ordenador.**
> Última actualización: 2026-12-16 · Rama: `main` · Caché desplegada: `gn-encuestas-v941` · Caché local pendiente de commit: `gn-encuestas-v944`
>
> Este documento unifica los planes de `docs/`. Los documentos enlazados quedan como **detalle/evidencia**.

## Cómo leer este documento

- ✅ Hecho / desplegado o verificado
- 🟡 Hecho en local o parcialmente hecho
- ⏳ Pendiente
- ⚠️ Requiere acción manual, decisión o ventana controlada

## Resumen ejecutivo

| Área | Estado | Qué falta |
|---|---|---|
| UI/UX (plan 2026-12-15) | ✅ Completado (Fases 0–5) | Nada del plan UI/UX; solo backlog B3/B4 aparte. |
| Publicaciones (P0–P5 + P7 funcional) | 🟡 Implementado y probado con ZZ TEST | Revisión móvil/accesibilidad + `auditar:ui` de P7, y P6 entrega externa a `main`. |
| Backlog avisos push B1/B2/B5 | 🟡 Hecho/desplegado | Verificación manual de B5 en Android/Chrome real. |
| Backlog UI/UX B3/B4 | ⏳ Pendiente | B3 búsqueda global/atajos; B4 cupo bajo/cierre y aprobación/rechazo voluntariado. |

## Orden de ejecución recomendado (lo que falta)

| Orden | Punto | Estado | Dependencia / nota |
|---:|---|---:|---|
| 1 | P7 — revisión móvil/accesibilidad de publicaciones + `npm run auditar:ui` | ⏳ | Frontend ya desplegado (`d43685e`, `567acb0`); revisar con datos reales/ZZ TEST autorizados. |
| 2 | P6 — entrega externa para `main` (web pública) | ⏳ | **No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.** Usar `docs/ENTREGA_EXTERNA_MAIN_PUBLICACIONES_2026-12-16.md` como handoff. |
| 3 | B5 — verificación manual del botón «Abrir» en Android/Chrome real | ⚠️ | No automatizable desde este entorno; SW v941 ya desplegado. |
| 4 | B3 — búsqueda global y atajos de teclado | ⏳ | Riesgo medio / esfuerzo alto; diseñar índice local y navegación antes de tocar cabecera/router. |
| 5 | B4 — cupo bajo/evento cerrado y aprobación/rechazo de voluntariado | ⏳ | Definir datos de cupo y canal de aviso antes de codificar. |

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

## 2. Plan de publicaciones — EN CURSO (P6/P7 pendientes)

| Fase | Estado | Nota |
|---|---:|---|
| P0 — contrato y decisiones | ✅ | Tipos/rutas/estados/SEO/compatibilidad cerrados. |
| P1 — backend/API + migración `historia → recuerdo` | ✅ | Apps Script versión 290 desplegada. Migración no aplicada: no había historias reales; publicaciones no-animal de prueba eliminadas. |
| P2 — gestor web (pestañas Recuerdos/Eventos/Finales felices) | ✅ | Implementado en local y desplegado. |
| P3 — formulario Eventos simplificado | ✅ | Campos esenciales visibles; avanzado opcional. |
| P4 — SEO automático | ✅ | Metas generadas; edición manual solo en avanzado. |
| P5 — visor público y prerender | ✅ | Evento/recuerdo con ficha; final feliz solo galería (sin slug/sitemap/410 individual). |
| P6 — entrega externa para `main` | ⏳ | Handoff documentado; no tocar repo externo desde aquí. |
| P7 — QA y cierre | 🟡 | QA funcional ZZ TEST completada (crear/publicar/ocultar/retirar/restaurar/eliminar y limpieza). Falta revisión móvil/accesibilidad y `auditar:ui`. |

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
| B5 — acción «Abrir» en notificación | 🟡 | Código desplegado (SW v941, `3594f81`). Falta prueba manual en Android/Chrome real. |
| B3 — búsqueda global y atajos de teclado | ⏳ | Riesgo medio / esfuerzo alto. |
| B4 — cupo bajo/evento cerrado y aprobación/rechazo voluntariado | ⏳ | Requiere definir datos/canal antes de codificar. |

## 4. Reglas operativas (no olvidar)

- No subir secretos: `.env`, `src/js/config.js`, `apps-script/Config.gs` y `.gs` locales no se versionan.
- Backend `.gs`: lo sube manualmente el responsable a Apps Script y crea versión nueva del Web App.
- Frontend: `git push` a `main` despliega tras CI; si cambia JS/CSS, subir `CACHE_NAME`.
- Datos de prueba: usar `ZZ TEST <TS>`, limpiar y no tocar datos reales.
- No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.
- Fase 4.3 (reparación fichas antiguas): ya simulada con 0 cambios; **nunca aplicar sin copia previa y ventana controlada**.

## 5. Referencia clave (compacta)

- **Publicaciones contrato (cerrado P0):** tipos `animal`, `animal_grupo`, `evento`, `recuerdo`, `final_feliz`, `voluntario_evento` (interno). `historia` legado = `recuerdo` (solo lectura, no crear nuevas). `recuerdo` mantiene ruta `/historias/<slug>`; `evento` `/eventos/<slug>`; `final_feliz` sin slug/ficha/sitemap/410. Estados: borrador/privado/publicado/oculto/retirado.
- **Migración `historia → recuerdo`:** no aplicada (no había historias reales; 5 publicaciones no-animal de prueba eliminadas). Canal: 93 animales, 0 eventos/recuerdos.
- **QA publicaciones (16/12/2026):** ZZ TEST `20261216183422` (evento, recuerdo, final feliz) crear/publicar/ocultar/retirar/restaurar/eliminar, sin restos. Backend v290. Falta revisión móvil/accesibilidad y `auditar:ui`.
- **Entrega externa (P6, pendiente):** la web externa debe usar `type` explícito (`evento|recuerdo|final_feliz|animal|animal_grupo`), no inferir por título/categoría. `final_feliz` sin `slug/url/canonical` y no pedir `publicacion?slug=`. Endpoints: `eventos-publicos`, `recuerdos-publicos` (o `historias-publicas` compatible), `finales-felices-publicos`, `publicacion?slug=`, `redirects`, `sitemap`. **No tocar `C:\Users\JonEg\Documents\proyectos\main` desde este repo.**
- **Despliegue:** frontend por push a `main` (CI). `.gs` manual a Apps Script + versión nueva Web App. Datos de prueba siempre `ZZ TEST <TS>` y limpiar.

## 6. Nota de mantenimiento

Cuando se complete un punto pendiente:
1. Actualizar este archivo (estado y orden).
2. Actualizar `memory.md` si hubo cambio real desplegado/verificado.
3. Si cambia JS/CSS, subir `CACHE_NAME` en `src/sw.js`.
