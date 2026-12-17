/**
 * Informe Ayuntamiento Irun · UI de la página y del modal.
 * - No muestra «Altas en la web» ni «Bajas en la web» (ni KPIs ni textos).
 * - «Referencias a revisar» pinta una sola miniatura por aviso y un texto claro.
 * - Los listados usan tarjetas con referencia, imagen o inicial y datos legibles.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const Dashboard = require('../src/js/dashboard.js');

function dashboard() {
  const d = Object.create(Dashboard);
  d._mediaDriveSrc = (v) => v || '';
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
    const bloque = html.slice(html.indexOf('<section class="irun-panel is-warn'));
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

  it('sin cruce con el gestor avisa y no inventa paneles', () => {
    const html = dashboard()._irunPaginaHtml({ status: 'success', total_actual: 63, total_anterior: 63, gestor_disponible: false });
    assert.match(html, /No se ha podido leer el listado de animales del gestor/);
    assert.doesNotMatch(html, /irun-panels/);
  });
});
