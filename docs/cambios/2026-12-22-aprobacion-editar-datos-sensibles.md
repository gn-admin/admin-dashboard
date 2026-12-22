# 2026-12-22 — Editar datos personales al aprobar una solicitud de voluntariado

- **Qué cambia:** al aprobar una solicitud (desde la respuesta del formulario o desde una ficha en `SOLICITUD`) se pueden corregir nombre, email, DNI/NIE, teléfono, fecha de nacimiento, localidad, dirección postal y código postal. Si cambia algún dato sensible, el panel pide confirmación con los valores antiguos y nuevos antes de guardar. Si se cancela, no se envía nada.
- **Archivos:** `src/js/dashboard.js`, `src/sw.js` y 9 tests de caché, `tests/voluntarios-fase4.test.js`, `memory.md`; backend local `apps-script/Voluntariado.gs` (`voluntariosAprobar` y `voluntariosAprobar-form1` guardan los datos corregidos y los usan para el enlace y el email).
- **¿Necesita tests?:** Sí; se amplía `tests/voluntarios-fase4.test.js` con la detección de cambios sensibles y la cancelación de la confirmación.
- **Comprobado:** `npm run lint`, tests de voluntariado y de caché; despliegue de `Voluntariado.gs` y prueba de aprobación en producción (ver `memory.md`).
- **Caché:** `CACHE_NAME` `gn-encuestas-v1046` → `gn-encuestas-v1047`.
