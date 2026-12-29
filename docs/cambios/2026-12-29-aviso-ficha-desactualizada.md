# 2026-12-29 — Aviso «La ficha cambió después de publicar» en el gestor web

- **Qué cambia:** el gestor web compara la fecha de la ficha interna del animal con la de su publicación. Si la ficha es más reciente y la publicación está publicada, muestra el aviso «La ficha cambió después de publicar» en la fila del listado (versión compacta con «Revisar») y en el formulario de la publicación (con fechas y botones «Revisar ficha» y «Republicar»). «Republicar» guarda de nuevo la publicación en estado publicado (renueva la fecha y lanza el deploy) y recarga el listado.
- **Archivos:** `src/js/web.js`, `src/js/dashboard-web.js`, `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js` (`gn-encuestas-v1112` → `gn-encuestas-v1113`), 10 tests de versión de caché, `tests/web-backend.test.js`, `tests/web-ficha-desactualizada.test.js` (nuevo), `tests/REGISTRO_TESTS.json`, `apps-script/WebPublicaciones.gs` (local, no versionado).
- **Backend:** `webListarAnimales` devuelve `ficha_actualizado_en` y `webGetAnimal` añade `origen.actualizado_en`. Requiere desplegar el backend en producción. Mientras no se despliegue, el frontend usa como respaldo la fecha del animal ya cargado en el panel (`Dashboard.animales`).
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/web-ficha-desactualizada.test.js` cubre la comparación de fechas, el aviso grande y compacto, la fila del listado (publicada, al día y borrador), el formulario, la acción de republicar (delegación en `cambiarEstado`, doble toque, error) y los estilos. `tests/web-backend.test.js` comprueba los campos nuevos del backend.
- **Comprobado:** `node --test tests/web-ficha-desactualizada.test.js tests/web-backend.test.js tests/web.test.js tests/diseno.test.js` (439/439), `node scripts/tests-de-cambios.mjs --estricto` (586/586) y `npm run lint` OK.
- **No comprobado:** el aviso en el navegador con datos reales ni el deploy del backend. Sin commit ni despliegue.
- **Caché:** `gn-encuestas-v1112` → `gn-encuestas-v1113`.
