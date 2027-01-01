/**
 * Gestor web · borradores locales de publicaciones nuevas.
 * Cada tipo (evento, recuerdo, prensa, final feliz, voluntariado) tiene su
 * propia clave y restaurar un borrador nunca cambia el tipo del formulario.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Web = require('../src/js/web.js');

function campo(id, opts = {}) {
  return {
    id,
    type: opts.type || 'text',
    value: opts.value === undefined ? '' : opts.value,
    checked: !!opts.checked,
    tagName: opts.tagName || 'INPUT'
  };
}

function formFake(attrs, campos) {
  const els = {};
  (campos || []).forEach(c => { els[c.id] = c; });
  return {
    dataset: {},
    attrs: Object.assign({}, attrs || {}),
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    querySelector(sel) { return sel && sel[0] === '#' ? (els[sel.slice(1)] || null) : null; },
    querySelectorAll(sel) { return sel === 'input,select,textarea' ? (campos || []) : []; },
    contains(el) { return (campos || []).indexOf(el) !== -1; },
    addEventListener() {}
  };
}

function formEvento(tipo, categoria, sarg0) {
  return formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': sarg0 === undefined ? '' : sarg0 }, [
    campo('we-tipo', { type: 'hidden', value: tipo }),
    campo('we-categoria', { value: categoria })
  ]);
}

function storageFake() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: (k) => { m.delete(k); },
    _m: m
  };
}

describe('Gestor web · una clave de borrador por tipo de publicación nueva', () => {
  it('evento, recuerdo, prensa, final feliz y voluntariado tienen claves distintas', () => {
    const c = Object.assign({}, Web);
    const evento = formEvento('evento', 'Eventos');
    const recuerdo = formEvento('recuerdo', 'Recuerdos');
    const prensa = formEvento('recuerdo', 'Prensa');
    const finalFeliz = formFake({ 'data-submit': 'saveWebFinalFeliz', 'data-sarg0': '' }, []);
    const voluntariado = formFake({ 'data-submit': 'saveEventoVoluntariado', 'data-sarg0': '' }, []);
    const claves = {
      evento: c._claveBorrador(evento),
      recuerdo: c._claveBorrador(recuerdo),
      prensa: c._claveBorrador(prensa),
      final_feliz: c._claveBorrador(finalFeliz),
      voluntariado: c._claveBorrador(voluntariado)
    };
    assert.equal(claves.evento, 'gn_cache_web_draft_saveWebEvento_evento_nuevo');
    assert.equal(claves.recuerdo, 'gn_cache_web_draft_saveWebEvento_recuerdo_nuevo');
    assert.equal(claves.prensa, 'gn_cache_web_draft_saveWebEvento_prensa_nuevo');
    assert.equal(claves.final_feliz, 'gn_cache_web_draft_saveWebFinalFeliz_final_feliz_nuevo');
    assert.equal(claves.voluntariado, 'gn_cache_web_draft_saveEventoVoluntariado_voluntariado_nuevo');
    assert.equal(new Set(Object.values(claves)).size, 5, 'ninguna clave se comparte entre tipos');
  });

  it('una publicación ya guardada conserva su clave por id aunque cambie la categoría', () => {
    const c = Object.assign({}, Web);
    const evento = formEvento('evento', 'Eventos', 'web_42');
    const copia = formEvento('evento', 'Eventos', 'web_42');
    assert.equal(c._claveBorrador(evento), 'gn_cache_web_draft_saveWebEvento_web_42');
    assert.equal(c._claveBorrador(evento), c._claveBorrador(copia));
    assert.equal(c._claveBorradorLegacy(evento), '', 'solo las publicaciones nuevas tienen clave antigua');
  });

  it('la clave se calcula con el tipo oculto y la categoría del formulario', () => {
    const c = Object.assign({}, Web);
    assert.equal(c._tipoBorrador(formEvento('evento', 'Eventos')), 'evento');
    assert.equal(c._tipoBorrador(formEvento('recuerdo', 'Recuerdos')), 'recuerdo');
    assert.equal(c._tipoBorrador(formEvento('recuerdo', 'Prensa')), 'prensa');
    assert.equal(c._tipoBorrador(formFake({ 'data-submit': 'saveWebFinalFeliz', 'data-sarg0': '' }, [])), 'final_feliz');
    assert.equal(c._tipoBorrador(formFake({ 'data-submit': 'saveEventoVoluntariado', 'data-sarg0': '' }, [])), 'voluntariado');
  });

  it('solo recupera un borrador antiguo si es del mismo tipo que el formulario', () => {
    const c = Object.assign({}, Web);
    const evento = formEvento('evento', 'Eventos');
    const recuerdo = formEvento('recuerdo', 'Recuerdos');
    const prensa = formEvento('recuerdo', 'Prensa');
    const viejoEvento = { 'we-tipo': 'evento', 'we-categoria': 'Eventos', 'we-titulo': 'Jornada' };
    const viejoRecuerdo = { 'we-tipo': 'recuerdo', 'we-categoria': 'Recuerdos', 'we-titulo': 'Recuerdo' };
    const viejoPrensa = { 'we-tipo': 'recuerdo', 'we-categoria': 'Prensa', 'we-titulo': 'Nota' };
    assert.equal(c._borradorDeEsteTipo(evento, viejoEvento), true);
    assert.equal(c._borradorDeEsteTipo(recuerdo, viejoEvento), false);
    assert.equal(c._borradorDeEsteTipo(prensa, viejoEvento), false);
    assert.equal(c._borradorDeEsteTipo(recuerdo, viejoRecuerdo), true);
    assert.equal(c._borradorDeEsteTipo(prensa, viejoRecuerdo), false);
    assert.equal(c._borradorDeEsteTipo(prensa, viejoPrensa), true);
    assert.equal(c._borradorDeEsteTipo(recuerdo, viejoPrensa), false);
  });

  it('guardar o limpiar un borrador de recuerdo no borra el antiguo de un evento', () => {
    const prevStorage = global.localStorage;
    global.localStorage = storageFake();
    const legado = 'gn_cache_web_draft_saveWebEvento_nuevo';
    global.localStorage.setItem(legado, JSON.stringify({
      t: Date.now(),
      datos: { 'we-tipo': 'evento', 'we-categoria': 'Eventos', 'we-titulo': 'Jornada' }
    }));
    const titulo = campo('we-titulo', { value: '' });
    const recuerdo = formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': '' }, [
      campo('we-tipo', { type: 'hidden', value: 'recuerdo' }),
      campo('we-categoria', { value: 'Recuerdos' }),
      titulo
    ]);
    recuerdo.isConnected = true;
    const c = Object.assign({}, Web, {
      _borradorForm: recuerdo,
      _borradorClaveActual: 'gn_cache_web_draft_saveWebEvento_recuerdo_nuevo',
      _pintarEstadoBorrador: () => {},
      _quitarBannerBorrador: () => {}
    });
    c._borradorBase = c._serializarFormulario(recuerdo);
    try {
      titulo.value = 'Recuerdo nuevo';
      c._guardarBorrador();
      assert.ok(global.localStorage.getItem(c._borradorClaveActual), 'se guarda el borrador del recuerdo');
      assert.ok(global.localStorage.getItem(legado), 'el borrador del evento sigue disponible');
      c._limpiarBorrador();
      assert.ok(global.localStorage.getItem(legado), 'limpiar el recuerdo tampoco borra el del evento');
      // El mismo borrador antiguo sí se borra al guardar un borrador de evento.
      const tituloEvento = campo('we-titulo', { value: '' });
      const evento = formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': '' }, [
        campo('we-tipo', { type: 'hidden', value: 'evento' }),
        campo('we-categoria', { value: 'Eventos' }),
        tituloEvento
      ]);
      evento.isConnected = true;
      const c2 = Object.assign({}, Web, {
        _borradorForm: evento,
        _borradorClaveActual: 'gn_cache_web_draft_saveWebEvento_evento_nuevo',
        _pintarEstadoBorrador: () => {},
        _quitarBannerBorrador: () => {}
      });
      c2._borradorBase = c2._serializarFormulario(evento);
      tituloEvento.value = 'Evento nuevo';
      c2._guardarBorrador();
      assert.equal(global.localStorage.getItem(legado), null, 'el borrador antiguo de evento se sustituye por el nuevo');
    } finally {
      if (prevStorage === undefined) delete global.localStorage; else global.localStorage = prevStorage;
    }
  });
});

describe('Gestor web · restaurar un borrador no cambia el tipo del formulario', () => {
  it('_serializarFormulario no guarda we-tipo ni la versión', () => {
    const c = Object.assign({}, Web);
    const form = formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': '' }, [
      campo('we-version', { type: 'hidden', value: '3' }),
      campo('we-tipo', { type: 'hidden', value: 'evento' }),
      campo('we-titulo', { value: 'Jornada' }),
      campo('we-listed', { type: 'checkbox', checked: true })
    ]);
    const datos = c._serializarFormulario(form);
    assert.equal(datos['we-tipo'], undefined);
    assert.equal(datos['we-version'], undefined);
    assert.equal(datos['we-titulo'], 'Jornada');
    assert.equal(datos['we-listed'], '1');
  });

  it('_restaurarBorrador ignora we-tipo aunque el borrador antiguo lo traiga', () => {
    const prevDoc = global.document;
    const tipo = campo('we-tipo', { type: 'hidden', value: 'evento' });
    const titulo = campo('we-titulo', { value: '' });
    const version = campo('we-version', { type: 'hidden', value: '3' });
    const form = formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': '' }, [tipo, titulo, version]);
    const c = Object.assign({}, Web, {
      _borradorForm: form,
      _borradorPendiente: {
        t: Date.now(),
        datos: { 'we-tipo': 'recuerdo', 'we-titulo': 'Borrador guardado', 'we-version': '99' }
      },
      _pintarContador: () => {},
      _actualizarEstadosSecciones: () => {},
      _actualizarResumenEvento: () => {},
      _quitarBannerBorrador: () => {},
      _snack: () => {},
      _pintarEstadoBorrador: () => {}
    });
    global.document = { getElementById: (id) => form.querySelector('#' + id) };
    try {
      c._restaurarBorrador();
      assert.equal(tipo.value, 'evento', 'el tipo del formulario no cambia');
      assert.equal(titulo.value, 'Borrador guardado', 'el resto del borrador sí se restaura');
      assert.equal(version.value, '3', 'la versión del servidor no se pisa');
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
    }
  });

  it('al abrir un recuerdo nuevo no ofrece el borrador antiguo de un evento', () => {
    const prevDoc = global.document;
    const prevStorage = global.localStorage;
    global.localStorage = storageFake();
    const legado = 'gn_cache_web_draft_saveWebEvento_nuevo';
    global.localStorage.setItem(legado, JSON.stringify({
      t: Date.now(),
      datos: { 'we-tipo': 'evento', 'we-categoria': 'Eventos', 'we-titulo': 'Jornada antigua' }
    }));
    const mostrados = [];
    const recuerdo = formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': '' }, [
      campo('we-tipo', { type: 'hidden', value: 'recuerdo' }),
      campo('we-categoria', { value: 'Recuerdos' }),
      campo('we-titulo', { value: '' })
    ]);
    const c = Object.assign({}, Web, {
      _initEstadoBorrador: () => {},
      _initContadores: () => {},
      _mostrarBannerBorrador: (form, guardado) => mostrados.push(guardado),
      _pintarContador: () => {}
    });
    global.document = {
      querySelector: (sel) => (sel === '#form-body form' ? recuerdo : null),
      getElementById: () => null
    };
    try {
      c._initBorradorFormulario();
      assert.equal(c._borradorClaveActual, 'gn_cache_web_draft_saveWebEvento_recuerdo_nuevo');
      assert.equal(mostrados.length, 0, 'el borrador del evento no se ofrece en recuerdo');
      assert.ok(global.localStorage.getItem(legado), 'no se borra: sigue disponible para su tipo');
      // El mismo borrador antiguo sí se ofrece al abrir un evento nuevo.
      const evento = formFake({ 'data-submit': 'saveWebEvento', 'data-sarg0': '' }, [
        campo('we-tipo', { type: 'hidden', value: 'evento' }),
        campo('we-categoria', { value: 'Eventos' }),
        campo('we-titulo', { value: '' })
      ]);
      const c2 = Object.assign({}, Web, {
        _initEstadoBorrador: () => {},
        _initContadores: () => {},
        _mostrarBannerBorrador: (form, guardado) => mostrados.push(guardado),
        _pintarContador: () => {}
      });
      global.document = {
        querySelector: (sel) => (sel === '#form-body form' ? evento : null),
        getElementById: () => null
      };
      c2._initBorradorFormulario();
      assert.equal(mostrados.length, 1, 'el evento sí ve su borrador antiguo');
      assert.equal(mostrados[0].datos['we-titulo'], 'Jornada antigua');
    } finally {
      if (prevDoc === undefined) delete global.document; else global.document = prevDoc;
      if (prevStorage === undefined) delete global.localStorage; else global.localStorage = prevStorage;
    }
  });

  it('los formularios del gestor web desactivan el borrador genérico del panel', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'js', 'web.js'), 'utf8');
    ['saveWebAnimal', 'saveEventoVoluntariado', 'saveWebEvento', 'saveWebFinalFeliz', 'guardarGrupoWeb'].forEach((accion) => {
      const m = src.match(new RegExp('<form data-submit="' + accion + '"[^>]*>'));
      assert.ok(m, 'formulario ' + accion + ' presente');
      assert.match(m[0], /data-borrador="0"/, accion + ' no debe usar el borrador genérico');
    });
  });
});
