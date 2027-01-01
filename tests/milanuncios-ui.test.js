/**
 * Informe Milanuncios · UI de la página, tarjetas y precarga del alta.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const RAIZ = path.join(__dirname, '..');
const leer = (p) => fs.readFileSync(path.join(RAIZ, p), 'utf8');
const Dashboard = require('../src/js/dashboard.js');

function dashboard() {
  const d = Object.create(Dashboard);
  d._mediaDriveSrc = (v) => v || '';
  d.animales = [];
  d.puedeEditar = () => true;
  d._rolActual = () => 'admin';
  return d;
}

const INFORME = {
  status: 'success',
  generado_en: '2026-12-19 10:00:00',
  total_actual: 2,
  total_anterior: 1,
  primera_ejecucion: false,
  gestor_disponible: true,
  gestor_total: 2,
  gestor_total_global: 3,
  nuevos_casos: [
    {
      id: '620076879',
      nombre: 'Zeus y Hera',
      titulo: 'Zeus y Hera perretes en adopcion',
      descripcion: 'Zeus y Hera 5 años. Preciosos perros mezcla podenco con Teckel en adopcion.',
      imagen: 'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/zeus-1',
      galeria: [
        'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/zeus-1',
        'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/zeus-2',
        'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/zeus-3'
      ],
      url: 'https://www.milanuncios.com/adopciones/zeus-y-hera-perretes-en-adopcion-620076879.htm',
      ciudad: 'Irún',
      provincia: 'Gipuzkoa',
      publicado: '2026-10-16',
      especie: 'Perro',
      sexo: 'Macho',
      edad: '5 años',
      tamano: 'Mediano',
      urgente: false
    }
  ],
  posibles_bajas: [
    {
      id: 'a2',
      nombre: 'Viejo',
      estado: 'disponible',
      tipo: 'Perro',
      sexo: 'Macho',
      raza: 'Mestizo',
      origen_id: '111',
      origen_url: 'https://www.milanuncios.com/adopciones/viejo-111.htm',
      imagen: 'https://drive.google.com/file/d/VIEJO/view'
    }
  ],
  anuncios_no_activos: [
    {
      id: 'a3',
      nombre: 'Adoptado',
      estado: 'adoptado',
      anuncio_id: '222',
      anuncio_titulo: 'Adoptado en adopcion',
      anuncio_url: 'https://www.milanuncios.com/adopciones/adoptado-222.htm',
      anuncio_imagen: 'https://images.milanuncios.com/api/v1/ma-ad-media-pro/images/adoptado-1'
    }
  ]
};

describe('Informe Milanuncios · UI', () => {
  it('página con KPIs y paneles compartidos, nuevos casos, posibles bajas y avisos', () => {
    const html = dashboard()._milanPaginaHtml(INFORME);
    assert.match(html, /^<div class="milan-page-view">/);
    ['Anuncios Milanuncios', 'Fichas Milanuncios activas', 'Nuevos casos', 'Posibles bajas', 'Anuncios de fichas no activas']
      .forEach(k => assert.ok(html.includes(`>${k}<`), `Falta el KPI ${k}`));
    assert.match(html, /class="stats-grid screen-stats milan-kpis"/);
    assert.equal((html.match(/class="stat-card screen-stat(?:\s|")/g) || []).length, 5);
    assert.match(html, /class="alert-item info milan-meta" role="note"/);
    assert.equal((html.match(/<section class="card milan-panel/g) || []).length, 3);
    assert.equal((html.match(/class="card-header milan-panel-head"/g) || []).length, 3);
    assert.equal((html.match(/class="card-body"/g) || []).length, 3);
    assert.equal((html.match(/class="screen-pill is-warn"><b>1<\/b><\/span>/g) || []).length, 3);
    assert.equal((html.match(/class="card milan-card"/g) || []).length, 3);
    assert.doesNotMatch(html, /class="milan-kpi(?:\s|")/);
    assert.doesNotMatch(html, /class="milan-(?:panel-count|panel-title|page-card|card)(?:\s|")/);
    assert.match(html, /Informe del 2026-12-19 10:00:00/);
    assert.match(html, /Nuevos casos/);
    assert.match(html, /Posibles bajas/);
    assert.match(html, /Anuncios de fichas no activas/);
  });

  it('tarjeta de nuevo caso con descripción, galería, botón Crear ficha y enlace al anuncio', () => {
    const html = dashboard()._milanPaginaHtml(INFORME);
    assert.match(html, /Zeus y Hera/);
    assert.match(html, /Preciosos perros mezcla podenco con Teckel/);
    assert.match(html, /class="milan-gallery"/);
    assert.match(html, /zeus-2\?rule=detail_640x480/);
    assert.match(html, /data-action="milanCrearFichaAnimal" data-arg0="0"/);
    assert.match(html, /> Crear ficha<\/button>/);
    assert.match(html, /href="https:\/\/www\.milanuncios\.com\/adopciones\/zeus-y-hera-perretes-en-adopcion-620076879\.htm"/);
    assert.match(html, /Ver anuncio/);
  });

  it('ofrece Dar de baja en posibles bajas solo si el animal está cargado en el gestor', () => {
    const d = dashboard();
    assert.doesNotMatch(d._milanPaginaHtml(INFORME), /data-action="milanDarDeBajaAnimal"/);
    d.animales = [{ id: 'a2', nombre: 'Viejo', estado: 'disponible', origen: 'milanuncios', origen_id: '111' }];
    const html = d._milanPaginaHtml(INFORME);
    assert.match(html, /data-action="milanDarDeBajaAnimal" data-arg0="0"/);
    assert.match(html, /> Dar de baja<\/button>/);
    assert.match(html, /https:\/\/drive\.google\.com\/file\/d\/VIEJO\/view/);
  });

  it('avisa de anuncios que siguen publicados con la ficha ya no activa', () => {
    const html = dashboard()._milanPaginaHtml(INFORME);
    assert.match(html, /sigue publicado, pero la ficha está en estado adoptado/);
    assert.match(html, /Anuncio 222/);
  });

  it('no muestra paneles si no se pudo leer el gestor', () => {
    const html = dashboard()._milanPaginaHtml({ status: 'success', total_actual: 2, total_anterior: 1, gestor_disponible: false });
    assert.match(html, /No se ha podido leer el listado de animales del gestor/);
    assert.doesNotMatch(html, /milan-panels/);
  });

  it('modal reutiliza el contenido con milan-report y sin milan-page-view', () => {
    const html = dashboard()._milanInformeModalHtml(INFORME);
    assert.match(html, /class="milan-report"/);
    assert.doesNotMatch(html, /milan-page-view/);
    assert.match(html, /class="card milan-panel/);
    assert.match(html, /class="card-header milan-panel-head"/);
    assert.match(html, /class="card milan-card"/);
    assert.match(html, /Zeus y Hera/);
  });

  it('incluye el botón a la tienda de Milanuncios', () => {
    const btn = dashboard()._milanWebBtnHtml();
    assert.match(btn, /href="https:\/\/www\.milanuncios\.com\/tiendas-profesionales\/grupo-nebak-128461"/);
    assert.match(btn, /target="_blank"/);
    assert.match(btn, /rel="noopener noreferrer"/);
    assert.match(btn, /Ver tienda en Milanuncios/);
  });

  it('prepara el alta desde un anuncio: origen, descripción, galería y foto', () => {
    const d = dashboard();
    const prefill = d._milanPrefillAnimalDesdeAnuncio(INFORME.nuevos_casos[0]);
    assert.equal(prefill.nombre, 'Zeus y Hera');
    assert.equal(prefill.especie, 'Perro');
    assert.equal(prefill.sexo, 'Macho');
    assert.equal(prefill.edad, '5 años');
    assert.equal(prefill.tamano, 'Mediano');
    assert.match(prefill.descripcion, /Preciosos perros/);
    assert.equal(prefill.estado, 'disponible');
    assert.equal(prefill.origen, 'milanuncios');
    assert.equal(prefill.origen_id, '620076879');
    assert.equal(prefill.origen_url, 'https://www.milanuncios.com/adopciones/zeus-y-hera-perretes-en-adopcion-620076879.htm');
    assert.deepEqual(prefill._galeria, INFORME.nuevos_casos[0].galeria);
    assert.equal(prefill._imagenUrl, INFORME.nuevos_casos[0].imagen);
    assert.equal(prefill._imagenOrigen, 'milanuncios');

    const otro = d._milanPrefillAnimalDesdeAnuncio({ nombre: 'Draco', especie: 'DRAGÓN', sexo: 'Hembra' });
    assert.equal(otro.especie, '__otro__');
    assert.equal(otro.especie_otra, 'DRAGÓN');
    assert.equal(otro.sexo, 'Hembra');
  });

  it('el formulario de alta guarda origen y galería ocultos y pide la imagen de Milanuncios', () => {
    const d = dashboard();
    let html = '';
    d.showFormModal = (_titulo, contenido) => { html = contenido; };
    let imagenPedida = null;
    d._milanCargarImagenFicha = (url, nombre) => { imagenPedida = { url, nombre }; };
    d._irunCargarImagenFicha = () => { throw new Error('no debe usarse la descarga de Irun'); };
    d.showAnimalForm({
      nombre: 'Zeus y Hera', especie: 'Perro', raza: '', sexo: 'Macho', edad: '5 años', tamano: 'Mediano',
      descripcion: 'Preciosos perros', estado: 'disponible', origen: 'milanuncios',
      origen_id: '620076879', origen_url: 'https://www.milanuncios.com/adopciones/zeus-620076879.htm',
      _galeria: ['https://images.milanuncios.com/a', 'https://images.milanuncios.com/b'],
      _imagenUrl: 'https://images.milanuncios.com/a', _imagenOrigen: 'milanuncios'
    });
    assert.match(html, /id="an-origen" value="milanuncios"/);
    assert.match(html, /id="an-origen-id" value="620076879"/);
    assert.match(html, /id="an-origen-url" value="https:\/\/www\.milanuncios\.com\/adopciones\/zeus-620076879\.htm"/);
    assert.match(html, /id="an-galeria-json"/);
    assert.deepEqual(imagenPedida, { url: 'https://images.milanuncios.com/a', nombre: 'Zeus y Hera' });
  });

  it('ruta, menú, título, API, coordinador y caché versionada', () => {
    const html = leer('src/index.html');
    assert.match(html, /data-page="milanuncios"[^>]*href="#milanuncios"/);
    assert.match(html, /id="page-milanuncios"/);
    assert.match(leer('src/js/app.js'), /milanuncios:\s*'Milanuncios'/);
    assert.match(leer('src/js/dashboard.js'), /milanuncios:\s*\(\)\s*=>\s*this\.renderMilanuncios\(el\)/);
    const m = leer('src/js/dashboard.js').match(/coordinador:\s*\[([^\]]*)\]/);
    assert.ok(m && /['"]milanuncios['"]/.test(m[1]), 'coordinador debe incluir milanuncios');
    assert.match(leer('src/js/api.js'), /getMilanunciosInforme\(\)\s*\{\s*return this\._get\('milanuncios-informe'\)/);
    assert.match(leer('src/js/api.js'), /revisarMilanuncios\(\)\s*\{\s*return this\._post\('milanuncios-revisar'/);
    assert.match(leer('src/sw.js'), /const CACHE_NAME = 'gn-encuestas-v1126';/);
    // El backend local no se versiona: en CI solo se comprueba si existe.
    const rutaCode = path.join(RAIZ, 'apps-script', 'Code.gs');
    if (fs.existsSync(rutaCode)) {
      const code = fs.readFileSync(rutaCode, 'utf8');
      assert.match(code, /case 'milanuncios-informe':/);
      assert.match(code, /case 'milanuncios-revisar':/);
      assert.match(code, /case 'milanuncios-imagen':/);
    }
  });
});
