# 2026-12-22 — Modal del enlace de voluntariado para copiar y enviar por WhatsApp

- **Qué cambia:** al reenviar el enlace de curso o compromiso por email, el modal sale siempre (aunque el email se envíe) con el mensaje listo para copiar y un botón «Enviar por WhatsApp». Si el email de la ficha es el de la asociación, el modal y el snackbar avisan de que el correo no llega a la persona y de que hay que mandarlo por WhatsApp. El botón «Copiar mensaje» confirma en el propio botón («Copiado ✓») durante unos segundos. El mismo modal mejorado se usa en la aprobación, validación de curso, pedir de nuevo, reabrir compromiso y copiar enlace.
- **Archivos:** `src/js/dashboard.js`, `src/css/styles.css`, `src/sw.js` y 9 tests de caché, `tests/voluntarios-frontend.test.js`, `memory.md`.
- **¿Necesita tests?:** Sí; se amplía `tests/voluntarios-frontend.test.js` con la detección del email de la asociación y la apertura del modal al reenviar.
- **Comprobado:** `npm run lint`, tests de voluntariado y de caché; revisión en navegador local en escritorio y móvil (modal al reenviar, «Copiar mensaje», enlace de WhatsApp y confirmación de datos sensibles).
- **Caché:** `CACHE_NAME` `gn-encuestas-v1047` → `gn-encuestas-v1048`.
