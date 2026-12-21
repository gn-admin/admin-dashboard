# 2026-12-21 — Consultas web: incluir «[Web] Contacto general»

- **Qué cambia:** la búsqueda de consultas web en Gmail y el filtro por asunto aceptan también los correos del formulario de contacto general de la web (asunto `[Web] Contacto general · Nombre`). El formulario de contacto (y el modal «Contacto general») usa la misma plantilla HTML que la consulta de adopción: Nombre, Email, Teléfono, Dirección, Asunto, Animal / caso y mensaje. El lector de campos ya los extrae; solo faltaba que la búsqueda devolviera estos correos.
- **Archivos:** `apps-script/ConsultasWeb.gs` (`CONSULTAS_WEB_BUSQUEDA` con `{subject:"…" subject:"…"}` y `_cwAsuntoEsConsulta_`), `tests/consultas-web.test.js`.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `consultas-web.test.js` (nuevo caso con la plantilla real de contacto general: nombre, email, teléfono, dirección, asunto y mensaje; comprueba que la búsqueda pide ambos asuntos, que se ignora otro asunto de la web como «[Web] Voluntariado» y que «Contacto general» sin `[Web]` no entra). Verificado también el HTML generado por `js/forms-transport.js` de la web (repo `main`) contra `ConsultasWeb.gs`.
- **Comprobado:** `node --test tests/consultas-web.test.js` 23/23; `npm run lint` OK.
- **No comprobado:** la búsqueda real de Gmail con la consulta nueva (Apps Script); hay que subir `ConsultasWeb.gs` al proyecto de Apps Script y crear versión nueva del Web App.
- **Caché:** sin cambio (`gn-encuestas-v1038`); no se tocó código del panel.
