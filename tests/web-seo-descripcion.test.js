/**
 * Meta description de las publicaciones web: se copia de la descripción corta
 * mientras siga en modo automático y no pisa una escrita a mano.
 */
const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const Web = require('../src/js/web.js');

const docPrevio = global.document;

afterEach(() => {
  if (docPrevio === undefined) delete global.document;
  else global.document = docPrevio;
});

function montarMeta({ valor, autoTexto }) {
  const meta = { value: valor, dataset: { autoTexto } };
  global.document = {
    getElementById: id => (id === 'web-seo-desc' ? meta : null)
  };
  return meta;
}

describe('Web · meta description automática', () => {
  const larga = 'Aitana busca una familia que le dé una segunda oportunidad y un hogar tranquilo. '.repeat(3).trim();
  const corta = 'Aitana, una gata mestiza de Irun, busca un hogar tranquilo y amoroso.';

  it('se actualiza si la descripción corta anterior superaba 160 caracteres', () => {
    assert.ok(larga.length > 160);
    assert.ok(corta.length <= 160);
    const meta = montarMeta({ valor: larga.slice(0, 160), autoTexto: larga });
    Web.sincronizarDescripcionSeo({ id: 'web-extracto', value: corta });
    assert.equal(meta.value, corta);
    assert.equal(meta.dataset.autoTexto, corta);
  });

  it('no pisa una meta description escrita a mano', () => {
    const manual = 'Meta description escrita a mano';
    const meta = montarMeta({ valor: manual, autoTexto: larga });
    Web.sincronizarDescripcionSeo({ id: 'web-extracto', value: corta });
    assert.equal(meta.value, manual);
    assert.equal(meta.dataset.autoTexto, larga);
  });

  it('se actualiza si la meta anterior coincide con la descripción corta', () => {
    const anterior = 'Descripción corta anterior';
    const meta = montarMeta({ valor: anterior, autoTexto: anterior });
    Web.sincronizarDescripcionSeo({ id: 'web-extracto', value: corta });
    assert.equal(meta.value, corta);
    assert.equal(meta.dataset.autoTexto, corta);
  });
});
