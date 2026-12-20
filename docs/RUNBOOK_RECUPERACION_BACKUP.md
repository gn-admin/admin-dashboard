# Runbook: recuperación desde backup

> **Nota (2026-12-20):** la función automática de prueba/restauración de backup está desactivada y comentada (botón, endpoint `backup-probar-restauracion` y lógica en `Mantenimiento.gs`). Motivo: al restaurar desde Drive se crean archivos/hojas con **IDs nuevos**, y `Config.gs` y las filas de las hojas guardan IDs fijos de hojas y archivos; sin un remapeo de IDs se pierden las referencias. La recuperación actual es manual, siguiendo este runbook.

Procedimiento para restaurar los datos del panel desde una copia de seguridad. La copia vive en la carpeta de Drive configurada en `BACKUP_DRIVE_FOLDER_ID` (no se versiona su ID). El panel la lista y descarga en **Herramientas → Copias de seguridad** (solo administración).

## 1. Antes de tocar nada

1. Entra con una cuenta **admin** y abre **Copias de seguridad**.
2. Comprueba la fecha de la última copia y que el manifiesto figure como **completo**.
3. Verifica a mano las partes de la copia: que existan en Drive, que su tamaño coincida con el manifiesto y, en copias con `sha256`, que el hash coincida. La antigua prueba automática de restauración (`backup-probar-restauracion` y su botón) está **desactivada y comentada** (ver nota arriba).
4. Descarga la copia y el `propiedades.json` del manifiesto (ZIP por partes si es grande) o descárgala directamente desde la carpeta de Drive. No hace falta abrir el panel para descargar: la carpeta guarda un ZIP por copia.
5. Si el problema es un borrado reciente, revisa primero la **papelera de Drive** y la **papelera de la hoja** (Archivo → Historial de versiones en Google Sheets): puede ser más rápido y más fino que restaurar todo.

## 2. Restaurar hojas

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

## 3. Restaurar propiedades (C06)

El manifiesto incluye `propiedades.json` con las propiedades del proyecto de Apps Script que no son secretas (se excluyen claves con `token`, `secret`, `pass`, `key`, `api`…). Puede contener `ROLES_USUARIOS_UI` (mapa de roles), `animales_version`, versiones `dv_*` y estado de jobs/triggers.

1. Abre el proyecto en el editor de Apps Script: **Configuración del proyecto → Propiedades de la secuencia de comandos**.
2. Copia cada clave y valor de `propiedades.json` que falte o esté dañado (sobre todo `ROLES_USUARIOS_UI`).
3. No pegues secretos desde el JSON: no están. Las claves secretas (`*_TOKEN`, `*_KEY`, etc.) se configuran aparte en el entorno de despliegue.
4. Si se restauran triggers, reinstálalos con las funciones del proyecto: `instalarTriggersSalud()`, `instalarTriggerBackupNocturno()`, `instalarTriggerRetencionAuditoria()` (opcional) y los de `Push.gs`/`Irun.gs` que correspondan.

## 4. Restaurar código y configuración

El backup no guarda el código de Apps Script ni `Config.gs` (tiene secretos). Si se perdió o dañó el proyecto:

1. Recupera el backend del repositorio local en `apps-script/` (los módulos sin secretos están versionados; `Config.gs` se genera desde `.env`).
2. Sube todos los `*.gs` y `appsscript.json` al proyecto (`PUT /v1/projects/{scriptId}/content`).
3. Crea una versión nueva (`POST /versions`) y actualiza el despliegue activo.
4. Comprueba con `health`, `GET ?endpoint=inicio` con la cuenta admin de prueba y una escritura `ZZ TEST` que luego se limpia.

## 5. Después de restaurar

1. Recarga el panel y revisa **Actividad** para confirmar que los datos aparecen.
2. Revisa las hojas relacionadas que no estaban en el backup: estados, notas, suscripciones push y auditoría.
3. Comprueba que las escrituras funcionan (crea y borra un registro de prueba marcado como `ZZ TEST`).
4. Si se restauró una hoja que tenía columna `version`, el backend sigue aceptando filas sin esa columna: la añade en el siguiente guardado.

## 6. Si se pierde un archivo de Drive (fotos, documentos)

La papelera de Drive se conserva 30 días. Si ya no está, las copias de seguridad cubren las hojas, no los binarios de Drive: restaura el enlace de la ficha o vuelve a subir el archivo.

## 7. Prueba real de restauración en sandbox (C06)

Objetivo: demostrar que una copia sirve para reconstruir hojas, propiedades y roles sin tocar producción.

- **Periodicidad:** cada 6 meses y después de cambios de esquema o del formato de backup. Primera prueba pendiente de ejecutar.
- **Entorno:** una hoja de cálculo de prueba (copia creada con «Hacer una copia» en Drive, nunca el libro real) y un despliegue de Apps Script de pruebas o el editor con `CONFIG` apuntando a los IDs de la copia.
- **Pasos:**
  1. Elige una copia con manifiesto completo y partes con `sha256`.
  2. Cuando se reactive la prueba automática, ejecútala sobre esa copia y guarda el resultado. Hoy la comprobación es manual (ver paso 3 de la sección 1).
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
