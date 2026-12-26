# Runbook: recuperación desde backup

> **Nota (2026-12-26, v1084):** la restauración automática vuelve a estar disponible en **Herramientas → Copias de seguridad**, ahora **en sitio**: reemplaza los valores y fórmulas de las pestañas configuradas dentro de los libros actuales, conservando sus IDs (no rompe `Config.gs` ni las referencias de las filas). No restaura archivos binarios de Drive ni propiedades del proyecto. Las copias ZIP antiguas sin manifiesto siguen siendo de restauración manual. Estado: desarrollada en local, pendiente de desplegar y probar antes de usarla en producción.

Procedimiento para restaurar los datos del panel desde una copia de seguridad. La copia vive en la carpeta de Drive configurada en `BACKUP_DRIVE_FOLDER_ID` (no se versiona su ID). El panel la lista y descarga en **Herramientas → Copias de seguridad** (solo administración).

## 1. Antes de tocar nada

1. Entra con una cuenta **admin** y abre **Copias de seguridad**.
2. Comprueba la fecha de la última copia y que el manifiesto figure como **completo**.
3. Pulsa **Restaurar** en la copia: el preflight automático (`backup-probar-restauracion`) valida el manifiesto, las partes en Drive, su tamaño, el `sha256` por metadatos si Drive lo da y la cobertura de entradas, y muestra el plan de hojas antes de escribir nada. Si prefieres revisar a mano, comprueba que las partes existan en Drive, que su tamaño coincida con el manifiesto y, en copias con `sha256`, que el hash coincida.
4. Descarga la copia y el `propiedades.json` del manifiesto (ZIP por partes si es grande) o descárgala directamente desde la carpeta de Drive. No hace falta abrir el panel para descargar: la carpeta guarda un ZIP por copia.
5. Si el problema es un borrado reciente, revisa primero la **papelera de Drive** y la **papelera de la hoja** (Archivo → Historial de versiones en Google Sheets): puede ser más rápido y más fino que restaurar todo.

## 2. Restauración automática desde el panel (v1084)

Solo para copias con manifiesto completo (`estado: 'completo'`, `version: 1`). Requiere desplegar el backend nuevo.

1. Entra como **admin** y abre **Copias de seguridad**.
2. Pulsa **Restaurar** en la copia elegida. El preflight no escribe nada: muestra la copia, las hojas que se restaurarán, las que se conservarán sin cambios, avisos/errores y comprobaciones plegables.
3. Revisa el aviso: **se reemplazan los datos actuales** de esas pestañas y se pierden los cambios posteriores a la copia en ellas. Marca la casilla de confirmación y pulsa **Restaurar datos**.
4. La restauración avanza por pasos (presupuesto de 3 min por paso), guardando el avance por libro y por pestaña. Se puede interrumpir por corte de red o recarga: al volver a Copias de seguridad se reanuda automáticamente. Un reintento del último paso devuelve el mismo resultado. Mientras dura, no se pueden lanzar otras acciones de backups.
5. Al terminar se muestra el resultado: hojas restauradas (con filas), omitidas, incidencias, avisos y copias previas. Pulsa **Recargar panel**.

Qué hace exactamente:

- **En sitio:** agrupa las claves de `CONFIG.sheets`/`CONFIG.surveys` por libro y reemplaza valores y fórmulas de cada pestaña configurada (`sheetName`) con la pestaña equivalente de la copia. Conserva IDs de libros y pestañas, formatos, validaciones, comentarios y columnas extra de la hoja de destino; no copia formatos ni validaciones de la copia. Si la pestaña no existe en el destino, la crea con el nombre configurado.
- **Solo lo configurado:** las pestañas no configuradas de esos libros no se tocan. Las claves ausentes de la copia o guardadas como `.pdf`/`.txt` se omiten y se informan.
- **Copias previas:** antes de modificar cada libro guarda una copia completa en la carpeta de copias, subcarpeta `antes-de-restaurar`. Restaurar una copia previa se hace a mano (descargar/importar) o borrando antes las pestañas no deseadas.
- **Verificación:** cada parte se descarga y se comprueba su tamaño y su SHA-256 completo antes de usarla. Un hash incorrecto detiene la restauración con error.
- **Al finalizar:** incrementa todas las versiones de sync y la de animales, invalida la caché pública web si existe, publica el aviso de tiempo real si está configurado, registra auditoría `backup_restaurar` y borra la carpeta temporal `_restauracion_temporal`.
- **Auditoría:** si la hoja de auditoría está configurada, también se restaura y se pierden las entradas posteriores a la copia; a continuación se registra la entrada `backup_restaurar` de esta restauración.
- **No restaura:** archivos binarios de Drive (fotos, documentos, etc.; cambiarían de ID), propiedades del proyecto (roles, versiones, triggers), código de Apps Script, `Config.gs` ni claves secretas. Las copias previas no se borran solas.
- **Copias antiguas:** los ZIP sin manifiesto no se pueden restaurar desde el panel; se descargan y se restauran a mano (siguiente sección).

## 3. Restaurar hojas manualmente

El backup contiene un ZIP con las hojas exportadas (una por pestaña/lista). Para cada hoja dañada:

1. Abre el libro de la hoja (ID en `apps-script/Config.gs`, generado desde `.env`).
2. Crea una pestaña temporal, por ejemplo `Restauracion_<fecha>`.
3. Importa el archivo de la hoja desde el ZIP:
   - **Archivo → Importar → Subir**, elige el archivo.
   - «Insertar nueva hoja» o «Reemplazar la hoja actual» según prefieras.
