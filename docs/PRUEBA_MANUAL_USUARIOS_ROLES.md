# Prueba manual — Usuarios y roles (despliegue v361 → v369)

Prueba de la pantalla **Herramientas → Usuarios y roles** contra el despliegue
**v361** (prueba original) y, desde el 2026-12-21, contra el despliegue activo
**v369** (mismos endpoints; ver «Estado de esta ejecución» al final). Cubre: alta, cambio de rol, revocar
acceso y quitar cambio, con el resultado que se espera en cada paso.

La prueba se apoya en la **lista base de usuarios** definida en
`apps-script/Acceso.gs` (`ROLES_USUARIOS`). No se tocan las cuentas reales: las
modificaciones se hacen sobre las cuentas de prueba `gn.test.*@example.test` y
un email inventado `zz.test.rol@example.test`. Los cambios se guardan en la
propiedad de script `ROLES_USUARIOS_UI` del proyecto de Apps Script (no en
hojas). Al final se quitan todos los cambios.

## 0. Usuarios base (listado inicial esperado)

Origen: `ROLES_USUARIOS` en `apps-script/Acceso.gs`. Es lo que debe aparecer
al abrir la pantalla por primera vez, ordenado por email:

| Usuario | Nombre | Rol | Estado | Origen |
|---|---|---|---|---|
| Cuenta real de administración 1 (email no publicado) | — | Administración | Activo | Lista base (Acceso.gs) |
| gn.test.admin@example.test | Test Admin | Administración | Activo | Lista base (Acceso.gs) |
| gn.test.coordinador@example.test | Test Coordinador | Coordinación | Activo | Lista base (Acceso.gs) |
| gn.test.consulta@example.test | Test Consulta | Consulta | Activo | Lista base (Acceso.gs) |
| gn.test.revocado@example.test | Test Revocado (sin_acceso) | Consulta | **Revocado** | Lista base (Acceso.gs) |
| gn.test.tesoreria@example.test | Test Tesoreria | Tesorería | Activo | Lista base (Acceso.gs) |
| gn.test.voluntario@example.test | Test Voluntario | Voluntariado | Activo | Lista base (Acceso.gs) |
| Cuenta real de administración 2 (email no publicado) | — | Administración | Activo | Lista base (Acceso.gs) |
| Cuenta real de voluntariado (email no publicado) | — | Voluntariado | Activo | Lista base (Acceso.gs) |
| Cuenta real de administración 3 (email no publicado) | — | Administración | Activo | Lista base (Acceso.gs) |

- Total: **10 filas base** (3 admins activos reales, 1 voluntario real y 6
  cuentas de prueba `gn.test.*`, una de ellas revocada).
- Ninguna fila base lleva botón **Quitar cambio**.
- `CONFIG.ADMIN_EMAILS` (dos cuentas reales de administración y
  `gn.test.admin@example.test`) ya está dentro de la lista base, así que no
  añade filas. Si en algún momento incluye un email que no esté en la base,
  aparecerá con origen «Configuración (Config.gs)».
- Usuarios de prueba (documento `apps-script/roles-test-users.json`): los cinco
  `gn.test.*` activos más `gn.test.revocado@example.test` (revocado a propósito).

## 1. Antes de empezar

- **Backend:** v369 (2026-12-21; v368 en la prueba del 2026-12-20). Comprobado: `GET ?endpoint=health` → `200`
  `{"status":"success","ok":true,"service":"gn-encuestas"}`.
- **Frontend:** el front apunta al despliegue activo (`API_URL` en `.env` y
  `apiUrl` en `src/js/config.js`). Arranca con `npm run dev` y abre
  `http://localhost:8080` (usa el backend de producción v369 sin publicar nada).
- **Panel publicado (actualizado 2026-12-21):** `https://gn-admin.github.io/admin-dashboard/`
  sirve el frontend actual (`CACHE_NAME` `gn-encuestas-v1037`) y su `apiUrl`
  apunta al despliegue activo, que está en **v369** (canal de publicaciones
  en v373). Se puede probar contra el panel publicado.
- **Sesión admin real:** una cuenta con rol `admin` (p. ej.
  `gn.test.admin@example.test`). Hoy no hay credenciales en `.env`
  (`GN_TUT_EMAIL_ADMIN` / `GN_TUT_PASS` no están definidas), así que esta
  prueba no se ha podido ejecutar con sesión real.
