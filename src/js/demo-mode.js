/**
 * Modo demo del gestor.
 *
 * Se activa con `?demo=1` y se recuerda en la pestaña. Sustituye únicamente
 * la API de Voluntariado por datos ficticios; el resto del gestor sigue
 * usando el backend real y el usuario debe haber iniciado sesión.
 *
 * No es un modo de producción: el aviso y el botón «Salir» están siempre
 * visibles, y nada de lo que se haga se guarda.
 */
(function () {
  'use strict';

  var CLAVE = 'gn_modo_demo';
  var activo = false;
  try {
    var params = new URLSearchParams(location.search);
    var pedido = params.get('demo');
    if (pedido === '1') sessionStorage.setItem(CLAVE, '1');
    else if (pedido === '0') sessionStorage.removeItem(CLAVE);
    activo = sessionStorage.getItem(CLAVE) === '1';
  } catch (e) { activo = false; }

  if (!activo) {
    // TEMPORAL: el backend de Voluntariado aún no está desplegado. Hasta que
    // lo esté, la sección solo se abre con `?demo=1`; el resto del gestor no
    // cambia. Al desplegar el backend, quitar este bloque y la regla CSS
    // `html.voluntariado-solo-demo`.
    try {
      document.documentElement.classList.add('voluntariado-solo-demo');
      if (location.hash === '#voluntarios') location.hash = 'dashboard';
      window.addEventListener('hashchange', function () {
        if (location.hash === '#voluntarios') location.hash = 'dashboard';
      });
    } catch (e) {}
    window.DemoMode = { activo: function () { return false; }, salir: function () {} };
    return;
  }

  var fake = (window.VoluntariosDemo && window.VoluntariosDemo.crearApi)
    ? window.VoluntariosDemo.crearApi()
    : null;
  var api = (typeof API !== 'undefined') ? API : window.API;
  var metodos = [
    'getVoluntarios', 'createVoluntario', 'updateVoluntario', 'deleteVoluntario',
    'aprobarVoluntario', 'validarCursoVoluntario', 'validarCompromisoVoluntario',
    'solicitarDocumentoVoluntario', 'sincronizarForm1Voluntarios', 'confirmarVoluntario', 'rechazarVoluntario', 'bajaVoluntario',
    'getDocumentoArchivo'
  ];
  if (fake && api) {
    metodos.forEach(function (m) {
      if (typeof fake[m] === 'function') api[m] = fake[m];
    });
  }

  function salir() {
    try { sessionStorage.removeItem(CLAVE); } catch (e) {}
    try {
      var url = new URL(location.href);
      url.searchParams.delete('demo');
      location.replace(url.pathname + url.search + url.hash);
    } catch (e) {
      location.href = 'index.html';
    }
  }

  function irAVoluntariado() {
    location.hash = 'voluntarios';
  }

  function pintarBanner() {
    if (!document.body || document.getElementById('demo-mode-banner')) return;
    var b = document.createElement('div');
    b.id = 'demo-mode-banner';
    b.className = 'demo-mode-banner';
    b.setAttribute('role', 'status');

    var texto = document.createElement('span');
    texto.innerHTML = '<b>Modo demo</b> · Voluntariado con datos ficticios; no se guarda nada';
    b.appendChild(texto);

    var ir = document.createElement('button');
    ir.type = 'button';
    ir.textContent = 'Voluntariado';
    ir.addEventListener('click', irAVoluntariado);
    b.appendChild(ir);

    var salirBtn = document.createElement('button');
    salirBtn.type = 'button';
    salirBtn.textContent = 'Salir';
    salirBtn.addEventListener('click', salir);
    b.appendChild(salirBtn);

    document.body.appendChild(b);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pintarBanner);
  else pintarBanner();

  // Al entrar por primera vez, abrir directamente la sección de ejemplo.
  if (!location.hash) {
    try { location.hash = 'voluntarios'; } catch (e) {}
  }

  window.DemoMode = { activo: function () { return true; }, salir: salir };
})();
