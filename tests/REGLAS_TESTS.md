# Tests: cuándo sí y cuándo no

No se ejecuta `npm test` completo en cada push. Un push solo ejecuta los tests que tocan los archivos cambiados. Si el cambio es solo de texto, documentación o `CACHE_NAME`, no se prepara test nuevo y se anota «hecho» en `docs/cambios/`.

## Regla rápida

| Cambio | ¿Test? | Qué hacer |
| --- | --- | --- |
| Lógica pura (slug, validaciones, cálculos, parseos) | Sí | Test unitario nuevo o ampliado del área |
| Pantalla o acción nueva que se puede romper | Sí | Test que cubra el flujo real |
| Texto, comentarios, documentación | No | Anotar en `docs/cambios/` y no ejecutar nada |
| Solo `CACHE_NAME` en `src/sw.js` | No | Actualizar los tests de caché existentes y ejecutar solo esos |
| CSS visual | Solo si cambia un patrón medible | `npm run auditar:local` o revisión visual; `diseno.test.js` si se tocan tokens |
| Backend Apps Script | Manual | Se despliega y prueba a mano con sus tests locales (no versionados) |
| Script que necesita credenciales o backend | Manual | Anotarlo como trabajo manual y no correrlo en automático |

## Paso a paso en cada cambio

1. Copiar `docs/cambios/_PLANTILLA.md` a `docs/cambios/AAAA-MM-DD-nombre.md` y rellenarlo.
2. Marcar **¿Necesita tests?** con Sí, No o Manual.
3. Si es Sí: crear o ampliar el test y añadirlo en `tests/REGISTRO_TESTS.json` (si es un archivo nuevo de `src/` o `scripts/`).
4. Ejecutar solo los tests que indica el registro con `node scripts/tests-de-cambios.mjs` (o `--estricto` para exigir la nota).
5. Si es No: el test ya existe o no aplica; el script no ejecuta nada y lo indica.

## Registro de cambios ya comprobados

- **2027-01-01 · Botones fuera de Web con aviso genérico: carga bajo demanda de web.js.** `web-carga-diferida.test.js` nuevo (3 pruebas: wrappers de Voluntarios y ficha del animal cargan `web.js`, aviso si falla y etiquetas de respaldo); `realtime-fase2.test.js` actualizado (el interruptor de tiempo real usa `showSnackbar` sin error); 10 tests de caché a `gn-encuestas-v1128`. Dirigidos 38/38; `npm run lint` OK; `tests-de-cambios --estricto`: 536/536 (exit 0); verificado en navegador con JS local sobre producción y datos reales de solo lectura (escrituras bloqueadas). Nota en `docs/cambios/2027-01-01-botones-web-carga-diferida.md`.

- **2027-01-01 · Gestor web: desactivar el borrador genérico en las publicaciones web.** Formularios web con `data-borrador="0"` (sin borrador genérico). `web-borradores-tipos.test.js` (9 pruebas) y `borradores-formulario.test.js` ampliados; 10 tests de caché a `gn-encuestas-v1127`. Prueba en navegador con API simulada 6/6; `npm run lint` OK; `tests-de-cambios --estricto`: 450/450 (exit 0). Nota en `docs/cambios/2027-01-01-gestor-web-borrador-generico.md`.

- **2026-12-31 · Gestor web: disponibilidad de slug en eventos, recuerdos y prensa.** Test nuevo `web-slug-disponibilidad.test.js` (7 pruebas); 10 tests de caché a `gn-encuestas-v1126`. Dirigidos: 7/7; `npm run lint` OK; `tests-de-cambios --estricto`: 439/439 (exit 0). Nota en `docs/cambios/2026-12-31-gestor-web-slug-disponibilidad.md`.

- **2026-12-31 · Gestor web: borradores locales separados por tipo de publicación nueva.** Test nuevo `web-borradores-tipos.test.js` (8 pruebas, incluida la revisión previa al commit del 2027-01-01: guardar o limpiar un tipo no borra el borrador antiguo de otro); 10 tests de caché a `gn-encuestas-v1125`. Dirigidos: 440/440; `npm run lint` OK; `tests-de-cambios --estricto`: 440/440 (exit 0). Nota en `docs/cambios/2026-12-31-gestor-web-borradores-tipos.md`.

- **2026-12-31 · Gestor web: menos lecturas a Sheets y refresco solo de la pestaña afectada.** Test nuevo `web-lecturas-selectores.test.js` (13 pruebas); 10 tests de caché a `gn-encuestas-v1124`; ajustados `web.test.js` y `web-ficha-desactualizada.test.js`. Dirigidos: **295/295**; `npm run lint` OK; `tests-de-cambios --estricto`: **425/425** (exit 0). Nota en `docs/cambios/2026-12-31-gestor-web-menos-lecturas.md`.

