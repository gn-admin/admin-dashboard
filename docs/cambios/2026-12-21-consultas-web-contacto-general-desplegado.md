# 2026-12-21 — Consultas web con «[Web] Contacto general» desplegado (backend v376)

- **Qué cambia:** `ConsultasWeb.gs` (búsqueda `is:unread {subject:"[Web] Consulta de adopción" subject:"[Web] Contacto general"}` y filtro por asunto) queda publicado en el Web App de Apps Script como versión **376**. Los dos despliegues con versión fija (el que usa el panel publicado y el de `.env`) pasan a v376 con la misma URL.
- **Archivos:** `docs/ESTADO_GENERAL.md`, `memory.md`, este nota. El código `.gs` vive fuera de git (`apps-script/` está ignorado).
- **¿Necesita tests?:** No (solo documentación; no se tocó código del panel ni del backend local).
- **Tests preparados:** ninguno nuevo; los de `tests/consultas-web.test.js` (23/23) ya cubrían la lógica.
- **Comprobado:** `GET content?versionNumber=376` contiene la búsqueda nueva y es idéntico al `apps-script/ConsultasWeb.gs` local; `GET deployments` muestra v376 en `AKfycbw4_…` (el de `config.js` publicado) y en `AKfycbyew_…` (`.env`); `health` responde `success` en ambos. El despliegue HEAD (`AKfycbxH56Ce…`) no se tocó.
- **No comprobado:** la búsqueda real de Gmail (requiere sesión con scope `gmail.readonly`).
- **Caché:** sin cambio (`gn-encuestas-v1039`).
