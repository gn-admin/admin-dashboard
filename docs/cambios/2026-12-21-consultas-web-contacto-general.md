# 2026-12-21 — Consultas web: incluir «[Web] Contacto general»

- **Qué cambia:** la búsqueda de consultas web en Gmail y el filtro por asunto aceptan también los correos del formulario de contacto general de la web (asunto `[Web] Contacto general · Nombre`). El formulario de contacto (y el modal «Contacto general») usa la misma plantilla HTML que la consulta de adopción: Nombre, Email, Teléfono, Dirección, Asunto, Animal / caso y mensaje. El lector de campos ya los extrae; solo faltaba que la búsqueda devolviera estos correos.
- **Archivos:** `apps-script/ConsultasWeb.gs` (`CONSULTAS_WEB_BUSQUEDA` con `{subject:"…" subject:"…"}` y `_cwAsuntoEsConsulta_`), `tests/consultas-web.test.js`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `consultas-web.test.js` (nuevo caso con la plantilla real de contacto general: nombre, email, teléfono, dirección, asunto y mensaje; comprueba que la búsqueda pide ambos asuntos, que se ignora otro asunto de la web como «[Web] Voluntariado» y que «Contacto general» sin `[Web]` no entra). Verificado también el HTML generado por `js/forms-transport.js` de la web (repo `main`) contra `ConsultasWeb.gs`.
- **Comprobado:** `node --test tests/consultas-web.test.js` 23/23; `npm run lint` OK.
- **No comprobado:** la búsqueda real de Gmail con la consulta nueva (hace falta una sesión con permiso de Gmail).
- **Despliegue (2026-12-21):** `ConsultasWeb.gs` subido al proyecto de Apps Script con la API (`PUT /v1/projects/{scriptId}/content`, solo ese archivo; copia previa del remoto en `backups/gs-presubida-consultas-web-2026-12-21/`) y versión **376** creada (`POST /versions`). El despliegue que usa el panel publicado pasa de v375 a **376** y el despliegue nuevo (`.env`) pasa de v361 a **376**, ambos con la misma URL. Comprobado: `content?versionNumber=376` tiene la búsqueda con ambos asuntos e iguala al local; `health` responde OK en las dos URL.
- **Caché:** sin cambio (`gn-encuestas-v1038`); no se tocó código del panel.
