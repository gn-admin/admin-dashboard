/**
 * Carga diferida de web.js.
 *
 * `web.js` solo se descarga al abrir Web Contenido, pero varias pantallas
 * fuera de Web usan acciones que delegan en `Web` (Voluntarios › Eventos y la
 * ficha del animal). Sin la carga bajo demanda, esos botones lanzaban
 * «Web is not defined» y el panel mostraba «No se pudo completar la acción».
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

const Dashboard = require('../src/js/dashboard.js');

function sinWeb() {
  delete global.Web;
}

describe('web.js bajo demanda en acciones fuera de Web', () => {
  it('los wrappers de Voluntarios y ficha del animal cargan web.js si falta', async () => {
    const prevApp = global.App;
    const prevWeb = global.Web;
    const prevSnack = Dashboard.showSnackbar;
    try {
      sinWeb();
      let pedidos = 0;
      const llamadas = [];
      global.App = {
        _cargarScript: async (src) => {
          pedidos++;
          assert.equal(src, 'js/web.js');
          global.Web = {
            abrirEventoVoluntariado(id) { llamadas.push(['abrirEventoVoluntariado', id]); return Promise.resolve('evento'); },
            duplicarEventoVoluntariado(id) { llamadas.push(['duplicarEventoVoluntariado', id]); return Promise.resolve('duplicado'); },
            abrirParaAnimal(id) { llamadas.push(['abrirParaAnimal', id]); return Promise.resolve('animal'); },
            abrirGrupo(id) { llamadas.push(['abrirGrupo', id]); return Promise.resolve('grupo'); }
          };
        }
      };
      Dashboard.showSnackbar = () => {};

      assert.equal(await Dashboard.abrirEventoVoluntariado('e1'), 'evento');
      assert.equal(pedidos, 1);
      assert.equal(await Dashboard.duplicarEventoVoluntariado('e2'), 'duplicado');
      assert.equal(await Dashboard.abrirPublicacionWebAnimal('a1'), 'animal');
      assert.equal(await Dashboard.abrirGrupoWeb('g1'), 'grupo');
      assert.equal(await Dashboard.editarWebGrupo('g2'), 'grupo');
      assert.equal(pedidos, 1, 'con Web ya cargado no se vuelve a pedir web.js');
      assert.deepEqual(llamadas, [
        ['abrirEventoVoluntariado', 'e1'],
        ['duplicarEventoVoluntariado', 'e2'],
        ['abrirParaAnimal', 'a1'],
        ['abrirGrupo', 'g1'],
        ['abrirGrupo', 'g2']
      ]);
    } finally {
      if (prevApp === undefined) delete global.App; else global.App = prevApp;
      if (prevWeb === undefined) delete global.Web; else global.Web = prevWeb;
      Dashboard.showSnackbar = prevSnack;
    }
  });

  it('si web.js no se puede cargar avisa sin lanzar el error genérico', async () => {
    const prevApp = global.App;
    const prevWeb = global.Web;
    const prevSnack = Dashboard.showSnackbar;
    try {
      sinWeb();
      global.App = { _cargarScript: async () => { throw new Error('sin red'); } };
      const avisos = [];
      Dashboard.showSnackbar = (msg, tipo) => avisos.push([msg, tipo]);
      const W = await Dashboard._asegurarWeb();
      assert.equal(W, null);
      assert.equal(avisos.length, 1);
      assert.match(avisos[0][0], /No se pudo cargar el gestor web/);
      assert.equal(avisos[0][1], 'warning');
    } finally {
      if (prevApp === undefined) delete global.App; else global.App = prevApp;
      if (prevWeb === undefined) delete global.Web; else global.Web = prevWeb;
      Dashboard.showSnackbar = prevSnack;
    }
  });

  it('la ficha del animal pinta el estado web con etiquetas de respaldo si Web no está', () => {
    const prevWeb = global.Web;
    try {
      sinWeb();
      const html = Dashboard._webEstadoChipHtml({ estado_publicacion: 'borrador' }, { faltan: ['titulo'] }, null, false);
      assert.match(html, /Sin publicar en la web/);
      assert.match(html, /Para publicar: Título/);
      const htmlGrupo = Dashboard._webEstadoChipHtml({ estado_publicacion: 'publicado' }, { faltan: [] }, { id: 'g1', nombre: 'Camada', estado_publicacion: 'publicado' }, true);
      assert.match(htmlGrupo, /Publicado con el grupo/);
      assert.match(Dashboard._webGrupoLineaHtml({ id: 'g1', nombre: 'Camada', estado_publicacion: 'publicado' }), /Publicado/);
      assert.equal(Dashboard._webEstadoLabelSeguro('sin_publicar'), 'Sin publicar');
      assert.equal(Dashboard._webEstadoLabelSeguro('publicado'), 'Publicado');
      assert.equal(Dashboard._webEstadoLabelSeguro('privado'), 'Privado (interno)');
      assert.equal(Dashboard._webEstadoLabelSeguro('desconocido'), 'Sin publicar');
      assert.equal(Dashboard._webEstadoClsSeguro('publicado'), 'aprobada');
      assert.equal(Dashboard._webEstadoClsSeguro('retirado'), 'descartada');
      assert.equal(Dashboard._webEstadoClsSeguro('oculto'), 'descartada');
      assert.equal(Dashboard._webCampoLabelSeguro('titulo'), 'Título');
      assert.equal(Dashboard._webCampoLabelSeguro({ campo: 'seo.metaDescription' }), 'Meta descripción');
      assert.equal(Dashboard._webEstadoPublicoLabelSeguro('en_adopcion'), 'En adopción');
      assert.equal(Dashboard._webEstadoPublicoLabelSeguro('sin_estado'), 'sin estado');
    } finally {
      if (prevWeb === undefined) delete global.Web; else global.Web = prevWeb;
    }
  });
});
