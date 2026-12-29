/**
 * Informe Ayuntamiento Irun · UI de la página y del modal.
 * - No muestra «Altas en la web» ni «Bajas en la web» (ni KPIs ni textos).
 * - «Referencias a revisar» pinta una sola miniatura por aviso y un texto claro.
 * - Los listados usan tarjetas con referencia, imagen o inicial y datos legibles.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');
if (typeof global.Icons === 'undefined') global.Icons = new Proxy({}, { get: () => '' });

function dashboard() {
  const d = Object.create(Dashboard);
  d._mediaDriveSrc = (v) => v || '';
  d.animales = [];
  d.puedeEditar = () => true;
  return d;
}

const INFORME = {
  status: 'success',
  generado_en: '2026-12-17 13:50:31',
  total_actual: 63,
  total_anterior: 62,
  primera_ejecucion: false,
  altas: [{ nombre: 'ALTA VIEJA', referencia: '99999', imagen: 'https://www.irun.org/a.jpg', tipo: 'Perro', sexo: 'Macho', raza: 'Mestizo' }],
  bajas: [{ nombre: 'BAJA VIEJA', referencia: '99998', imagen: '', tipo: 'Gato', sexo: 'Hembra', raza: '' }],
  gestor_disponible: true,
  gestor_total: 68,
  web_sin_gestor: [
    { nombre: 'Ali', referencia: '18575', tipo: 'Perro', sexo: 'Macho', raza: 'Mestizo', imagen: 'https://www.irun.org/ali.jpg' },
    { nombre: 'Izar', referencia: '18630', tipo: 'Gato', sexo: 'Hembra', raza: '', imagen: '' }
  ],
  gestor_sin_web: [
    { nombre: 'YUKI', referencia: '18473', tipo: 'PERRO', sexo: 'HEMBRA', raza: '', imagen: 'https://drive.google.com/file/d/YUKI/view' }
  ],
  avisos_referencia: [
    {
      nombre: 'FLEQUI',
      referencia: '18235/18138',
      web_referencia: '18138',
      imagen_gestor: 'https://drive.google.com/file/d/FLEQUI/view',
      imagen_web: 'https://www.irun.org/flequi.jpg',
      aviso: 'Varias referencias en el gestor; coincide con la web por 18138'
    },
    {
      nombre: 'MIMI',
      referencia: '18236 / 18205',
      web_referencia: '',
      imagen_gestor: 'https://drive.google.com/file/d/MIMI/view',
      imagen_web: '',
      aviso: 'Varias referencias en el gestor; ninguna coincide con la web'
    },
    {
      nombre: 'Bully',
      referencia: '18239/18169',
      web_referencia: '18169',
      imagen_gestor: 'https://drive.google.com/file/d/Bully/view',
      imagen_web: 'https://www.irun.org/bully.jpg',
      aviso: 'Varias referencias en el gestor; coincide con la web por 18169'
    },
    {
      nombre: 'ESPERANZA',
      referencia: '',
      web_referencia: '18661',
      imagen_gestor: '',
      imagen_web: 'https://www.irun.org/esperanza.jpg',
      aviso: 'Sin referencia en el gestor; coincide por nombre con la web'
    }
  ]
};

describe('Informe Ayuntamiento Irun · UI', () => {
  it('página sin secciones ni KPIs de altas y bajas', () => {
    const html = dashboard()._irunPaginaHtml(INFORME);
    assert.doesNotMatch(html, /Altas en la web/i);
    assert.doesNotMatch(html, /Bajas en la web/i);
    assert.doesNotMatch(html, /altas y bajas/i);
    assert.doesNotMatch(html, /ALTA VIEJA|BAJA VIEJA/);
    assert.doesNotMatch(html, /primera revisión/i);
    ['Web municipal', 'Gestor (disponibles)', 'En la web y no en el gestor', 'En el gestor y fuera de la web', 'Referencias a revisar']
      .forEach(k => assert.ok(html.includes(`>${k}<`), `Falta el KPI ${k}`));
    assert.equal((html.match(/class="irun-kpi(?:\s|")/g) || []).length, 5);
  });

  it('referencias a revisar: una miniatura por aviso y textos claros', () => {
    const html = dashboard()._irunPaginaHtml(INFORME);
    const inicio = html.indexOf('<section class="irun-panel is-warn');
    const bloque = html.slice(inicio, html.indexOf('</section>', inicio) + 10);
    assert.equal((bloque.match(/class="irun-card irun-card--aviso"/g) || []).length, 4);
    assert.equal((bloque.match(/<img class="irun-thumb"/g) || []).length, 4);
    assert.doesNotMatch(bloque, /irun-thumbs/);
    assert.match(html, /En el gestor constan varias referencias \(18235 y 18138\) y coincide con la web municipal por la referencia 18138\./);
    assert.match(html, /En el gestor constan varias referencias \(18236 y 18205\) y ninguna aparece en la web municipal\./);
    assert.match(html, /La ficha del gestor no tiene referencia y coincide con la web municipal por nombre \(Ref\. 18661\)\./);
    assert.match(html, /Gestor: 18235 \/ 18138/);
    assert.match(html, /Web: 18138/);
    assert.match(html, /Gestor: sin referencia/);
  });

  it('usa los campos estructurados nuevos del backend y prefiere la imagen del gestor', () => {
    const d = dashboard();
    const inf = {
      status: 'success',
      total_actual: 1,
      total_anterior: 1,
      gestor_total: 1,
      web_sin_gestor: [],
      gestor_sin_web: [],
      avisos_referencia: [
        {
          nombre: 'NIKITO',
          referencia: '',
          referencias_gestor: [],
          web_referencia: '18600',
          motivo: 'sin_referencia',
          coincide_por: 'nombre',
          imagen_gestor: 'https://drive.google.com/file/d/NIKITO/view',
          imagen_web: 'https://www.irun.org/nikito.jpg',
          aviso: 'texto nuevo cualquiera'
        }
      ]
    };
    const html = d._irunPaginaHtml(inf);
    assert.match(html, /La ficha del gestor no tiene referencia y coincide con la web municipal por nombre \(Ref\. 18600\)\./);
    assert.match(html, /https:\/\/drive\.google\.com\/file\/d\/NIKITO\/view/);
    assert.doesNotMatch(html, /nikito\.jpg/);
    assert.equal((html.match(/<img class="irun-thumb"/g) || []).length, 1);
  });

  it('tarjetas de listado: referencia, metadatos normalizados y marcador sin imagen', () => {
    const html = dashboard()._irunListaHtml(INFORME.web_sin_gestor, 'Vacío', 'web');
    assert.equal((html.match(/class="irun-card"/g) || []).length, 2);
    assert.match(html, /Ali/);
    assert.match(html, /Ref\. 18575/);
    assert.match(html, /Perro/);
    assert.match(html, /Mestizo/);
    assert.match(html, /irun-thumb--placeholder/);
    assert.doesNotMatch(html, /web_sin_gestor|18575.*18575/);
  });

  it('modal reutiliza el mismo contenido sin altas ni bajas', () => {
    const html = dashboard()._irunInformeModalHtml(INFORME);
    assert.match(html, /class="irun-report"/);
    assert.doesNotMatch(html, /Altas en la web|Bajas en la web|altas y bajas/i);
    assert.match(html, /Informe del 2026-12-17 13:50:31/);
    assert.equal((html.match(/class="irun-card irun-card--aviso"/g) || []).length, 4);
  });

  it('incluye el botón a la web municipal y ordena Referencias a revisar antes de los listados', () => {
    const d = dashboard();
    const btn = d._irunWebBtnHtml();
    assert.match(btn, /href="https:\/\/www\.irun\.org\/es\/policia-local-y-convivencia\/proteccion-animal\/adopcion-animales"/);
    assert.match(btn, /target="_blank"/);
    assert.match(btn, /rel="noopener noreferrer"/);
    assert.match(btn, /Ver web municipal/);
    const html = d._irunPaginaHtml(INFORME);
    const paneles = html.slice(html.indexOf('<div class="irun-panels">'));
    assert.ok(paneles.indexOf('Referencias a revisar') < paneles.indexOf('En la web y no en el gestor'));
    assert.ok(paneles.indexOf('Referencias a revisar') < paneles.indexOf('En el gestor y fuera de la web'));
  });

  it('explica en un banner por qué difieren la web y el gestor (63 frente a 62)', () => {
    const d = dashboard();
    const inf = Object.assign({}, INFORME, {
      total_actual: 63,
      total_anterior: 63,
      gestor_disponible: true,
      gestor_total: 62,
      gestor_total_global: 80,
      gestor_no_disponibles_en_web: [
        { id: 'max', nombre: 'MAX', referencia: '17961', estado: 'en_adopcion', web_referencia: '17961' }
      ],
      web_sin_gestor: [],
      gestor_sin_web: [],
      avisos_referencia: []
    });
    const html = d._irunPaginaHtml(inf);
    assert.match(html, /class="irun-banner"/);
    assert.match(html, /Por qué no coinciden las cifras/);
    assert.match(html, /La web municipal muestra 63 animales y el gestor 62 disponibles del Ayuntamiento\./);
    assert.match(html, /MAX \(Ref\. 17961\), en adopción/);
    assert.match(html, /sigue en la web municipal, pero en el gestor está en otro estado \(no disponible\)/);
    const modal = d._irunInformeModalHtml(inf);
    assert.match(modal, /class="irun-banner"/);
    assert.match(modal, /MAX \(Ref\. 17961\), en adopción/);
  });

  it('no muestra banner si las cifras coinciden y usa texto genérico en informes antiguos', () => {
    const d = dashboard();
    const igual = Object.assign({}, INFORME, {
      total_actual: 63, gestor_disponible: true, gestor_total: 63,
      web_sin_gestor: [], gestor_sin_web: [], avisos_referencia: []
    });
    assert.doesNotMatch(d._irunPaginaHtml(igual), /class="irun-banner"/);
    const viejo = Object.assign({}, INFORME, {
      total_actual: 63, gestor_disponible: true, gestor_total: 62,
      web_sin_gestor: [], gestor_sin_web: [], avisos_referencia: []
    });
    delete viejo.gestor_no_disponibles_en_web;
    const html = d._irunPaginaHtml(viejo);
    assert.match(html, /class="irun-banner"/);
    assert.match(html, /Puede deberse a fichas de la web que ya están en el gestor en otro estado/);
    assert.match(html, /El contador del gestor solo suma los disponibles/);
  });

  it('sin cruce con el gestor avisa y no inventa paneles', () => {
    const html = dashboard()._irunPaginaHtml({ status: 'success', total_actual: 63, total_anterior: 63, gestor_disponible: false });
    assert.match(html, /No se ha podido leer el listado de animales del gestor/);
    assert.doesNotMatch(html, /irun-panels/);
  });

  it('la página usa el diseño irun-page-view y el modal mantiene irun-report', () => {
    const d = dashboard();
    const pagina = d._irunPaginaHtml(INFORME);
    assert.match(pagina, /^<div class="irun-page-view">/);
    assert.ok(pagina.includes('irun-page-view'));
    const modal = d._irunInformeModalHtml(INFORME);
    assert.match(modal, /class="irun-report"/);
    assert.doesNotMatch(modal, /irun-page-view/);
  });

  it('ofrece Crear ficha en las fichas de la web que no están en el gestor', () => {
    const d = dashboard();
    const html = d._irunPaginaHtml(INFORME);
    assert.match(html, /data-action="irunCrearFichaAnimal" data-arg0="0"/);
    assert.match(html, /data-action="irunCrearFichaAnimal" data-arg0="1"/);
    assert.match(html, /> Crear ficha<\/button>/);
    assert.doesNotMatch(html, /data-action="irunDarDeBajaAnimal"/);
    assert.doesNotMatch(html, /data-action="irunReasignarReferencia"/);
  });

  it('ofrece Dar de baja en los animales del gestor que existen en la lista cargada', () => {
    const d = dashboard();
    const sinLista = d._irunPaginaHtml(INFORME);
    assert.doesNotMatch(sinLista, /data-action="irunDarDeBajaAnimal"/);
    d.animales = [{ id: 'y1', nombre: 'YUKI', referencia: '18473', especie: 'Gato', estado: 'disponible', contrato_ayuntamiento: true }];
    const html = d._irunPaginaHtml(INFORME);
    assert.match(html, /data-action="irunDarDeBajaAnimal" data-arg0="0"/);
    assert.match(html, /> Dar de baja<\/button>/);
  });

  it('ofrece Reasignar referencia solo en avisos que existen en el gestor cargado', () => {
    const d = dashboard();
    assert.doesNotMatch(d._irunPaginaHtml(INFORME), /data-action="irunReasignarReferencia"/);
    d.animales = [
      { id: 'f1', nombre: 'FLEQUI', referencia: '18235/18138', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: true },
      { id: 'n1', nombre: 'NIKITO', referencia: '', especie: 'Perro', estado: 'disponible', contrato_ayuntamiento: true }
    ];
    const html = d._irunPaginaHtml(INFORME);
    assert.equal((html.match(/data-action="irunReasignarReferencia"/g) || []).length, 1);
    assert.match(html, /data-action="irunReasignarReferencia" data-arg0="0"/);
    assert.match(html, /> Reasignar referencia<\/button>/);
    assert.equal(d._irunAnimalDe({ nombre: 'NIKITO (2 años aprox.)', referencia: '' }).id, 'n1');
  });

  it('no pinta como «falta registrar» un animal que ya existe en el gestor en otro estado', () => {
    const d = dashboard();
    d.animales = [
      { id: 'max', nombre: 'MAX', referencia: '17961', contrato_ayuntamiento: true, estado: 'en_adopcion' }
    ];
    const inf = Object.assign({}, INFORME, {
      web_sin_gestor: [
        { nombre: 'MAX', referencia: '17961', tipo: 'Perro', sexo: 'Macho', raza: 'Pastor Belga' },
        { nombre: 'Ali', referencia: '18575', tipo: 'Perro', sexo: 'Macho', raza: 'Mestizo' }
      ]
    });
    const html = d._irunPaginaHtml(inf);
    const inicio = html.indexOf('<section class="irun-panel">');
    const panel = html.slice(inicio, html.indexOf('</section>', inicio) + 10);
    assert.match(panel, />1</);
    assert.match(panel, /Ali/);
    assert.doesNotMatch(panel, /MAX/);
    // El índice del botón de alta sigue apuntando al elemento original del informe.
    assert.match(panel, /data-action="irunCrearFichaAnimal" data-arg0="1"/);
  });

  it('las sugerencias para hoy incluyen las altas, bajas y referencias pendientes', () => {
    const d = dashboard();
    d._rolActual = () => 'admin';
    d.puedeAccederPagina = (p) => p === 'irun';
    d.irunInforme = INFORME;
    const grupos = d._tareasHoy();
    const irun = grupos.find(g => g.id === 'irun');
    assert.ok(irun, 'falta el grupo de Irun');
    assert.equal(irun.total, 7);
    assert.equal(irun.items.length, 7);
    assert.equal(irun.href, '#irun');
    assert.equal(irun.items[0].badge, 'Alta');
    assert.match(irun.items[0].titulo, /Ali/);
    assert.match(irun.items[0].sub, /pendiente de alta/);
    assert.equal(irun.items[0].accion.action, 'goHash');
    assert.equal(irun.items[0].accion.arg0, 'irun');
    assert.equal(irun.items[2].badge, 'Baja');
    assert.match(irun.items[2].titulo, /YUKI/);
    assert.match(irun.items[2].sub, /revisar baja/);
    assert.equal(irun.items[3].badge, 'Revisar');
  });

  it('no añade sugerencia de Irun si el informe falla, no hay cambios o no hay permiso', () => {
    const d = dashboard();
    d._rolActual = () => 'admin';
    d.puedeAccederPagina = (p) => p === 'irun';
    d.irunInforme = { status: 'error' };
    assert.equal(d._tareasHoy().some(g => g.id === 'irun'), false);
    d.irunInforme = { status: 'success', web_sin_gestor: [], gestor_sin_web: [], avisos_referencia: [] };
    assert.equal(d._tareasHoy().some(g => g.id === 'irun'), false);
    d.irunInforme = INFORME;
    d.puedeAccederPagina = () => false;
    assert.equal(d._tareasHoy().some(g => g.id === 'irun'), false);
  });

  it('carga el informe de Irun una sola vez y sin pedir la lista de animales', async () => {
    const d = dashboard();
    d._rolActual = () => 'admin';
    d.puedeAccederPagina = (p) => p === 'irun' || p === 'animales';
    const listasPedidas = [];
    d._ensureListas = async (keys) => { listasPedidas.push(keys); return []; };
    let llamadas = 0;
    const prevApi = global.API;
    global.API = { getIrunAdopciones: async () => { llamadas++; return { data: { informe: INFORME, trigger_instalado: true } }; } };
    try {
      await d._cargarTareasHoy();
      await d._cargarTareasHoy();
      assert.equal(llamadas, 1);
      assert.equal(d.irunInforme.gestor_sin_web.length, 1);
      assert.equal(listasPedidas.length, 0);
    } finally {
      if (prevApi === undefined) delete global.API; else global.API = prevApi;
    }
  });

  it('prepara el alta desde la ficha web: contrato, referencia, especie y sexo', () => {
    const d = dashboard();
    const prefill = d._irunPrefillAnimalDesdeWeb({
      nombre: 'Ali', referencia: '18575', tipo: 'Perro', sexo: 'MACHO', raza: 'Mestizo',
      imagen: 'https://www.irun.org/ali.jpg'
    });
    assert.equal(prefill.nombre, 'Ali');
    assert.equal(prefill.especie, 'Perro');
    assert.equal(prefill.especie_otra, '');
    assert.equal(prefill.sexo, 'Macho');
    assert.equal(prefill.estado, 'disponible');
    assert.equal(prefill.contrato_ayuntamiento, true);
    assert.equal(prefill.referencia, '18575');
    assert.equal(prefill._imagenUrl, 'https://www.irun.org/ali.jpg');

    const otro = d._irunPrefillAnimalDesdeWeb({ nombre: 'Draco', referencia: '9', tipo: 'DRAGÓN', sexo: 'Hembra', raza: '' });
    assert.equal(otro.especie, '__otro__');
    assert.equal(otro.especie_otra, 'DRAGÓN');
    assert.equal(otro.sexo, 'Hembra');
  });

  it('el formulario de alta admite la especie Otro... precargada y pide la imagen de Irun', () => {
    const d = dashboard();
    let html = '';
    d.showFormModal = (_titulo, contenido) => { html = contenido; };
    let imagenPedida = null;
    d._irunCargarImagenFicha = (url, nombre) => { imagenPedida = { url, nombre }; };
    d.showAnimalForm({
      nombre: 'Draco', especie: '__otro__', especie_otra: 'Dragón', raza: 'Mestizo', sexo: 'Macho',
      estado: 'disponible', contrato_ayuntamiento: true, referencia: '19001',
      _imagenUrl: 'https://www.irun.org/draco.jpg'
    });
    assert.match(html, /<option value="__otro__" selected>Otro\.\.\.<\/option>/);
    assert.match(html, /id="an-especie-otra"[^>]*value="Dragón"/);
    assert.match(html, /id="an-especie-otra"[^>]*style="display:block/);
    assert.match(html, /id="an-contrato-ayto"[^>]*checked/);
    assert.match(html, /id="an-referencia"[^>]*value="19001"/);
    assert.match(html, /id="an-foto-irun-estado"/);
    assert.deepEqual(imagenPedida, { url: 'https://www.irun.org/draco.jpg', nombre: 'Draco' });
  });
});
