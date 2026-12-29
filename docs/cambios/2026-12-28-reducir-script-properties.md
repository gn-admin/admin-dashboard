# Reducir Script Properties: versiones de datos en una sola propiedad

## Motivo

El proyecto tenía 59 propiedades y la UI de Apps Script permite editar hasta 50.
Eso bloqueaba añadir o cambiar claves como `EMAIL_MODO_PRUEBAS`.

## Cambio

- `apps-script/SyncComun.gs`: las 22 claves `dv_<dominio>` se guardan ahora en una sola propiedad `DATA_VERSIONES` (JSON dominio → versión).
- Las claves antiguas `dv_*` se siguen leyendo como respaldo y se borran al migrar o al escribir la primera versión.
- `migrarVersionesDatos_()` traspasa las claves antiguas a `DATA_VERSIONES` sin perder versiones.
- Las escrituras usan bloqueo de script para no pisar dominios en escrituras concurrentes.

## Migración y resultado

- Migradas 22 claves `dv_*` a `DATA_VERSIONES`: de 59 propiedades a 38, y 54 KB de 500 KB.
- `data_version` global se mantiene igual.
- Tests: `tests/sync-version.test.js` (26/26) con casos de escritura consolidada y migración.
