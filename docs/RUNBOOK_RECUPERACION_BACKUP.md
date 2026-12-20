# Runbook: recuperación desde backup

Procedimiento para restaurar los datos del panel desde una copia de seguridad. La copia vive en la carpeta de Drive configurada en `BACKUP_DRIVE_FOLDER_ID` (no se versiona su ID). El panel la lista y descarga en **Herramientas → Copias de seguridad** (solo administración).

## 1. Antes de tocar nada

1. Entra con una cuenta **admin** y abre **Copias de seguridad**.
2. Comprueba la fecha de la última copia y que el manifiesto figure como **completo**.
3. Descarga la copia (ZIP por partes si es grande) o descárgala directamente desde la carpeta de Drive. No hace falta abrir el panel para descargar: la carpeta guarda un ZIP por copia.
4. Si el problema es un borrado reciente, revisa primero la **papelera de Drive** y la **papelera de la hoja** (Archivo → Historial de versiones en Google Sheets): puede ser más rápido y más fino que restaurar todo.

## 2. Restaurar

El backup contiene un ZIP con las hojas exportadas (una por pestaña/lista). Para cada hoja dañada:

1. Abre el libro de la hoja (ID en `apps-script/Config.gs`, generado desde `.env`).
2. Crea una pestaña temporal, por ejemplo `Restauracion_<fecha>`.
3. Importa el archivo de la hoja desde el ZIP:
   - **Archivo → Importar → Subir**, elige el archivo.
   - «Insertar nueva hoja» o «Reemplazar la hoja actual» según prefieras.
4. Compara cabeceras con la pestaña original. **No renombres ni reordenes columnas**: el backend lee por nombre de cabecera.
5. Si reemplazas la pestaña, conserva el nombre original (`Animales`, `Adopciones`, etc.). Si creas una nueva, renómbrala al nombre que espera `Config.gs`.

### Formato actual con manifiesto

Si la copia es un backup completo (carpeta con manifiesto y partes), el manifiesto describe las partes. Descarga todas las partes de la misma copia y únelas antes de extraer. No mezcles partes de copias distintas.

## 3. Después de restaurar

1. Recarga el panel y revisa **Actividad** para confirmar que los datos aparecen.
2. Revisa las hojas relacionadas que no estaban en el backup: estados, notas, suscripciones push y auditoría.
3. Comprueba que las escrituras funcionan (crea y borra un registro de prueba marcado como `ZZ TEST`).
4. Si se restauró una hoja que tenía columna `version`, el backend sigue aceptando filas sin esa columna: la añade en el siguiente guardado.

## 4. Si se pierde un archivo de Drive (fotos, documentos)

La papelera de Drive se conserva 30 días. Si ya no está, las copias de seguridad cubren las hojas, no los binarios de Drive: restaura el enlace de la ficha o vuelve a subir el archivo.

## 5. Prevención

- El backup nocturno se instala con `instalarTriggerBackupNocturno()` en el editor de Apps Script.
- La auditoría de integridad semanal se instala con `instalarTriggersSalud()` (módulo `Salud.gs`) y avisa a administración de registros huérfanos.
- La alerta de cuota de correo también la instala `instalarTriggersSalud()`.
