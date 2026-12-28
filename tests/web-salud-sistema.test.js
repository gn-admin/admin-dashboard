'use strict';
/**
 * Gestor web · salud del sistema: avisos de estado pendiente
 * (endpoints sin desplegar, deploy fallido, backend desactualizado).
 */
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Web = require('../src/js/web.js');

const crear = extra => Object.assign({}, Web, {
  _soloAnimalesWeb: () => false,
  _deployFallo: null,
  _cuerpoEstado: null,
  _deployEstado: null,
  _saludSistemaAbierta: false
}, extra || {});

describe('Web: salud del sistema', () => {
  it('avisa de los endpoints de despliegue sin desplegar', () => {
    const html = crear({ _deployEstado: null, _cuerpoEstado: null })._saludSistemaHtml();
    assert.match(html, /Salud del sistema/);
    assert.match(html, /Endpoint `web-deploy-estado` sin desplegar/);
    assert.match(html, /Endpoint `web-deploy-cuerpo` sin desplegar/);
    assert.match(html, /2 avisos/);
    assert.doesNotMatch(html, /data-action="regenerarWeb"/);
  });

  it('avisa del deploy fallido guardado en el navegador y escapa el motivo', () => {
    const html = crear({
      _deployEstado: { configurado: true, repo: 'gn-admin/admin-dashboard', ref: 'main', workflow: 'deploy.yml' },
      _cuerpoEstado: { version: '2026-11-15.7', construir_con_saneado: true },
      _deployFallo: { t: Date.now(), motivo: 'Error <script>x</script>', contexto: 'publicar' }
    })._saludSistemaHtml();
    assert.match(html, /Deploy fallido al publicar: Error &lt;script&gt;x&lt;\/script&gt;/);
    assert.match(html, /1 aviso/);
    assert.match(html, /data-action="regenerarWeb"/);
    assert.doesNotMatch(html, /<script>x<\/script>/);
  });

  it('avisa del último deploy fallido que informa el backend', () => {
    const html = crear({
      _deployEstado: {
        configurado: true, repo: 'gn-admin/admin-dashboard', ref: 'main', workflow: 'deploy.yml',
        ultimo_deploy: { conclusion: 'failure', numero: 12, actualizado: '2026-12-27T10:00:00Z', url: 'https://github.com/gn-admin/admin-dashboard/actions/runs/12' }
      },
      _cuerpoEstado: { version: '2026-11-15.7', construir_con_saneado: true }
    })._saludSistemaHtml();
    assert.match(html, /Último deploy fallido \(failure\)/);
    assert.match(html, /run 12/);
    assert.match(html, /1 aviso/);
  });

  it('con deploy correcto y backend al día se resume en «Todo en orden»', () => {
    const html = crear({
      _deployEstado: {
        configurado: true, repo: 'gn-admin/admin-dashboard', ref: 'main', workflow: 'deploy.yml',
        ultimo_deploy: { conclusion: 'success', numero: 13, actualizado: '2026-12-27T11:00:00Z' }
      },
      _cuerpoEstado: { version: '2026-11-15.7', construir_con_saneado: true }
    })._saludSistemaHtml();
    assert.match(html, /Todo en orden/);
    assert.doesNotMatch(html, /is-warn/);
    assert.match(html, /Último deploy correcto/);
    assert.match(html, /versión 2026-11-15\.7/);
  });

  it('avisa si el backend no tiene el saneado o el sello de versión', () => {
    const desactualizado = crear({
      _deployEstado: { configurado: true, repo: 'r', ref: 'main', workflow: 'deploy.yml' },
      _cuerpoEstado: { version: '2026-11-15.7', construir_con_saneado: false }
    })._saludSistemaHtml();
    assert.match(desactualizado, /Backend desactualizado/);
    assert.match(desactualizado, /Falta desplegar `webSanearHtml`/);
    const sinSello = crear({
      _deployEstado: { configurado: true, repo: 'r', ref: 'main', workflow: 'deploy.yml' },
      _cuerpoEstado: { version: null }
    })._saludSistemaHtml();
    assert.match(sinSello, /Backend sin sello de versión/);
  });

  it('oculta el panel para el rol de solo animales', () => {
    assert.equal(crear({ _soloAnimalesWeb: () => true })._saludSistemaHtml(), '');
  });

  it('avisoDeploy registra el fallo local y lo limpia al lanzar bien el deploy', () => {
    const previo = global.localStorage;
    const memoria = new Map();
    global.localStorage = {
      getItem: k => (memoria.has(k) ? memoria.get(k) : null),
      setItem: (k, v) => { memoria.set(k, String(v)); },
      removeItem: k => { memoria.delete(k); }
    };
    try {
      const ctx = crear();
      ctx.avisoDeploy({ data: { deploy: { ok: false, codigo: 403 } } }, 'Publicado en la web');
      assert.equal(ctx._deployFallo.motivo, 'GitHub respondió 403');
      assert.equal(ctx._deployFallo.contexto, 'publicar');
      assert.ok(memoria.has('gn_web_deploy_fallo'));
      ctx.avisoDeploy({ data: { deploy: { ok: true, disparado: true } } }, 'Publicado en la web');
      assert.equal(ctx._deployFallo, null);
      assert.equal(memoria.has('gn_web_deploy_fallo'), false);
    } finally {
      if (previo === undefined) delete global.localStorage;
      else global.localStorage = previo;
    }
  });
});