- **2026-12-21 · Consultas web: también los correos de «[Web] Contacto general».** `apps-script/ConsultasWeb.gs` busca con `{subject:"[Web] Consulta de adopción" subject:"[Web] Contacto general"}` y acepta el asunto `[Web] Contacto general…` en `_cwAsuntoEsConsulta_`. `consultas-web.test.js` 23/23 (nuevo caso con la plantilla real del formulario de contacto). Nota en `docs/cambios/2026-12-21-consultas-web-contacto-general.md`. `apps-script/` no está versionado: hay que subir `ConsultasWeb.gs` a Apps Script y crear versión nueva del Web App.

- **2026-12-21 · Mejoras rápidas: ordenación en Socios y Auditoría, aviso de scroll horizontal con columna fija, sin `window.confirm` y docs al día.** Test nuevo `mejoras-tablas-confirm-docs.test.js` (8 pruebas); 9 tests de caché a `gn-encuestas-v1038`. `npm test` 681/681; `tests-de-cambios --estricto` 344/344; `verificar-scroll-tablas.mjs` en escritorio/tablet/móvil OK. Nota en `docs/cambios/2026-12-21-mejoras-tablas-scroll-confirm-docs.md`.

- **2026-12-21 · Pulido UI/UX: contadores en singular/plural, detalle legible en auditoría, contraste y acción discreta en Donaciones.** Test nuevo `mejoras-ui-ux-diciembre.test.js` (10 pruebas); 9 tests de caché a `gn-encuestas-v1037`. `tests-de-cambios --estricto`: **336/336**; `auditar:local`: 138 vistas, 6 roles, 0 avisos. Nota en `docs/cambios/2026-12-21-ui-ux-pulido.md`.

- **2026-12-20 · KPIs clicables en los hubs (Acogidas, Adopciones, Apadrinamientos) y limpieza de estilos de tarjetas.** Test nuevo `kpis-hubs-clickables.test.js` (3 pruebas). Actualizados los 7 tests de caché a `gn-encuestas-v1007`. Nota en `docs/cambios/2026-12-20-kpis-clickables-hubs.md`.

- **2026-12-20 · Fase 5 del Plan A (usuarios/roles UI, hash de fotos, etiquetas Groq, cola offline y dry-run de backup).** Tests: `fase5-plan-a.test.js` (51 pruebas: interfaz, backend local con `vm`, stubs y fixtures, despacho real de los endpoints de usuarios con admin/no admin, 500 explicado si falta Acceso.gs, 404 con backend antiguo, sin datos reales ni llamadas externas); tests de caché actualizados a `gn-encuestas-v1005` (`backups-panel`, `milanuncios-ui`, `papelera`, `push-panel`, `recordatorios-pagina`). Dirigidos: **94/94**; `npm test`: **536/536** (0 omitidas con backend local); `tests-de-cambios --estricto`: **231/231**. Backend v360 en despliegue nuevo (activo v357) y pantallas sin probar en navegador.

- **2026-12-20 · Papelera de reciclaje (`#papelera`).** Pantalla solo admin (listado de eliminados y restauración con confirmación). Test nuevo `papelera.test.js` (7 de interfaz y 3 de backend local que se omiten sin `apps-script/`); tests de caché actualizados a `gn-encuestas-v1003`. Dirigidos: **44/44**; `npm test`: **486/486**. Backend desplegado (v357) comprobado con `health` y `papelera` con token falso (401). No hecho: prueba con sesión admin real ni ejecución en Actions.

- **2026-12-19 · Reglas de tests.** Este documento, `tests/REGISTRO_TESTS.json`, `scripts/tests-de-cambios.mjs` y la nota de cambio. No necesita test automático: `node scripts/tests-de-cambios.mjs` devuelve que no aplica ningún test y `--estricto` pasa con la nota en `docs/cambios/`. No se volvió a ejecutar `npm test` completo.

- **2026-12-19 · Web Contenido con dashboard, Publicaciones y Consultas web.** Tests: `web-contenido.test.js` (14), `sync-vistas.test.js`, `consultas-web.test.js`, `otras-funciones.test.js`, `voluntarios-navegacion.test.js`, `animales-refresh-fase1.test.js`, `backups-panel.test.js`, `milanuncios-ui.test.js`, `push-panel.test.js`, `recordatorios-pagina.test.js`, `web-media-cards.test.js`. Último completo: **476/476**. Revisión visual local 1440 y 390. No hecho: backend real y login Google.
- **2026-12-19 · Otras funciones, Otras mejoras y auditorías.** `npm test` **476/476** tras los cambios; pruebas dirigidas de cada área en verde.
- **2026-12-19 · Milanuncios, buscador, prensa, ficha configurable, backups y push.** Documentado en `memory.md`; `npm test` y `auditar:local` en verde cuando se hizo cada entrega.

## Qué se ejecuta en cada push

- Los workflow de GitHub Actions ya no lanzan la suite completa: cada push ejecuta solo los tests del registro de los archivos cambiados.
- El deploy a GitHub Pages sigue ejecutando `npm test` completo porque es el último control antes de publicar. No es en cada push local.
- Para la suite completa cuando haga falta: `npm test`.
