/* Tema manual del panel. Por defecto, claro; solo se guarda una elección
   explícita del usuario. Se carga en el <head> para aplicar el tema antes
   del primer pintado y evitar el destello claro al recargar. */
(function () {
  'use strict';

  // Sin `frame-ancestors` (GitHub Pages no envía cabeceras), el panel sale del
  // iframe; si el padre es de otro origen no se puede y se oculta la vista.
  if (window.top !== window.self) {
    try { window.top.location = window.location.href; }
    catch (e) { document.documentElement.style.display = 'none'; }
  }

  var KEY = 'gn_theme';
  var LIGHT_META = '#0A431E';
  var DARK_META = '#0A110D';

  function normalizar(valor) {
    return valor === 'dark' ? 'dark' : 'light';
  }

  function guardado() {
    try {
      return normalizar(localStorage.getItem(KEY));
    } catch (e) {
      return 'light';
    }
  }

  function pintar(tema, persistir) {
    var dark = normalizar(tema) === 'dark';
    var root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    root.style.colorScheme = dark ? 'dark' : 'light';

    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? DARK_META : LIGHT_META);

    var boton = document.getElementById('theme-toggle');
    if (boton) {
      var etiqueta = dark ? 'Activar modo claro' : 'Activar modo oscuro';
      boton.setAttribute('aria-pressed', dark ? 'true' : 'false');
      boton.setAttribute('title', etiqueta);
      boton.setAttribute('aria-label', etiqueta);
    }

    if (persistir) {
      try { localStorage.setItem(KEY, dark ? 'dark' : 'light'); } catch (e) {}
    }
  }

  function alternar() {
    pintar(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  }

  function iniciar() {
    pintar(guardado(), false);
    var boton = document.getElementById('theme-toggle');
    if (boton && !boton.dataset.themeBound) {
      boton.dataset.themeBound = '1';
      boton.addEventListener('click', alternar);
    }
  }

  pintar(guardado(), false);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

  window.Theme = {
    get actual() { return document.documentElement.getAttribute('data-theme') || 'light'; },
    alternar: alternar,
    aplicar: function (tema) { pintar(tema, true); }
  };
})();