- **No hacer en producción:** dejar el sistema sin ningún admin activo (revocar
  o cambiar de rol a los 3 admins) ni modificar las cuentas reales del equipo.

## 1 bis. Roles configurables (backend v368 → v369)

1. Abrir **Usuarios y roles**: debajo de la lista de usuarios debe aparecer la
   tabla **Roles y permisos** con los 5 roles base. Administración aparece como
   **Protegido** (sin Editar ni Eliminar) y el resto como **Por defecto**.
2. Pulsar **Editar** en Consulta, marcar solo Inicio y Animales (Ver) y guardar:
   el rol pasa a **Personalizado** y un usuario con rol Consulta solo ve esas
   pantallas al recargar.
3. Pulsar **Nuevo rol**, escribir un nombre (p. ej. «Educador»), elegir rol base
   Consulta y marcar Animales (Ver, Crear, Editar). Guardar: el rol aparece en
   la tabla y en el selector de rol de los usuarios.
4. Asignar el rol nuevo a un usuario de prueba y entrar con él: solo ve las
   pantallas marcadas y no ve botones de borrar. Intentar abrir una pantalla no
   marcada (por hash) debe mostrar el aviso de sin permiso.
5. Intentar **Eliminar** un rol asignado a un usuario: debe rechazarse con el
   aviso de que está en uso. Quitarlo del usuario y eliminarlo: desaparece.
6. Volver a editar un rol base modificado y dejarlo como estaba (o eliminar el
   rol de prueba). Los cambios se guardan en `ROLES_PERMISOS_UI` de
   ScriptProperties, no en hojas.

## 2. Prueba por interfaz (pasos y resultado esperado)

Entra con el admin y abre **Herramientas → Usuarios y roles** (también vale
`#usuarios` en la URL).

### A1. Carga del listado inicial

1. Abre la pantalla.

**Esperado:**
- Cabecera «Herramientas / Usuarios y roles» y botones **Nuevo usuario** y
  **Recargar**.
- Tabla con columnas **Usuario**, **Rol**, **Estado**, **Acciones**.
- Las **10 filas base** de la tabla del punto 0, ordenadas por email, cada una
  con email, nombre, «· Lista base (Acceso.gs)», rol con etiqueta (Administración,
  Coordinación, Voluntariado, Tesorería, Consulta) y badge verde **Activo**.
- `gn.test.revocado@example.test` sale con badge rojo **Revocado**.
- Todas las filas tienen **Editar** y ninguna tiene **Quitar cambio**.

### A2. Alta de un usuario nuevo (solo en el panel)

1. Pulsa **Nuevo usuario**.
2. Email: `zz.test.rol@example.test`.
3. Nombre: `Prueba roles`.
4. Rol: **Consulta** (valor por defecto).
5. Deja marcada «Acceso activo».
6. Pulsa **Guardar**.

**Esperado:**
- Se cierra el formulario y sale snackbar verde «Usuario guardado».
- Aparece la fila 11 (al final, orden alfabético): `zz.test.rol@example.test`
  · `Prueba roles` · **· Guardado en el panel** · rol **Consulta** · **Activo**.
- La fila nueva tiene botón **Quitar cambio** además de **Editar**.

### A3. Alta con email no válido (validación del formulario)

1. Pulsa **Nuevo usuario**.
2. Email: `no-es-email`.
3. Pulsa **Guardar**.

**Esperado:**
- Snackbar de aviso «Escribe un email válido».
- El formulario sigue abierto y no se llama al servidor.
- Pulsa **Cancelar** para cerrar.

### A4. Cambio de rol de un usuario base de prueba

1. En la fila de `gn.test.voluntario@example.test` (base: Voluntariado) pulsa
   **Editar**.
2. Comprueba que el email sale bloqueado (solo lectura).
3. Cambia el rol a **Consulta**.
4. Pulsa **Guardar**.

**Esperado:**
- Snackbar «Usuario guardado».
- La fila pasa a rol **Consulta**, origen **Guardado en el panel**, y aparece el
  botón **Quitar cambio**.
- No se duplica la fila (el usuario ya estaba en la lista base).
- Tras recargar la página (F5) el cambio sigue ahí (se guarda en el servidor).

### A5. Revocar el acceso