4. Compara cabeceras con la pestaña original. **No renombres ni reordenes columnas**: el backend lee por nombre de cabecera.
5. Si reemplazas la pestaña, conserva el nombre original (`Animales`, `Adopciones`, etc.). Si creas una nueva, renómbrala al nombre que espera `Config.gs`.

### Formato actual con manifiesto y hashes

Si la copia es un backup completo (carpeta con manifiesto y partes), el manifiesto describe las partes, el tamaño y el `sha256` de cada parte. Descarga todas las partes de la misma copia y únelas antes de extraer. No mezcles partes de copias distintas. Verifica el `sha256` con cualquier herramienta local (por ejemplo `sha256sum archivo`) antes de importar.

## 4. Restaurar propiedades (C06)

El manifiesto incluye `propiedades.json` con las propiedades del proyecto de Apps Script que no son secretas (se excluyen claves con `token`, `secret`, `pass`, `key`, `api`…). Puede contener `ROLES_USUARIOS_UI` (mapa de roles), `animales_version`, versiones `dv_*` y estado de jobs/triggers.

1. Abre el proyecto en el editor de Apps Script: **Configuración del proyecto → Propiedades de la secuencia de comandos**.
2. Copia cada clave y valor de `propiedades.json` que falte o esté dañado (sobre todo `ROLES_USUARIOS_UI`).
3. No pegues secretos desde el JSON: no están. Las claves secretas (`*_TOKEN`, `*_KEY`, etc.) se configuran aparte en el entorno de despliegue.
4. Si se restauran triggers, reinstálalos con las funciones del proyecto: `instalarTriggersSalud()`, `instalarTriggerBackupNocturno()`, `instalarTriggerRetencionAuditoria()` (opcional) y los de `Push.gs`/`Irun.gs` que correspondan.

## 5. Restaurar código y configuración

El backup no guarda el código de Apps Script ni `Config.gs` (tiene secretos). Si se perdió o dañó el proyecto:

1. Recupera el backend del repositorio local en `apps-script/` (los módulos sin secretos están versionados; `Config.gs` se genera desde `.env`).
2. Sube todos los `*.gs` y `appsscript.json` al proyecto (`PUT /v1/projects/{scriptId}/content`).
3. Crea una versión nueva (`POST /versions`) y actualiza el despliegue activo.
4. Comprueba con `health`, `GET ?endpoint=inicio` con la cuenta admin de prueba y una escritura `ZZ TEST` que luego se limpia.

## 6. Después de restaurar

1. Recarga el panel y revisa **Actividad** para confirmar que los datos aparecen.
2. Revisa las hojas relacionadas que no estaban en el backup: estados, notas, suscripciones push y auditoría.
3. Comprueba que las escrituras funcionan (crea y borra un registro de prueba marcado como `ZZ TEST`).
4. Si se restauró una hoja que tenía columna `version`, el backend sigue aceptando filas sin esa columna: la añade en el siguiente guardado.

## 7. Si se pierde un archivo de Drive (fotos, documentos)

La papelera de Drive se conserva 30 días. Si ya no está, las copias de seguridad cubren las hojas, no los binarios de Drive: restaura el enlace de la ficha o vuelve a subir el archivo.

## 8. Prueba real de restauración en sandbox (C06)

Objetivo: demostrar que una copia sirve para reconstruir hojas, propiedades y roles sin tocar producción.

- **Periodicidad:** cada 6 meses y después de cambios de esquema o del formato de backup. Primera prueba pendiente de ejecutar.
- **Entorno:** una hoja de cálculo de prueba (copia creada con «Hacer una copia» en Drive, nunca el libro real) y un despliegue de Apps Script de pruebas o el editor con `CONFIG` apuntando a los IDs de la copia.
- **Pasos:**
  1. Elige una copia con manifiesto completo y partes con `sha256`.
  2. Con el backend v1084 desplegado en el entorno de pruebas, pulsa Restaurar sobre esa copia y guarda el resultado. Si no, haz la comprobación manual del paso 3 de la sección 1.
  3. Descarga las partes, únelas, verifica los hashes y extrae.
  4. Importa 2-3 hojas representativas en la hoja de prueba y compara número de filas y cabeceras con el manifiesto.
  5. Restaura `ROLES_USUARIOS_UI` desde `propiedades.json` en el entorno de pruebas y comprueba con un usuario de prueba que mantiene su rol.
  6. Anota fecha, copia usada, resultado y incidencias en `docs/ESTADO_GENERAL.md` o en la nota de cambio.
- **Estado:** prueba real en sandbox pospuesta. La prueba automática y el botón están comentados hasta definir el remapeo de IDs de Drive/hojas.
- **Registro 2026-12-20 (producción, solo lectura, antes de desactivarla):** copia `backup-bbdd-2026-12-19_16-43-55.zip`, `ok: true`, 4 partes, 389 entradas, cobertura OK. Aviso informativo: la copia se generó con 2 avisos y declara 3 de 23 hojas. No se comprobaron hashes porque esa copia es anterior a C06. La prueba de restauración real en sandbox queda pendiente.

## 8. Prevención

- El backup nocturno se instala con `instalarTriggerBackupNocturno()` en el editor de Apps Script.
- La auditoría de integridad semanal se instala con `instalarTriggersSalud()` (módulo `Salud.gs`) y avisa a administración de registros huérfanos.
- La alerta de cuota de correo también la instala `instalarTriggersSalud()`.
- La retención de `Auditoria` (mueve filas de más de 365 días a `Auditoria_Historico`) tiene el trigger semanal instalado (lunes 03:00, función `auditoriaAplicarRetencion`; instalado el 2026-12-20). Se reinstala con `instalarTriggerRetencionAuditoria()` o se lanza a mano con `auditoriaAplicarRetencion()`. Los filtros por acción, fecha y texto están disponibles en el endpoint `auditoria`.
