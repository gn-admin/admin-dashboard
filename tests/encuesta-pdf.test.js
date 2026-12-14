/**
 * PDF de una solicitud de encuesta: mismo formato que la pestaña Cuestionarios,
 * con una tarjeta principal de datos personales (sin candidaturas) delante.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');
global.Dashboard = Dashboard;
Dashboard.states = Dashboard.states || {};

const PdfExport = require('../src/js/pdf-export.js');

const row = {
  id: 'r1',
  nombre: 'Ana',
  apellidos: 'Pérez',
  email: 'ana@example.com',
  fecha_creacion: '2026-12-01',
  'Dirección de correo electrónico': 'ana@example.com',
  'Teléfono principal': '600111222',
  'Tipo de Vivienda': 'Piso',
  '¿Tiene terraza?': 'Sí',
  '¿En que lugar dormiría el perro?': ''
};

const html = PdfExport._buildSingleReport(row, { id: 'pre-adopcion-perros', name: 'Pre-adopción perros' }, '', 'Revisar referencias.');

describe('PDF de la ficha de encuesta', () => {
  it('lleva una tarjeta de datos personales sin candidaturas', () => {
    assert.match(html, /<div class="card-title">Datos personales<\/div>/);
    assert.match(html, /Dirección de correo electrónico/);
    assert.doesNotMatch(html, /Candidaturas/);
  });

  it('pinta el cuestionario en una tarjeta con bloques numerados', () => {
    assert.match(html, /<div class="card-title">Cuestionario<\/div>/);
    assert.match(html, /<span class="block-n">1<\/span>/);
    assert.match(html, /Tipo de Vivienda/);
    assert.match(html, /¿Tiene terraza\?/);
  });

  it('los datos personales van antes que el cuestionario', () => {
    assert.ok(html.indexOf('Datos personales') < html.indexOf('Cuestionario'));
  });

  it('marca los campos sin rellenar y añade las notas', () => {
    assert.match(html, /field--missing/);
    assert.match(html, /Sin rellenar/);
    assert.match(html, /Notas del evaluador/);
    assert.match(html, /Revisar referencias\./);
  });
});
