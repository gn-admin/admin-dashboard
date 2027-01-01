/**
 * Gestor web · menos lecturas a Sheets.
 * - Tras guardar solo se piden el resumen y las listas de la pestaña afectada.
 * - Los selectores reutilizan los animales ya cargados (candidatos, finales
 *   felices y slugs) en vez de pedir otra vez la lista completa.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const Web = require('../src/js/web.js');

function ctx(extra) {
  return Object.assign({}, Web, {
    _snack: () => {},
    _snackErr: () => {},
    _esc: (s) => String(s == null ? '' : s),
    _renderPantalla: () => true,
    _cacheGuardar: () => {}
  }, extra || {});
}

function base(extra) {
  return ctx(Object.assign({
    _req: 0, _reqCarga: 0, _seqEventos: 0, _seqGrupos: 0, _cargado: true,
    _secundarioCargado: true, _pendienteSecundario: false, _errorSecundario: '',
    _filtros: { q: '', estado: '', incompletas: false }, _orden: 'nombre', _seleccion: [],
    paginacionAnimales: { page: 1, pageSize: 500, total: 1, totalPages: 1 },
    animales: [{ animal_id: 'a-actual' }], eventos: [{ id: 'e-actual' }], grupos: [{ grupo_id: 'g-actual' }],
    resumen: { totales: { publicados: 9 } },
    candidatos: null, _candidatosCargados: false, _candidatosTotal: 0,
    _animalesFinalFeliz: null, _slugsFallback: null
  }, extra || {}));
}

function conApi(api, fn) {
  const prev = global.API;
  global.API = api;
  return Promise.resolve().then(fn).finally(() => {
    if (prev === undefined) delete global.API; else global.API = prev;
  });
}

function apiFake(llamadas, datos) {
  const d = datos || {};
  return {
    getWebResumen: async () => { llamadas.push('resumen'); return { data: d.resumen || { totales: { publicados: 1 } } }; },
    getWebAnimales: async () => {
      llamadas.push('animales');
      const lista = d.animales || [];
      return { data: lista, pagination: { page: 1, pageSize: 500, total: lista.length, totalPages: 1 }, filtro_con_publicacion: '1' };
    },
    getWebEventos: async () => { llamadas.push('eventos'); return { data: d.eventos || [] }; },
    getWebGrupos: async () => { llamadas.push('grupos'); return { data: d.grupos || [] }; }
  };
}

describe('Gestor web · refrescar solo la pestaña afectada tras guardar', () => {
  it('traduce cada tipo guardado a las listas que hay que pedir', () => {
    assert.deepEqual(Web._partesRecarga('animal'), { resumen: true, animales: true, eventos: false, grupos: false });
    assert.deepEqual(Web._partesRecarga('grupo'), { resumen: true, animales: true, eventos: false, grupos: true });
    assert.deepEqual(Web._partesRecarga(['evento', 'recuerdo']), { resumen: true, animales: false, eventos: true, grupos: false });
    assert.deepEqual(Web._partesRecarga('final_feliz'), { resumen: true, animales: false, eventos: true, grupos: false });
    assert.equal(Web._partesRecarga('todo'), null);
    assert.equal(Web._partesRecarga(''), null);
  });

  it('guardar una publicación editorial pide solo resumen y eventos', async () => {
    const prevDoc = global.document;
    const llamadas = [];
    global.document = { getElementById: (id) => (id === 'page-web-publicaciones' ? { querySelector: () => null } : null) };
    try {
      await conApi(apiFake(llamadas, { eventos: [{ id: 'e-nuevo' }] }), async () => {
        const c = base({ candidatos: [{ animal_id: 'a-sin-pub' }], _candidatosCargados: true, _candidatosTotal: 1 });
        await c.recargarTrasGuardado('editorial');
        assert.deepEqual(llamadas, ['resumen', 'eventos']);
        assert.deepEqual(c.eventos, [{ id: 'e-nuevo' }]);
        assert.deepEqual(c.animales, [{ animal_id: 'a-actual' }]);
        assert.deepEqual(c.grupos, [{ grupo_id: 'g-actual' }]);
        assert.deepEqual(c.candidatos, [{ animal_id: 'a-sin-pub' }], 'la caché del selector no se toca');
        assert.equal(c._candidatosCargados, true);
      });
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('guardar un animal pide solo resumen y animales', async () => {
    const prevDoc = global.document;
    const llamadas = [];
    global.document = { getElementById: (id) => (id === 'page-web-publicaciones' ? { querySelector: () => null } : null) };
    try {
      await conApi(apiFake(llamadas, { animales: [{ animal_id: 'a-nuevo' }] }), async () => {
        const c = base();
        await c.recargarTrasGuardado('animal');
        assert.deepEqual(llamadas, ['resumen', 'animales']);
        assert.deepEqual(c.animales, [{ animal_id: 'a-nuevo' }]);
        assert.deepEqual(c.eventos, [{ id: 'e-actual' }]);
        assert.deepEqual(c.grupos, [{ grupo_id: 'g-actual' }]);
        assert.equal(c._secundarioCargado, true);
      });
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('guardar un grupo pide resumen, animales y grupos, y vacía la caché de candidatos', async () => {
    const prevDoc = global.document;
    const llamadas = [];
    global.document = { getElementById: (id) => (id === 'page-web-publicaciones' ? { querySelector: () => null } : null) };
    try {
      await conApi(apiFake(llamadas, { grupos: [{ grupo_id: 'g-nuevo' }] }), async () => {
        const c = base({ candidatos: [{ animal_id: 'a-sin-pub' }], _candidatosCargados: true, _candidatosTotal: 1 });
        await c.recargarTrasGuardado('grupo');
        assert.deepEqual(llamadas, ['resumen', 'animales', 'grupos']);
        assert.equal(c.candidatos, null, 'los miembros del grupo cambian de grupo_publicado');
        assert.equal(c._candidatosCargados, false);
      });
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('la recarga manual completa sigue pidiendo las cuatro listas', async () => {
    await conApi(apiFake([]), async () => {
      const c = base({ candidatos: [{ animal_id: 'a-sin-pub' }], _candidatosCargados: true, _candidatosTotal: 1 });
      const llamadas = [];
      global.API = apiFake(llamadas);
      c._animalesFinalFeliz = [{ animal_id: 'ff' }];
      c._slugsFallback = ['slug-x'];
      assert.equal(await c.cargar(), true);
      assert.deepEqual(llamadas, ['resumen', 'animales', 'eventos', 'grupos']);
      assert.equal(c.candidatos, null);
      assert.equal(c._animalesFinalFeliz, null);
      assert.equal(c._slugsFallback, null);
    });
  });

  it('descarta una respuesta lenta que llegaría después de una recarga más nueva', async () => {
    let soltarVieja;
    const llamadas = [];
    const api = {
      getWebResumen: () => new Promise(r => { soltarVieja = r; }),
      getWebAnimales: async () => {
        llamadas.push('animales');
        return { data: [{ animal_id: 'viejo' }], pagination: { page: 1, pageSize: 500, total: 1, totalPages: 1 }, filtro_con_publicacion: '1' };
      },
      getWebEventos: async () => { llamadas.push('eventos'); return { data: [{ id: 'nuevo' }] }; },
      getWebGrupos: async () => ({ data: [] })
    };
    await conApi(api, async () => {
      const c = base();
      const lenta = c.cargar({ resumen: true, animales: true, eventos: false, grupos: false });
      await c.cargar({ resumen: false, animales: false, eventos: true, grupos: false });
      soltarVieja({ data: { totales: { publicados: 1 } } });
      assert.equal(await lenta, false);
      assert.deepEqual(c.animales, [{ animal_id: 'a-actual' }], 'no pisa la lista buena');
      assert.deepEqual(c.resumen, { totales: { publicados: 9 } });
      assert.deepEqual(c.eventos, [{ id: 'nuevo' }]);
    });
  });

  it('la carga secundaria no pisa una lista que una recarga parcial ya actualizó', async () => {
    let soltar;
    const api = {
      getWebEventos: () => new Promise(r => { soltar = r; }),
      getWebGrupos: async () => ({ data: [{ grupo_id: 'g-remoto' }] })
    };
    await conApi(api, async () => {
      const c = base({ _secundarioP: null, eventos: [{ id: 'e-actual' }], grupos: [{ grupo_id: 'g-actual' }] });
      const secundaria = c.cargarSecundario();
      c._seqEventos += 1; // una recarga parcial de eventos acaba de aplicar
      c.eventos = [{ id: 'e-parcial' }];
      soltar({ data: [{ id: 'e-remoto' }] });
      assert.equal(await secundaria, true);
      assert.deepEqual(c.eventos, [{ id: 'e-parcial' }], 'respeta la lista más nueva');
      assert.deepEqual(c.grupos, [{ grupo_id: 'g-remoto' }]);
    });
  });
});

describe('Gestor web · los selectores reutilizan los animales ya cargados', () => {
  it('quita del selector el animal publicado sin pedir la lista otra vez', () => {
    const c = base({
      candidatos: [{ animal_id: 'a1' }, { animal_id: 'a2' }],
      _candidatosCargados: true, _candidatosTotal: 2
    });
    c._quitarCandidato('a1');
    assert.deepEqual(c.candidatos, [{ animal_id: 'a2' }]);
    assert.equal(c._candidatosTotal, 1);
    assert.equal(c._candidatosCargados, true, 'el resto del selector sigue valiendo');
  });

  it('el selector de final feliz usa los animales ya cargados si las listas están completas', async () => {
    const prevDoc = global.document;
    let peticiones = 0;
    const cont = { innerHTML: '' };
    global.document = { getElementById: (id) => (id === 'we-ff-animales' ? cont : null) };
    try {
      await conApi({ getWebAnimales: async () => { peticiones += 1; return { data: [] }; } }, async () => {
        const c = base({
          _filtroServidor: true,
          paginacionAnimales: { page: 1, pageSize: 500, total: 2, totalPages: 1 },
          animales: [
            { animal_id: 'a1', nombre: 'Sasha', estado_animal: 'adoptado' },
            { animal_id: 'a2', nombre: 'Luna', estado_animal: 'disponible' }
          ],
          candidatos: [
            { animal_id: 'a3', nombre: 'Milo', estado_animal: 'adoptado' },
            { animal_id: 'a4', nombre: 'Nube', estado_animal: 'en_acogida' }
          ],
          _candidatosCargados: true, _candidatosTotal: 2,
          _pintarAnimalesFinalFeliz: () => { cont.innerHTML = 'pintado'; }
        });
        await c._cargarAnimalesFinalFeliz();
        assert.equal(peticiones, 0);
        assert.deepEqual(c._animalesFinalFeliz.map(a => a.animal_id), ['a1', 'a3']);
        assert.equal(cont.innerHTML, 'pintado');
      });
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('si el listado está filtrado, pide adoptados una vez y reutiliza la respuesta', async () => {
    const prevDoc = global.document;
    const params = [];
    const cont = { innerHTML: '' };
    global.document = { getElementById: (id) => (id === 'we-ff-animales' ? cont : null) };
    try {
      await conApi({
        getWebAnimales: async (p) => {
          params.push(p);
          return { data: [{ animal_id: 'a9', nombre: 'Nala', estado_animal: 'adoptado' }] };
        }
      }, async () => {
        const c = base({
          _filtroServidor: true,
          _filtros: { q: 'luna', estado: '', incompletas: false },
          paginacionAnimales: { page: 1, pageSize: 500, total: 50, totalPages: 1 },
          animales: [{ animal_id: 'a2', nombre: 'Luna', estado_animal: 'disponible' }],
          candidatos: null, _candidatosCargados: false, _candidatosTotal: 0,
          _pintarAnimalesFinalFeliz: () => {}
        });
        await c._cargarAnimalesFinalFeliz();
        await c._cargarAnimalesFinalFeliz();
        assert.equal(params.length, 1, 'la segunda apertura reutiliza lo cargado');
        assert.deepEqual(params[0], { pageSize: 500, page: 1, estado: 'adoptado' });
        assert.deepEqual(c._animalesFinalFeliz.map(a => a.animal_id), ['a9']);
      });
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('abrir el formulario de final feliz no tira la lista de adoptados ya cargada', () => {
    const web = fs.readFileSync(path.join(__dirname, '..', 'src/js/web.js'), 'utf8');
    const i = web.indexOf('_mostrarFormFinalFeliz(d, faltan) {');
    const fin = web.indexOf('async _cargarAnimalesFinalFeliz', i);
    assert.ok(i !== -1 && fin > i);
    assert.doesNotMatch(web.slice(i, fin), /this\._animalesFinalFeliz = null/);
  });

  it('los slugs ya cargados se reutilizan sin pedir animales', async () => {
    let peticiones = 0;
    await conApi({ getWebAnimales: async () => { peticiones += 1; return { data: [] }; } }, async () => {
      const c = base({ animales: [{ slug: 'luna' }], grupos: [{ slug: 'camada' }], eventos: [] });
      assert.deepEqual(await c._slugsWebExistentesAsync(), ['luna', 'camada']);
      assert.equal(peticiones, 0);
    });
  });

  it('sin listado en pantalla, los slugs se piden una vez y se guardan en memoria', async () => {
    const params = [];
    await conApi({
      getWebAnimales: async (p) => {
        params.push(p);
        return { data: [{ slug: 'sasha' }, { slug: '' }] };
      }
    }, async () => {
      const c = base({ animales: [], grupos: [], eventos: [], _slugsFallback: null });
      assert.deepEqual(await c._slugsWebExistentesAsync(), ['sasha']);
      assert.deepEqual(await c._slugsWebExistentesAsync(), ['sasha']);
      assert.equal(params.length, 1);
      assert.deepEqual(params[0], { pageSize: 500, page: 1, con_publicacion: 1 });
      c._recordarSlugWeb('nuevo-slug');
      assert.deepEqual(await c._slugsWebExistentesAsync(), ['sasha', 'nuevo-slug']);
    });
  });
});
