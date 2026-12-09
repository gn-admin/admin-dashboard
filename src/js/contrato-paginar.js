/* Paginador del contrato: reparte el documento en hojas A4 para que la vista
   previa y el PDF impreso se lean como el documento real.
   Vive en un fichero aparte (y no en un <script> dentro del HTML) porque la CSP
   de la aplicación bloquea los scripts en línea, también dentro del iframe de
   la vista previa. Se carga desde el HTML del contrato, tanto en el iframe
   como en la ventana de impresión. */
(function () {
  'use strict';
  if (window.__contratoPaginas) return;
  window.__contratoPaginas = true;

  function ajustarEscala() {
    var paginas = [].slice.call(document.querySelectorAll('.sheet-page'));
    if (!paginas.length) return;
    var ancho = document.documentElement.clientWidth;
    var base = paginas[0].offsetWidth || 1;
    // La hoja se reduce lo justo para caber con un margen lateral.
    var escala = Math.min(1, (ancho - 24) / base);
    paginas.forEach(function (p) {
      var wrap = p.parentNode;
      if (!wrap || !wrap.classList || !wrap.classList.contains('sheet-wrap')) {
        wrap = document.createElement('div');
        wrap.className = 'sheet-wrap';
        p.parentNode.insertBefore(wrap, p);
        wrap.appendChild(p);
      }
      p.style.transform = escala < 1 ? 'scale(' + escala + ')' : '';
      p.style.transformOrigin = 'top left';
      p.style.marginLeft = Math.max(0, (ancho - base * escala) / 2) + 'px';
      wrap.style.height = Math.ceil(p.offsetHeight * escala) + 'px';
    });
  }

  function paginar() {
    var body = document.body;
    if (!body || body.getAttribute('data-paginado') === '1') return;
    // En pantallas estrechas la hoja A4 no cabe: se deja el documento fluido,
    // que se lee mejor que una hoja encogida al 40 % o cortada por la derecha.
    if (document.documentElement.clientWidth < 620) return;
    var nodos = [].slice.call(body.children).filter(function (n) { return n.tagName !== 'SCRIPT'; });
    if (!nodos.length) return;
    var pagina = null;

    function nuevaPagina() {
      pagina = document.createElement('div');
      pagina.className = 'sheet-page';
      body.appendChild(pagina);
      return pagina;
    }

    function cabe(el) {
      pagina.appendChild(el);
      var ok = pagina.scrollHeight <= pagina.clientHeight + 1;
      if (!ok) pagina.removeChild(el);
      return ok;
    }

    function cabeGrupo(grupo, hijo) {
      grupo.appendChild(hijo);
      var ok = pagina.scrollHeight <= pagina.clientHeight + 1;
      if (!ok) grupo.removeChild(hijo);
      return ok;
    }

    body.classList.add('paginado');
    nuevaPagina();
    nodos.forEach(function (n) {
      if (n.classList && n.classList.contains('page-break')) {
        if (n.parentNode) n.parentNode.removeChild(n);
        if (pagina.childNodes.length) nuevaPagina();
        return;
      }
      if (cabe(n)) return;
      // Una cláusula larga se parte por párrafos en vez de saltar entera.
      if (n.classList && n.classList.contains('clausula') && n.children.length > 1) {
        var grupo = null;
        [].slice.call(n.children).forEach(function (hijo) {
          if (!grupo || !cabeGrupo(grupo, hijo)) {
            nuevaPagina();
            grupo = document.createElement('div');
            grupo.className = n.className;
            pagina.appendChild(grupo);
            grupo.appendChild(hijo);
          }
        });
        return;
      }
      nuevaPagina();
      pagina.appendChild(n);
    });
    body.setAttribute('data-paginado', '1');
    ajustarEscala();
    window.addEventListener('resize', ajustarEscala);
    // Al imprimir, las hojas vuelven a su tamaño real: el papel ya pagina.
    window.addEventListener('beforeprint', function () {
      [].slice.call(document.querySelectorAll('.sheet-page')).forEach(function (p) {
        p.style.transform = '';
        p.style.marginLeft = '';
        if (p.parentNode && p.parentNode.classList) p.parentNode.style.height = '';
      });
    });
    window.addEventListener('afterprint', ajustarEscala);
  }

  window.__paginarContrato = paginar;
  if (document.readyState === 'complete') paginar();
  else window.addEventListener('load', paginar, { once: true });
})();
