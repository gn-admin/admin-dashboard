'use strict';
/**
 * Auditoría de fotos duplicadas en publicaciones web (solo lectura).
 * Cubre la lógica pura de `scripts/auditar-duplicados-web.mjs`.
 */
const { test } = require('node:test');
const assert = require('node:assert');

let mod;
async function modulo() {
  return (mod ||= await import('../scripts/auditar-duplicados-web.mjs'));
}

test('idArchivoDeSrc saca el id de Drive de las URLs habituales', async () => {
  const { idArchivoDeSrc } = await modulo();
  assert.equal(idArchivoDeSrc('https://drive.google.com/file/d/ABC1234567890abcdef/view'), 'ABC1234567890abcdef');
  assert.equal(idArchivoDeSrc('https://drive.google.com/thumbnail?id=XYZ1234567890abcdef&sz=w1600'), 'XYZ1234567890abcdef');
  assert.equal(idArchivoDeSrc('https://ejemplo.org/foto.jpg'), '');
  assert.equal(idArchivoDeSrc(''), '');
});

test('detecta fotos duplicadas por origen', async () => {
  const { analizarDuplicadosWeb } = await modulo();
  const { resumen, hallazgos } = analizarDuplicadosWeb([{
    publicacion_id: 'p1', tipo: 'animal', origen_id: 'a1', nombre: 'Luna',
    slug: 'luna', estado_publicacion: 'publicado',
    gallery: [
      { src: 'https://pub/copia1.jpg', alt: 'Luna', origen: 'https://animal/foto1.jpg' },
      { src: 'https://pub/copia2.jpg', alt: 'Luna', origen: 'https://animal/foto1.jpg' },
      { src: 'https://pub/otra.jpg', alt: 'Luna', origen: 'https://animal/foto2.jpg' }
    ]
  }]);
  assert.equal(resumen.publicacionesConDuplicados, 1);
  assert.equal(resumen.copiasSobrantes, 1);
  assert.equal(resumen.sinOrigen, 0);
  assert.equal(hallazgos[0].duplicados.length, 1);
  assert.equal(hallazgos[0].duplicados[0].motivo, 'origen');
  assert.equal(hallazgos[0].duplicados[0].clave, 'https://animal/foto1.jpg');
  assert.equal(hallazgos[0].duplicados[0].items.length, 2);
});

test('sin orígenes repetidos no hay hallazgos', async () => {
  const { analizarDuplicadosWeb } = await modulo();
  const { resumen, hallazgos } = analizarDuplicadosWeb([{
    publicacion_id: 'p1', tipo: 'animal', gallery: [
      { src: 'https://pub/a.jpg', origen: 'https://animal/foto1.jpg' },
      { src: 'https://pub/b.jpg', origen: 'https://animal/foto2.jpg' }
    ]
  }]);
  assert.equal(resumen.publicacionesConDuplicados, 0);
  assert.equal(hallazgos.length, 0);
});

test('detecta el mismo archivo (src o id de Drive) aunque no haya origen', async () => {
  const { analizarDuplicadosWeb } = await modulo();
  const { hallazgos } = analizarDuplicadosWeb([{
    publicacion_id: 'p2', tipo: 'evento', gallery: [
      { src: 'https://drive.google.com/thumbnail?id=FILE1234567890abcdef&sz=w1600' },
      { src: 'https://drive.google.com/thumbnail?id=FILE1234567890abcdef&sz=w800' },
      { src: 'https://drive.google.com/thumbnail?id=OTRO1234567890abcdef&sz=w1600' }
    ]
  }]);
  assert.equal(hallazgos.length, 1);
  assert.equal(hallazgos[0].duplicados[0].motivo, 'archivo');
  assert.equal(hallazgos[0].duplicados[0].clave, 'FILE1234567890abcdef');
  assert.equal(hallazgos[0].duplicados[0].items.length, 2);
  assert.equal(hallazgos[0].sin_origen, 3);
});

test('no cuenta dos veces la misma foto si coincide por origen y por archivo', async () => {
  const { analizarDuplicadosWeb } = await modulo();
  const { hallazgos } = analizarDuplicadosWeb([{
    publicacion_id: 'p3', tipo: 'animal', gallery: [
      { src: 'https://pub/misma.jpg', origen: 'https://animal/foto1.jpg' },
      { src: 'https://pub/misma.jpg', origen: 'https://animal/foto1.jpg' }
    ]
  }]);
  assert.equal(hallazgos[0].duplicados.length, 1);
  assert.equal(hallazgos[0].duplicados[0].motivo, 'origen');
  assert.equal(hallazgos[0].copias_sobrantes, 1);
});
