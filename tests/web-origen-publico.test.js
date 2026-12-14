/**
 * Canal público · origen del animal (`ayuntamiento` | `nebak`).
 * ---------------------------------------------------------------------------
 * La web externa (gruponebak.net) filtra los listados por `animal.origen`. Si
 * el compositor deja de enviarlo, todos los animales del Ayuntamiento salen
 * como propios y el filtro no separa nada. Se monta la publicación con el
 * compositor real (`apps-script/WebPublicaciones.gs`) para que el fallo se vea
 * aquí y no en producción.
 *
 * El `.gs` no se versiona (ver .gitignore), así que el test se omite cuando no
 * está en la copia de trabajo, igual que `roles-auth.test.js`.
 */
const { describe, it, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RUTA = path.join(__dirname, '..', 'apps-script', 'WebPublicaciones.gs');
if (!fs.existsSync(RUTA)) {
  test('WebPublicaciones.gs no disponible (omitido)', { skip: true }, () => {});
  return;
}

const FUENTE = fs.readFileSync(RUTA, 'utf8');

/** Contexto mínimo de Apps Script: el compositor no debe tocar hojas ni red. */
function cargar() {
  const contexto = vm.createContext({
    CONFIG: { sheets: {}, CONTACT_EMAIL: '', PUBLIC_WEB_BASE_URL: '' },
    console,
    Utilities: {
      formatDate: () => '',
      newBlob: () => ({}),
      base64Decode: () => []
    },
    CacheService: { getScriptCache: () => ({ get: () => null, put: () => {}, remove: () => {} }) }
  });
  vm.runInContext(FUENTE, contexto, { filename: 'WebPublicaciones.gs' });
  return contexto;
}

const publicacion = (extra) => Object.assign({
  id: 'web_prueba',
  tipo: 'animal',
  slug: 'luna-12345',
  titulo: 'Luna',
  categoria: 'Perros en adopción',
  estado_publicacion: 'publicado',
  media: {},
  seo: {},
  tags: []
}, extra || {});

const animal = (extra) => Object.assign({
  nombre: 'Luna',
  especie: 'Perro',
  raza: 'Mestizo',
  estado: 'disponible',
  portada_url: 'https://drive.google.com/thumbnail?id=AAAABBBBCCCC&sz=w1200'
}, extra || {});

const construir = (pub, ani) => cargar().webConstruirPublicacion(pub, ani, { ficha: true, acogidas: [] });

describe('Canal público · origen del animal', () => {
  it('un animal con contrato del Ayuntamiento viaja como «ayuntamiento»', () => {
    const out = construir(publicacion(), animal({ contrato_ayuntamiento: true, referencia: '18658' }));
    assert.ok(out.animal, 'la publicación no trae bloque animal');
    assert.equal(out.animal.origen, 'ayuntamiento');
  });

  it('acepta las formas en que la hoja guarda el check', () => {
    ['1', 'SI', 'Sí', 'X', 'municipal', 1].forEach((valor) => {
      const out = construir(publicacion(), animal({ contrato_ayuntamiento: valor }));
      assert.equal(out.animal.origen, 'ayuntamiento', 'no reconoce ' + JSON.stringify(valor));
    });
  });

  it('un animal propio viaja como «nebak»', () => {
    const out = construir(publicacion(), animal({ contrato_ayuntamiento: '' }));
    assert.equal(out.animal.origen, 'nebak');
  });

  it('sin el check en la ficha también es propio', () => {
    const ani = animal();
    delete ani.contrato_ayuntamiento;
    assert.equal(construir(publicacion(), ani).animal.origen, 'nebak');
  });

  it('el origen no depende de la categoría ni del estado público', () => {
    const out = construir(
      publicacion({ categoria: 'Gatos en adopción' }),
      animal({ contrato_ayuntamiento: true, especie: 'Gato', estado: 'adoptado' })
    );
    assert.equal(out.animal.origen, 'ayuntamiento');
    assert.equal(out.type, 'animal');
  });

  it('el bloque animal mantiene el resto de campos', () => {
    const out = construir(publicacion(), animal({ contrato_ayuntamiento: true }));
    ['names', 'species', 'breed', 'sex', 'age', 'size', 'health', 'compatibility', 'adoption', 'location', 'contact']
      .forEach((clave) => assert.ok(clave in out.animal, 'falta ' + clave));
  });
});
