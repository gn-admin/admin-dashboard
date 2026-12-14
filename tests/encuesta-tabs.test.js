/**
 * Ficha de una solicitud de encuesta: tres pestañas (Datos personales,
 * Cuestionarios y Notas). Las candidaturas viven dentro de Datos personales,
 * con una explicación de qué son.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

if (typeof global.Icons === 'undefined') {
  global.Icons = new Proxy({}, { get: () => '' });
}

function montarFicha() {
  const d = Object.create(Dashboard);
  d._loaded = { candidaturas: true, animales: true, blacklist: true, adopciones: true };
  d.surveys = [{ id: 'pre-adopcion-perros', name: 'Pre-adopción perros' }];
  d.responses = {
    'pre-adopcion-perros': [{
      id: 'r1',
      nombre: 'Ana',
      apellidos: 'Pérez',
      email: 'ana@example.com',
      'Dirección de correo electrónico': 'ana@example.com',
      'Tipo de Vivienda': 'Piso',
      '¿Tiene terraza?': 'Sí',
      'Comentario libre': 'Hola'
    }]
  };
  d.animales = [];
  d.adopciones = [];
  d.acogidas = [];
  d._candidaturasDe = () => [];
  d._blacklistMatch = () => null;
  d._devolucionSolicitud = () => null;
  d._notasDe = () => [];
  d._notasFichaHtml = () => '';
  d._ensureListas = async () => {};
  d._detailVigente = () => false;
  d._esc = Dashboard._esc.bind(d);
  d._fmtFecha = () => '01/12/2026';
  d._estadoCls = () => 'pendiente';
  d._estadoLabel = () => 'Sin revisar';
  d._fichaHeroHtml = (o) => `<div class="hero">${o.actions || ''}</div>`;
  d._fichaNextHtml = () => '';
  d._accionesFichaHtml = Dashboard._accionesFichaHtml.bind(d);
  d.getEstado = () => 'pendiente';
  d._showDetail = (page, title, html) => { d.html = html; };
  return d;
}

async function htmlFicha() {
  const d = montarFicha();
  await d.viewDetail('pre-adopcion-perros', 'r1');
  return d.html || '';
}

describe('ficha de encuesta: pestañas', () => {
  it('tiene solo tres pestañas: Datos personales, Cuestionarios y Notas', async () => {
    const html = await htmlFicha();
    const tabs = html.match(/role="tab"/g) || [];
    assert.equal(tabs.length, 3);
    assert.match(html, /data-arg0="datos"[^>]*>.*?Datos personales/s);
    assert.match(html, /data-arg0="cuestionarios"[^>]*>.*?Cuestionarios/s);
    assert.match(html, /data-arg0="notas"[^>]*>.*?Notas/s);
    assert.doesNotMatch(html, /data-arg0="candidaturas"/);
  });

  it('separa los datos de la persona del cuestionario', async () => {
    const html = await htmlFicha();
    const datos = html.split('data-tab-panel="datos"')[1].split('data-tab-panel="cuestionarios"')[0];
    const cuestionarios = html.split('data-tab-panel="cuestionarios"')[1].split('data-tab-panel="notas"')[0];
    assert.match(datos, /Dirección de correo electrónico/);
    assert.doesNotMatch(datos, /Tipo de Vivienda/);
    assert.match(cuestionarios, /Tipo de Vivienda/);
    assert.match(cuestionarios, /Comentario libre/);
    assert.doesNotMatch(cuestionarios, /Dirección de correo electrónico/);
  });

  it('el cuestionario va en una sola tarjeta con bloques numerados', async () => {
    const html = await htmlFicha();
    const panel = html.split('data-tab-panel="cuestionarios"')[1];
    const bloques = panel.match(/class="encuesta-bloque"/g) || [];
    const numeros = panel.match(/class="encuesta-bloque-num"/g) || [];
    assert.match(panel, /class="ficha-card encuesta-cuestionario"/);
    assert.ok(bloques.length >= 1);
    assert.equal(numeros.length, bloques.length);
    assert.doesNotMatch(panel, /Sin respuestas en este bloque/);
  });

  it('el PDF queda a la vista, fuera del menú «Más»', async () => {
    const html = await htmlFicha();
    const pdf = html.indexOf('data-action="exportSingle"');
    const menu = html.indexOf('class="action-menu"');
    assert.ok(pdf > -1, 'el PDF debe estar en la cabecera');
    assert.ok(menu === -1 || pdf < menu, 'el PDF va antes del menú «Más»');
  });

  it('la ficha de voluntariado sigue pintando sus tarjetas de sección', () => {
    const d = Object.create(Dashboard);
    d._esc = Dashboard._esc.bind(d);
    const secciones = d._buildVoluntarioSolicitudSections({
      id: 'v1', nombre: 'Ana', apellidos: 'Pérez', email: 'ana@example.com', DNI: '12345678Z'
    });
    const html = d._seccionesFichaHtml(secciones);
    assert.match(html, /class="ficha-card"/);
    assert.match(html, /Datos de contacto/);
    assert.match(html, /ana@example\.com/);
  });

  it('las candidaturas están en Datos personales con su explicación', async () => {
    const html = await htmlFicha();
    const datos = html.split('data-tab-panel="datos"')[1].split('data-tab-panel="cuestionarios"')[0];
    assert.match(datos, /<h3>Candidaturas<\/h3>/);
    assert.match(datos, /La candidatura une esta solicitud con el animal que se le asigna/);
    assert.match(datos, /Sin candidaturas/);
  });
});
