# 2026-12-28 — Enviar contrato para firma online: guardado comprobado y pendiente local

- **Qué cambia:** «Enviar para firma online» guarda el contrato sin capturar el error, comprueba en el servidor que la fila existe antes de llamar a `contrato-firma-iniciar` y, si ya había un pendiente local, lo vuelve a guardar con `createContrato` (upsert por id). Si el guardado falla o la fila no aparece, muestra el motivo real. También corrige que el pendiente local se reutilizaba con `id: 'preview'`, lo que provocaba «Contrato no encontrado».
- **Reintentos con datos viejos:** si el navegador guardó el pendiente con `id: 'preview'` o con una `version` antigua, recupera el id y la versión reales de la hoja, no envía `version` en el upsert (el backend rechazaba el guardado por conflicto) y guarda la versión que devuelve el servidor. Además limpia de `gn_pending_ops` y `gn_pending_failed` las operaciones viejas de contrato con id `'preview'` (las que dejaban el aviso «4 pendientes»).
- **Causa raíz observada en producción:** el pendiente de la adopción de Beltza/lander88artola quedó en la hoja con `ctr_my5pkz5mem5` (versión 8), pero el reintento viejo lo pisó con `preview` y encoló `updateContrato('preview')`. Al recuperar la fila real y guardar sin versión vieja, el flujo completa.
- **PDF firmado:** «Subir PDF ya firmado» (`guardarContratoPdf`) y «Adjuntar PDF firmado» (`subirPdfFirmado`) ya no usan `_apiCreateRow`/`_updateLocalYApi` (que ocultaban el error y encolaban). Guardan directo, muestran el motivo real si falla, quitan o restauran el cambio local y comprueban en la hoja que la fila tiene el `pdf_file_id` antes de dar éxito. «Adjuntar» envía la actualización sin `version` para no fallar por una copia vieja del navegador.
- **Archivos:** `src/js/dashboard.js`, `src/sw.js`, `tests/contrato-online-tutor.test.js`, 10 tests de versión de caché.
- **¿Necesita tests?:** Sí.
- **Tests preparados:** `tests/contrato-online-tutor.test.js`: guardado fallido con motivo real y sin llamar a la firma, contrato ausente en el servidor, pendiente local reenviado con su id real. Tests de caché actualizados a `v1102`.
- **Comprobado:** `node --check`, `tests/contrato-online-tutor.test.js`, `tests/contrato-opciones-ui.test.js`, `tests/sw-cache-bump.test.js` y tests de versión de caché.
- **No comprobado:** envío real de correo contra producción.
- **Caché:** `gn-encuestas-v1099` → `gn-encuestas-v1104`.

## Sin contratos duplicados por adopción y E2E seguro

- **Backend local (`apps-script/Code.gs`, desplegar a mano en Apps Script):**
  - POST `contratos` de adopción bloquea el alta si esa adopción ya tiene un contrato firmado (`409`, `code: contrato_firmado`) y, si hay un contrato pendiente, reutiliza su fila e id en vez de crear otra.
  - Con PDF/estado firmado fuerza `estado: firmado` y `firma_estado: firmado` y limpia `firma_token`, `firma_expira` y `firma_otp_hash`; se aplica también en `update-contrato` al subir/adjuntar el PDF.
  - `contrato-firma-iniciar` es idempotente por adopción: si el contrato ya tiene un enlace vigente, devuelve y reutiliza el mismo token/enlace; rechaza contratos ya firmados y reutiliza el pendiente de la adopción si existe.
  - `contrato-firma-guardar` rechaza un segundo intento sobre un contrato ya firmado y limpia el token/OTP al guardar.
  - Los contratos de acogida se ignoran en esta protección.
- **Frontend (`src/js/dashboard.js`):**
  - «Enviar para firma online» bloquea doble clic con `_busyStart` y, si el servidor devuelve el id de un pendiente existente, elimina duplicados locales de esa adopción.
  - «Subir PDF ya firmado» reutiliza el contrato pendiente local (mismo id), adopta el id que devuelva el servidor y quita de local cualquier pendiente/duplicado de la adopción.
  - «Adjuntar PDF firmado» envía `estado: firmado`, `firma_estado: firmado` y sin token/OTP si el contrato estaba pendiente; en local también limpia esos campos.
- **Tests:** nuevos casos en `tests/contrato-pdf-subido.test.js` (reutilizar pendiente, id devuelto por el servidor, pasar pendiente a firmado al adjuntar PDF) y en `tests/contrato-firma-online-backend.test.js` (local, no versionado: duplicado pendiente, rechazo con firmado, idempotencia de iniciar y limpieza de token al firmar). Tests de caché actualizados a `v1104`.
- **E2E seguro:** `scripts/e2e-contrato-produccion.mjs` (`npm run test:e2e:contrato`). Exige `GN_E2E_PRODUCCION=1`, cuenta admin `@example.test`, `email-status` con `modo_pruebas=true` y datos `ZZ TEST`/`ctr_zz_e2e_…`/`adp_zz_e2e_…`; comprueba duplicados pendiente y firmado, idempotencia de `iniciar`, firma real en la web pública (DNI + OTP de prueba fijado por `update-contrato`, interceptando solo el envío de OTP para no depender del buzón) y limpieza total con `delete-contrato`.
- **Requisito antes de ejecutar el E2E:** desplegar `apps-script/Code.gs` en Apps Script y activar `EMAIL_MODO_PRUEBAS=1` + `EMAIL_PRUEBAS_TO` en las propiedades del script. Sin eso el script aborta antes de escribir.
- **Ejecución en producción (2026-12-28):** backend desplegado en Apps Script (versión final 408, misma lógica de contrato que la versión 407 usada en la prueba); modo pruebas de correo activado, E2E con Chromium visible y reCAPTCHA real en verde (25 comprobaciones), limpieza confirmada y modo pruebas desactivado después. El E2E usa navegador visible por defecto (`GN_E2E_HEADLESS=1` para forzar headless, que falla en reCAPTCHA).
