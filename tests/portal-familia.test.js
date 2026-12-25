/**
 * Portal de familia acogedora / adoptante.
 *
 * - Backend local (`apps-script/PortalFamilia.gs` + rutas en Code.gs): enlace
 *   por caso, datos, contacto, foto de seguimiento y firma del contrato.
 * - Página pública (`src/portal.html`, `src/js/portal.js`, `src/css/portal.css`)
 *   y botón «Portal familia» en las fichas de acogida y adopción.
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RAIZ = path.join(__dirname, '..');
const leer = (rel) => fs.readFileSync(path.join(RAIZ, rel), 'utf8');
const existe = (rel) => fs.existsSync(path.join(RAIZ, rel));

describe('portal de familia: página y enlaces en el panel', () => {
  it('la página pública existe, carga su CSS y su JS y está en el precache', () => {
    assert.ok(existe('src/portal.html'));
    assert.ok(existe('src/js/portal.js'));
    assert.ok(existe('src/css/portal.css'));
    const html = leer('src/portal.html');
    assert.match(html, /href="css\/portal\.css"/);
    assert.match(html, /src="js\/portal\.js"/);
    assert.match(html, /id="portal-app"/);
    assert.match(html, /id="form-contacto"/);
    assert.match(html, /id="form-foto"/);
    assert.match(html, /id="form-firma"/);
    assert.match(html, /id="firma-canvas"/);
    assert.match(html, /Content-Security-Policy/);
    const sw = leer('src/sw.js');
    assert.match(sw, /'\.\/portal\.html'/);
    assert.match(sw, /'\.\/css\/portal\.css'/);
    assert.match(sw, /'\.\/js\/portal\.js'/);
  });

  it('el panel ofrece el enlace en acogidas y adopciones y la API tiene el método', () => {
    const dash = leer('src/js/dashboard.js');
    assert.match(dash, /data-action="enlacePortalFamilia" data-arg0="acogida"/);
    assert.match(dash, /data-action="enlacePortalFamilia" data-arg0="adopcion"/);
    assert.match(dash, /async enlacePortalFamilia\(tipo, id\)/);
    assert.match(dash, /copiarEnlacePortalActual/);
    assert.match(dash, /API\.crearPortalFamilia\(/);
    const api = leer('src/js/api.js');
    assert.match(api, /async crearPortalFamilia\(data\)\s*\{\s*return this\._post\('portal-enlace'/);
    const css = leer('src/css/styles.css');
    assert.match(css, /\.portal-enlace-modal\s*\{/);
    assert.match(css, /\.portal-enlace-campo\s*\{/);
  });

  it('el backend expone las rutas públicas y el enlace autenticado', () => {
    if (!existe('apps-script/Code.gs') || !existe('apps-script/PortalFamilia.gs')) return;
    const code = leer('apps-script/Code.gs');
    assert.match(code, /endpoint === 'portal-datos'/);
    assert.match(code, /endpoint === 'portal-actualizar'/);
    assert.match(code, /endpoint === 'portal-foto'/);
    assert.match(code, /endpoint === 'portal-firmar'/);
    assert.match(code, /case 'portal-enlace':/);
    assert.match(code, /endpoint === 'portal-enlace'/);
    const mod = leer('apps-script/PortalFamilia.gs');
    assert.match(mod, /function portalCrearEnlace\(/);
    assert.match(mod, /function handlePortalDatos\(/);
    assert.match(mod, /function handlePortalActualizar\(/);
    assert.match(mod, /function handlePortalFoto\(/);
    assert.match(mod, /function handlePortalFirma\(/);
    // Las rutas públicas van antes de exigir el token de Firebase.
    const posPublica = code.indexOf("endpoint === 'portal-datos'");
    const posToken = code.indexOf('var token = extractToken(e);');
    assert.ok(posPublica > 0 && posToken > 0 && posPublica < posToken);
  });

  it('portal.js valida contacto, fechas, contrato y textos', () => {
    const h = require(path.join(RAIZ, 'src/js/portal.js'));
    assert.equal(h.portalEmailValido(''), true);
    assert.equal(h.portalEmailValido('ana@example.test'), true);
    assert.equal(h.portalEmailValido('ana@'), false);
    assert.equal(h.portalTelefonoValido('600 11 22 33'), true);
    assert.equal(h.portalTelefonoValido('12'), false);
    const ok = h.portalNormalizarContacto({ email: ' ana@example.test ', telefono: '600-111-222', direccion: 'Calle 1', localidad: 'Irun', codigo_postal: '20300' });
    assert.equal(ok.error, undefined);
    assert.equal(ok.email, 'ana@example.test');
    assert.equal(ok.telefono, '600111222');
    assert.equal(ok.codigo_postal, '20300');
    assert.equal(h.portalNormalizarContacto({ email: 'malo' }).error, 'El email no es válido.');
    assert.equal(h.portalNormalizarContacto({ telefono: '1' }).error, 'El teléfono no es válido.');
    assert.equal(h.portalFechaCorta('2026-12-25T10:00:00Z'), '25/12/2026');
    assert.equal(h.portalFechaCorta(''), '');
    assert.equal(h.portalTipoEtiqueta('acogida'), 'Acogida');
    assert.equal(h.portalTipoEtiqueta('adopcion'), 'Adopción');
    assert.equal(h.portalMetaAnimal({ especie: 'Perro', raza: 'Mestizo', sexo: 'Macho', edad: '3 años' }), 'Perro · Mestizo · Macho · 3 años');
    assert.match(h.portalContratoTexto({ disponible: true }), /listo para firmar/);
    assert.match(h.portalContratoTexto({ firmado: true, fecha: '2026-12-25' }), /firmado el 25\/12\/2026/);
    assert.match(h.portalContratoTexto({}), /aún no ha preparado/);
    assert.equal(h.portalEsc('<b>"x"</b>'), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;');
    assert.equal(h.PORTAL_MAX_FOTO_BYTES, 5 * 1024 * 1024);
  });
});

function cargarPortal(extra) {
  const hojas = {
    Acogidas: [{ id: 'ac1', animal: 'Luna', animal_id: 'a1', familia_id: 'f1', familia: 'Familia Prueba', fase: 'entrega', inicio: '2026-12-01', portal_token: '', portal_expira: '' }],
    Adopciones: [{ id: 'ad1', animal: 'Max', animal_id: 'a2', adoptante: 'Ana Prueba', email: 'ana@example.test', telefono: '600111222', fase: 'Seguimiento', fecha: '2026-11-01', portal_token: '', portal_expira: '' }],
    Familias: [{ id: 'f1', nombre: 'Familia Prueba', email: 'familia@example.test', telefono: '600333444', ubicacion: 'Irun' }],
    Animales: [
      { id: 'a1', nombre: 'Luna', especie: 'Gata', raza: 'Común', sexo: 'Hembra', edad: '2 años', foto_url: 'assets/animales/luna.jpg' },
      { id: 'a2', nombre: 'Max', especie: 'Perro', raza: 'Mestizo' }
    ],
    Contratos: [
      { id: 'c1', tipo: 'adopcion', adopcion_id: 'ad1', estado: 'pendiente_firma', firma_estado: 'pendiente', f1_nombre: 'Ana Prueba', f2_nombre: 'Luis Tutor', f2_rol: 'Tutor', animal: 'Max' },
      { id: 'c2', tipo: 'acogida', acogida_id: 'ac1', estado: '', animal: 'Luna', f1_nombre: 'Familia Prueba' }
    ],
    Seguimientos: [{ id: 's1', adopcion_id: 'ad1', fecha: '2026-12-10', nota: 'Bien', tipo: 'Visita', clase: 'Adaptacion' }]
  };
  const cfg = {};
  Object.keys(hojas).forEach(k => { cfg[k.toLowerCase()] = { sheetName: k }; });
  const archivos = {};
  const ctx = {
    CONFIG: Object.assign({ sheets: cfg, GESTOR_BASE_URL: 'https://panel.example/admin' }, (extra && extra.config) || {}),
    Logger: { log() {} },
    Utilities: {
      formatDate: (d) => d.toISOString().slice(0, 10),
      getUuid: () => 'abcd1234-abcd-1234-abcd-1234abcd1234',
      base64Decode: (b) => Buffer.from(String(b), 'base64'),
      newBlob: (bytes, mime, name) => ({ bytes, mime, name, setName(n) { this.name = n; return this; } })
    },
    Session: { getScriptTimeZone: () => 'UTC' },
    jsonResponse: (body, statusCode) => {
      const out = Object.assign({}, body);
      if (!out.status) out.status = out.error ? 'error' : 'success';
      if (statusCode) out.code = statusCode;
      return { body: out, code: out.code || 200 };
    },
    readSheet: (c) => (hojas[c.sheetName] || []).map(r => Object.assign({}, r)),
    _filaPorId_: (c, id) => {
      const row = (hojas[c.sheetName] || []).find(r => String(r.id) === String(id));
      return row ? Object.assign({}, row) : null;
    },
    updateSheetRow: (c, id, updates) => {
      const row = (hojas[c.sheetName] || []).find(r => String(r.id) === String(id));
      if (!row) return null;
      Object.assign(row, updates);
      return Object.assign({}, row);
    },
    appendToSheet: (c, rec) => {
      (hojas[c.sheetName] = hojas[c.sheetName] || []).push(Object.assign({}, rec));
      return { status: 'success', data: rec };
    },
    registrarAuditoria: () => {},
    _contratoBase64Limpio_: (v) => String(v || '').replace(/^data:[^,]*,/, '').replace(/\s+/g, ''),
    _contratoFormatoReal_: (bytes) => {
      if (!bytes || bytes.length < 4) return '';
      if (bytes[0] === 0x89 && bytes[1] === 0x50) return 'png';
      if (bytes[0] === 0xFF && bytes[1] === 0xD8) return 'jpg';
      return '';
    }
  };
  vm.createContext(ctx);
  vm.runInContext(leer('apps-script/PortalFamilia.gs'), ctx);
  ctx.__hojas = hojas;
  ctx.__archivos = archivos;
  return ctx;
}

describe('portal de familia: backend local', () => {
  it('genera el enlace una vez y lo reutiliza mientras está vigente', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    const r = ctx.portalCrearEnlace({ tipo: 'adopcion', id: 'ad1' }, { email: 'admin@example.test' });
    assert.equal(r.status, 'success');
    assert.match(r.data.enlace, /^https:\/\/panel\.example\/admin\/portal\.html\?token=[a-f0-9]{40}$/);
    assert.equal(r.data.renovado, true);
    const fila = ctx.__hojas.Adopciones[0];
    assert.equal(fila.portal_token, r.data.token);
    assert.match(fila.portal_expira, /^\d{4}-\d{2}-\d{2}$/);
    const r2 = ctx.portalCrearEnlace({ tipo: 'adopcion', id: 'ad1' }, {});
    assert.equal(r2.data.renovado, false);
    assert.equal(r2.data.token, r.data.token);
    assert.equal(r2.data.enlace, r.data.enlace);
    const err = ctx.portalCrearEnlace({ tipo: 'acogida', id: 'no-existe' }, {});
    assert.equal(err.status, 'error');
    assert.equal(ctx.portalCrearEnlace({ tipo: 'otro', id: 'ad1' }, {}).status, 'error');
  });

  it('datos: devuelve animal, familia, contrato y seguimientos; rechaza token inválido o caducado', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    const tk = ctx.portalCrearEnlace({ tipo: 'adopcion', id: 'ad1' }, {}).data.token;
    const res = ctx.handlePortalDatos({ parameter: { token: tk } });
    assert.equal(res.code, 200);
    assert.equal(res.body.status, 'success');
    const d = res.body.data;
    assert.equal(d.tipo, 'adopcion');
    assert.equal(d.caso.animal.nombre, 'Max');
    assert.equal(d.caso.animal.foto, '');
    assert.equal(d.caso.familia.email, 'ana@example.test');
    assert.equal(d.caso.contrato.disponible, true);
    assert.equal(d.caso.contrato.tutor, true);
    assert.equal(d.seguimientos.length, 1);
    assert.equal(d.seguimientos[0].nota, 'Bien');

    assert.equal(ctx.handlePortalDatos({ parameter: { token: 'corto' } }).body.motivo, 'token');
    assert.equal(ctx.handlePortalDatos({ parameter: { token: 'x'.repeat(40) } }).code, 404);
    ctx.__hojas.Adopciones[0].portal_expira = '2020-01-01';
    const cad = ctx.handlePortalDatos({ parameter: { token: tk } });
    assert.equal(cad.code, 410);
    assert.equal(cad.body.motivo, 'expirado');
  });

  it('acogida: usa los datos de la familia y sus seguimientos', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    const tk = ctx.portalCrearEnlace({ tipo: 'acogida', id: 'ac1' }, {}).data.token;
    const d = ctx.handlePortalDatos({ parameter: { token: tk } }).body.data;
    assert.equal(d.tipo, 'acogida');
    assert.equal(d.caso.animal.foto, 'https://panel.example/admin/assets/animales/luna.jpg');
    assert.equal(d.caso.familia.nombre, 'Familia Prueba');
    assert.equal(d.caso.familia.telefono, '600333444');
    assert.equal(d.caso.contrato.disponible, true);
    assert.equal(d.caso.contrato.tutor, false);
    assert.equal(ctx.__hojas.Acogidas[0].portal_token, tk);
  });

  it('actualizar contacto: guarda en la familia (acogida) o en el caso (adopción) y valida', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    const tk = ctx.portalCrearEnlace({ tipo: 'adopcion', id: 'ad1' }, {}).data.token;
    const malo = ctx.handlePortalActualizar({ postData: { contents: JSON.stringify({ token: tk, email: 'malo' }) } });
    assert.equal(malo.code, 400);
    assert.equal(malo.body.motivo, 'email');
    const ok = ctx.handlePortalActualizar({ postData: { contents: JSON.stringify({ token: tk, email: 'nuevo@example.test', telefono: '699 88 77 66', direccion: 'Calle 2', localidad: 'Donostia', codigo_postal: '20001' }) } });
    assert.equal(ok.body.status, 'success');
    assert.equal(ok.body.data.familia.email, 'nuevo@example.test');
    assert.equal(ok.body.data.familia.telefono, '699 88 77 66');
    assert.equal(ctx.__hojas.Adopciones[0].localidad, 'Donostia');

    const tkAco = ctx.portalCrearEnlace({ tipo: 'acogida', id: 'ac1' }, {}).data.token;
    const okAco = ctx.handlePortalActualizar({ postData: { contents: JSON.stringify({ token: tkAco, email: 'fam@example.test', telefono: '611222333' }) } });
    assert.equal(okAco.body.status, 'success');
    assert.equal(ctx.__hojas.Familias[0].email, 'fam@example.test');
    assert.equal(okAco.body.data.familia.email, 'fam@example.test');
  });

  it('foto de seguimiento: valida formato y crea el seguimiento con la foto', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    ctx.DriveApp = {
      Access: { ANYONE_WITH_LINK: 'anyone' },
      Permission: { VIEW: 'view' },
      getRootFolder: () => ({
        getFoldersByName: () => ({ hasNext: () => false }),
        createFolder: () => ({ createFile: (blob) => ({ getId: () => 'DRIVE_FOTO_1', setSharing() {} }) })
      })
    };
    const tk = ctx.portalCrearEnlace({ tipo: 'adopcion', id: 'ad1' }, {}).data.token;
    const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4E, 0x47, 1, 2, 3, 4]).toString('base64');
    const malo = ctx.handlePortalFoto({ postData: { contents: JSON.stringify({ token: tk, archivo_base64: png, mime_type: 'image/gif' }) } });
    assert.equal(malo.code, 415);
    const ok = ctx.handlePortalFoto({ postData: { contents: JSON.stringify({ token: tk, archivo_base64: png, mime_type: 'image/png', comentario: 'Muy bien' }) } });
    assert.equal(ok.body.status, 'success');
    assert.equal(ok.body.data.seguimiento.nota, 'Muy bien');
    assert.match(ok.body.data.seguimiento.foto_url, /DRIVE_FOTO_1/);
    assert.equal(ok.body.data.seguimiento.adopcion_id, 'ad1');
    assert.equal(ok.body.data.seguimiento.clase, 'Adaptacion');
    assert.equal(ctx._portalFotoUrl_('https://drive.google.com/file/d/ABC123xyz/view'), 'https://drive.google.com/thumbnail?id=ABC123xyz&sz=w1200');
    assert.ok(ok.body.data.seguimientos.some(s => s.nota === 'Muy bien'));
    assert.equal(ctx.__hojas.Seguimientos.length, 2);

    const tkAco = ctx.portalCrearEnlace({ tipo: 'acogida', id: 'ac1' }, {}).data.token;
    const fotoAco = ctx.handlePortalFoto({ postData: { contents: JSON.stringify({ token: tkAco, archivo_base64: png, mime_type: 'image/png' }) } });
    assert.equal(fotoAco.body.data.seguimiento.tipo, 'acogida');
    assert.equal(fotoAco.body.data.seguimiento.acogida_id, 'ac1');
  });

  it('firma: exige aceptar, pide tutor si toca y guarda la firma en el contrato', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    const tk = ctx.portalCrearEnlace({ tipo: 'adopcion', id: 'ad1' }, {}).data.token;
    const firma = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4E, 0x47]).toString('base64');
    const post = (body) => ctx.handlePortalFirma({ postData: { contents: JSON.stringify(Object.assign({ token: tk }, body)) } });
    assert.equal(post({ firma, terminos_aceptados: false }).body.motivo, 'terminos');
    assert.equal(post({ firma, terminos_aceptados: true }).body.motivo, 'firma_tutor');
    const sinFirma = post({ firma: 'no-es-una-firma', terminos_aceptados: true });
    assert.equal(sinFirma.body.motivo, 'firma');
    const ok = post({ firma, f2_firma: firma, terminos_aceptados: true });
    assert.equal(ok.body.status, 'success');
    assert.equal(ok.body.data.firmado, true);
    const c = ctx.__hojas.Contratos[0];
    assert.equal(c.estado, 'firmado');
    assert.equal(c.firma_estado, 'firmado');
    assert.equal(c.firma_metodo, 'portal');
    assert.equal(c.f1_firma, firma);
    assert.equal(c.f2_firma, firma);
    assert.equal(c.terminos_aceptados, true);
    assert.equal(ctx.__hojas.Adopciones[0].estado_firma, 'firmado');
    assert.equal(post({ firma, f2_firma: firma, terminos_aceptados: true }).code, 409);
    const datos = ctx.handlePortalDatos({ parameter: { token: tk } }).body.data;
    assert.equal(datos.caso.contrato.firmado, true);
    assert.equal(datos.caso.contrato.disponible, false);
  });

  it('firma: sin contrato preparado responde error claro', () => {
    if (!existe('apps-script/PortalFamilia.gs')) return;
    const ctx = cargarPortal();
    const tk = ctx.portalCrearEnlace({ tipo: 'acogida', id: 'ac1' }, {}).data.token;
    ctx.__hojas.Contratos = [];
    const firma = 'data:image/png;base64,' + Buffer.from([0x89, 0x50]).toString('base64');
    const r = ctx.handlePortalFirma({ postData: { contents: JSON.stringify({ token: tk, firma, terminos_aceptados: true }) } });
    assert.equal(r.body.motivo, 'sin_contrato');
  });
});