1. En `gn.test.consulta@example.test` (base: Consulta, activo) pulsa **Editar**.
2. Desmarca la casilla **Acceso activo**.
3. Pulsa **Guardar**.

**Esperado:**
- Snackbar «Usuario guardado».
- La fila muestra badge rojo **Revocado**, mantiene el rol **Consulta** y pasa a
  origen **Guardado en el panel** con botón **Quitar cambio**.

Efecto real (opcional, si tienes la contraseña de esa cuenta de prueba):
- Entra con `gn.test.consulta@example.test`: la sesión siguiente recibe
  `sin_acceso`; al recargar sale la pantalla «Sin acceso autorizado». El rol se
  resuelve en cada petición, no hace falta redesplegar.

### A6. Reactivar una cuenta que estaba revocada en la base

1. En `gn.test.revocado@example.test` (base: Consulta, **Revocado**) pulsa
   **Editar**.
2. Marca **Acceso activo** y deja el rol en **Consulta**.
3. Pulsa **Guardar**.

**Esperado:**
- La fila pasa a badge verde **Activo**, rol **Consulta**, origen **Guardado en
  el panel** y aparece **Quitar cambio**.

### A7. Quitar cambio de un usuario base con cambios

1. En `gn.test.voluntario@example.test` pulsa **Quitar cambio**.
2. En el diálogo «Quitar cambio de usuario» debe leerse:
   «¿Quitar los cambios guardados de «gn.test.voluntario@example.test»? Volverá
   a su rol base: Voluntariado.»
3. Pulsa **Quitar**.

**Esperado:**
- Snackbar «Cambios del usuario quitados».
- La fila vuelve a **Voluntariado**, origen **Lista base (Acceso.gs)**, badge
  **Activo**, y desaparece el botón **Quitar cambio**.

### A8. Quitar cambio de la cuenta que estaba revocada en la base

1. En `gn.test.revocado@example.test` pulsa **Quitar cambio**.
2. El diálogo dice: «… Volverá a su rol base: Consulta (revocado).»
3. Pulsa **Quitar**.

**Esperado:**
- La fila vuelve a rol **Consulta**, badge rojo **Revocado**, origen **Lista base
  (Acceso.gs)**, sin botón **Quitar cambio**.

### A9. Quitar cambio de un usuario creado solo en el panel

1. En `zz.test.rol@example.test` pulsa **Quitar cambio**.
2. En el diálogo debe leerse: «¿Quitar los cambios guardados de
   «zz.test.rol@example.test»? Volverá a aplicarse la lista base de Acceso.gs.»
3. Pulsa **Quitar**.

**Esperado:**
- Snackbar «Cambios del usuario quitados».
- La fila desaparece de la lista (ese email no está en la lista base).

### A10. Cancelar «Quitar cambio»

1. En cualquier fila con origen **Guardado en el panel**, pulsa **Quitar cambio**.
2. Pulsa **Cancelar** en el diálogo.

**Esperado:**
- No cambia nada y no se hace ninguna petición al servidor.

### A11. Quitar el cambio de la revocación de A5

1. En `gn.test.consulta@example.test` pulsa **Quitar cambio** y confirma.
   El diálogo dice: «… Volverá a su rol base: Consulta.»
2. Pulsa **Quitar**.

**Esperado:**
- La fila vuelve a **Consulta**, **Activo**, origen **Lista base (Acceso.gs)**,
  sin botón **Quitar cambio**.

### A12. Recargar y estado limpio

1. Pulsa **Recargar**.
2. Revisa que no quede ninguna fila con origen **Guardado en el panel** ni
   ningún botón **Quitar cambio**.

**Esperado:** la lista queda exactamente con las **10 filas base** del punto 0
(`gn.test.revocado@example.test` otra vez **Revocado**). El estado de producción
queda restaurado.

### A13. Acceso sin ser admin (comprobación con las cuentas de prueba)

1. Entra con `gn.test.coordinador@example.test` (o `gn.test.consulta@example.test`).
2. Intenta abrir `#usuarios`.

**Esperado:**
- No aparece «Usuarios y roles» en el menú.
- Al abrir `#usuarios` te redirige a la primera página permitida de tu rol.
- Si se fuerza la llamada, el backend responde `403`
  «No autorizado para consultar este recurso».

### A14. Errores del servidor (si el front apunta a un despliegue sin los endpoints)

- Si `GET usuarios-roles` devuelve 404 «Endpoint no encontrado» (backend
  antiguo, p. ej. v357), la pantalla muestra «No se pudieron cargar los
  usuarios» con el detalle y el botón **Reintentar**.
- Si al guardar falla (p. ej. «Rol no válido…» o «No se puede guardar: el
  sistema quedaría sin ningún administrador activo»), sale snackbar rojo con el
  mensaje del servidor y el formulario sigue abierto.

## 3. Comprobación por API (opcional, contra v361 → v369)

Con un token real de admin (no pegar el token en logs compartidos):

```bash
BASE="https://script.google.com/macros/s/AKfycbyew_…/exec"  # URL del despliegue nuevo (no publicar la URL completa)

# 1) Listado (solo admin). Esperado: {status:"success", data:{usuarios:[...], roles:[...]}}
#    con las 10 cuentas base del punto 0.
curl -s "$BASE?endpoint=usuarios-roles&token=$TOKEN"

# 2) Alta / cambio / revocación sobre una cuenta de prueba. Esperado:
#    {status:"success", data:{...}} con la lista nueva.
curl -s -X POST "$BASE?endpoint=usuario-rol-guardar&token=$TOKEN" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"email":"gn.test.voluntario@example.test","nombre":"Test Voluntario","rol":"consulta","activo":true}'

# 3) Quitar cambio. Esperado: {status:"success", data:{...}} con la cuenta como base.
curl -s -X POST "$BASE?endpoint=usuario-rol-eliminar&token=$TOKEN" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"email":"gn.test.voluntario@example.test"}'
```

Resultados esperados de error:
- Sin token: `401` `{"error":"Token no proporcionado"}`.
- Token falso: `401` `{"error":"Token invalido", ...}`.
- Email inválido: `{status:"error", error:"El email no es válido"}`.
- Rol no admitido: `{status:"error", error:"Rol no válido. Valores admitidos: admin, coordinador, voluntario, tesoreria, consulta"}`.
- Quitar un usuario sin cambios guardados: `{status:"error", error:"Ese usuario no tiene cambios guardados desde la interfaz"}`.
- Quitar el último admin activo: `{status:"error", error:"No se puede quitar el cambio: el sistema quedaría sin ningún administrador activo"}`.

## 4. Si algo sale mal: volver atrás

- Lo normal es usar **Quitar cambio** en cada fila con origen «Guardado en el
  panel» (los cambios de la UI no se guardan en hojas).
- Si no se puede entrar a la pantalla, borra la propiedad de script
  `ROLES_USUARIOS_UI` en **Apps Script → Configuración del proyecto →
  Propiedades de la secuencia de comandos**. Eso borra **todos** los cambios
  hechos desde el panel y deja la lista base de `Acceso.gs`. No lo hagas si hay
  cambios reales que quieras conservar.

## 5. Estado de esta ejecución (actualizado 2026-12-21)

- **Actualización 2026-12-21:** backend activo **v369** (13 módulos) y panel publicado con `CACHE_NAME` **gn-encuestas-v1037**; `health` OK. La prueba manual con sesión admin real sigue **pendiente** (faltan `GN_TUT_EMAIL_ADMIN` y `GN_TUT_PASS` en `.env`). El resto de esta sección es la ejecución del 2026-12-20.
- Backend v368 activo y nuevo: `health` OK. Con rol `tesoreria` de prueba,
  `usuarios-roles` y `auditoria` responden 403; `backup-probar-restauracion`
  está desactivado (404, comentado el 2026-12-20) y responde
  «No autorizado para consultar este recurso» y los POST de roles «No autorizado
  para esta acción»; sin token o con token falso responden `401`.
- Frontend publicado: **publicado** el 2026-12-20 (commit `f4e0782`,
  `CACHE_NAME` `gn-encuestas-v1007`). Comprobado en el panel publicado: login
  con cuenta de prueba `tesoreria`, menú admin oculto, servicios nuevos servidos,
  KPIs de Apadrinamientos clicables y caché `gn-encuestas-v1007`.
- Prueba manual con sesión admin real: **pendiente**; hacen falta
  `GN_TUT_EMAIL_ADMIN` y `GN_TUT_PASS` en `.env` (cuenta admin de prueba, p. ej.
  `gn.test.admin@example.test`). Las credenciales de prueba se guardan fuera del
  repositorio. Añádelas y se puede repetir esta guía de punta a punta.
