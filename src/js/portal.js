/**
 * Portal de familia acogedora / adoptante (página pública con token).
 * Muestra el caso, permite actualizar contacto, enviar fotos de seguimiento y
 * firmar el contrato. Las funciones puras de arriba se prueban en Node.
 */
var PORTAL_MAX_FOTO_BYTES = 5 * 1024 * 1024;

function portalEsc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function portalEmailValido(v) {
  var s = String(v == null ? '' : v).trim();
  return !s || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function portalTelefonoValido(v) {
  var s = String(v == null ? '' : v).trim();
  return !s || s.replace(/[^0-9]/g, '').length >= 6;
}

function portalNormalizarContacto(d) {
  d = d || {};
  var email = String(d.email || '').trim().slice(0, 120);
  var telefono = String(d.telefono || '').trim().replace(/[^0-9+ ]/g, '').slice(0, 30);
  var direccion = String(d.direccion || '').trim().slice(0, 160);
  var localidad = String(d.localidad || '').trim().slice(0, 80);
  var codigo_postal = String(d.codigo_postal || '').trim().replace(/[^0-9A-Za-z -]/g, '').slice(0, 12);
  if (!portalEmailValido(email)) return { error: 'El email no es válido.' };
  if (!portalTelefonoValido(telefono)) return { error: 'El teléfono no es válido.' };
  return { email: email, telefono: telefono, direccion: direccion, localidad: localidad, codigo_postal: codigo_postal };
}

function portalFechaCorta(iso) {
  var m = String(iso == null ? '' : iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '';
  return m[3] + '/' + m[2] + '/' + m[1];
}

function portalContratoTexto(c) {
  c = c || {};
  if (c.firmado) return 'Contrato firmado' + (c.fecha ? ' el ' + portalFechaCorta(c.fecha) : '') + '. ¡Gracias!';
  if (c.disponible) return 'Tu contrato está listo para firmar.';
  return 'La asociación aún no ha preparado el contrato. Te avisará cuando esté listo.';
}

function portalTipoEtiqueta(tipo) {
  return String(tipo || '').toLowerCase() === 'acogida' ? 'Acogida' : 'Adopción';
}

function portalMetaAnimal(a) {
  a = a || {};
  return [a.especie, a.raza, a.sexo, a.edad].filter(Boolean).join(' · ');
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PORTAL_MAX_FOTO_BYTES: PORTAL_MAX_FOTO_BYTES,
    portalEsc: portalEsc,
    portalEmailValido: portalEmailValido,
    portalTelefonoValido: portalTelefonoValido,
    portalNormalizarContacto: portalNormalizarContacto,
    portalFechaCorta: portalFechaCorta,
    portalContratoTexto: portalContratoTexto,
    portalTipoEtiqueta: portalTipoEtiqueta,
    portalMetaAnimal: portalMetaAnimal
  };
}

if (typeof document !== 'undefined' && document.getElementById('portal-app')) {
  (function () {
    'use strict';
    var API_URL = (typeof CONFIG !== 'undefined' && CONFIG.apiUrl) ? CONFIG.apiUrl : '';
    var token = '';
    try { token = new URLSearchParams(location.search).get('token') || ''; } catch (e) { token = ''; }
    var estado = { datos: null, f1: null, f2: null, foto: null };
    var $ = function (id) { return document.getElementById(id); };
    var ESC = portalEsc;

    function mostrar(id, on) {
      var el = $(id);
      if (el) el.hidden = !on;
    }

    function setMsg(id, texto, tipo) {
      var el = $(id);
      if (!el) return;
      el.textContent = texto || '';
      el.className = 'msg' + (tipo ? ' ' + tipo : '');
    }

    function urlCon(endpoint) {
      var sep = API_URL.indexOf('?') === -1 ? '?' : '&';
      return API_URL + sep + 'endpoint=' + encodeURIComponent(endpoint);
    }

    function pedirDatos() {
      return fetch(urlCon('portal-datos') + '&token=' + encodeURIComponent(token), { method: 'GET', cache: 'no-store' })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j || res.j.status === 'error') throw new Error((res.j && res.j.error) || 'No se pudo cargar el portal.');
          return res.j.data || res.j;
        });
    }

    function postPortal(endpoint, payload) {
      var body = Object.assign({ token: token }, payload || {});
      return fetch(urlCon(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok || !res.j || res.j.status === 'error') throw new Error((res.j && res.j.error) || 'No se pudo completar la operación.');
          return res.j.data || res.j;
        });
    }

    function pintarAnimal(caso) {
      var a = caso.animal || {};
      var img = $('animal-foto');
      var inicial = $('animal-inicial');
      if (a.foto && img) {
        img.src = a.foto;
        img.alt = 'Foto de ' + (a.nombre || 'tu animal');
        img.hidden = false;
        if (inicial) inicial.hidden = true;
      } else if (img) {
        img.hidden = true;
        if (inicial) inicial.textContent = String(a.nombre || '?').charAt(0).toUpperCase();
      }
      if ($('caso-tipo')) $('caso-tipo').textContent = portalTipoEtiqueta(caso.tipo);
      if ($('animal-nombre')) $('animal-nombre').textContent = a.nombre || 'Tu animal';
      if ($('animal-meta')) $('animal-meta').textContent = portalMetaAnimal(a);
      var inicio = portalFechaCorta(caso.inicio);
      if ($('caso-resumen')) $('caso-resumen').textContent = inicio ? 'En tu familia desde el ' + inicio : '';
    }

    function pintarContacto(fam) {
      fam = fam || {};
      if ($('familia-saludo')) $('familia-saludo').textContent = fam.nombre ? 'Familia: ' + fam.nombre : '';
      if ($('contacto-email')) $('contacto-email').value = fam.email || '';
      if ($('contacto-telefono')) $('contacto-telefono').value = fam.telefono || '';
      if ($('contacto-direccion')) $('contacto-direccion').value = fam.direccion || '';
      if ($('contacto-localidad')) $('contacto-localidad').value = fam.localidad || '';
      if ($('contacto-cp')) $('contacto-cp').value = fam.codigo_postal || '';
    }

    function pintarSeguimientos(lista) {
      var cont = $('portal-seguimientos');
      if (!cont) return;
      if (!lista || !lista.length) {
        cont.innerHTML = '<p class="vacio">Aún no hay seguimientos. Puedes enviar la primera foto de tu animal.</p>';
        return;
      }
      cont.innerHTML = lista.map(function (s) {
        var fecha = portalFechaCorta(s.fecha) || s.fecha || '';
        var cab = [fecha, s.titulo].filter(Boolean).join(' · ');
        return '<article class="seguimiento">' +
          (s.foto ? '<a class="seguimiento-foto" href="' + ESC(s.foto) + '" target="_blank" rel="noopener noreferrer"><img src="' + ESC(s.foto) + '" alt="Foto de seguimiento" loading="lazy" decoding="async"></a>' : '') +
          '<div class="seguimiento-cuerpo"><span class="seguimiento-fecha">' + ESC(cab) + '</span><p>' + ESC(s.nota || '') + '</p></div>' +
          '</article>';
      }).join('');
    }

    function pintarContrato(contrato) {
      contrato = contrato || {};
      if ($('contrato-estado')) $('contrato-estado').textContent = portalContratoTexto(contrato);
      var form = $('form-firma');
      var hecho = $('contrato-hecho');
      if (contrato.disponible && !contrato.firmado) {
        if (form) form.hidden = false;
        if (hecho) hecho.hidden = true;
        mostrar('tutor-bloque', !!contrato.tutor);
      } else {
        if (form) form.hidden = true;
        if (hecho) {
          hecho.hidden = !contrato.firmado;
          hecho.textContent = contrato.firmado ? 'Contrato firmado. Gracias, guardaremos tu firma con el resto del expediente.' : '';
        }
      }
    }

    function pintar(d) {
      estado.datos = d;
      pintarAnimal(Object.assign({ tipo: d.tipo }, d.caso || {}));
      pintarContacto((d.caso && d.caso.familia) || {});
      pintarSeguimientos(d.seguimientos || []);
      pintarContrato((d.caso && d.caso.contrato) || {});
      mostrar('portal-cargando', false);
      mostrar('portal-error', false);
      mostrar('portal-contenido', true);
    }

    function crearPad(canvas) {
      var ctx = canvas.getContext('2d');
      var dibujado = false;
      var pintando = false;
      var ultimo = null;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1b2a22';
      function pos(ev) {
        var r = canvas.getBoundingClientRect();
        return {
          x: (ev.clientX - r.left) * (canvas.width / (r.width || 1)),
          y: (ev.clientY - r.top) * (canvas.height / (r.height || 1))
        };
      }
      function inicio(ev) {
        ev.preventDefault();
        pintando = true;
        ultimo = pos(ev);
        try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
      }
      function mover(ev) {
        if (!pintando) return;
        ev.preventDefault();
        var p = pos(ev);
        ctx.beginPath();
        ctx.moveTo(ultimo.x, ultimo.y);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ultimo = p;
        dibujado = true;
        if (canvas.parentNode && canvas.parentNode.parentNode) canvas.parentNode.parentNode.classList.remove('is-empty');
      }
      function fin() { pintando = false; }
      canvas.addEventListener('pointerdown', inicio);
      canvas.addEventListener('pointermove', mover);
      canvas.addEventListener('pointerup', fin);
      canvas.addEventListener('pointercancel', fin);
      canvas.addEventListener('pointerleave', fin);
      return {
        limpiar: function () {
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          dibujado = false;
          if (canvas.parentNode && canvas.parentNode.parentNode) canvas.parentNode.parentNode.classList.add('is-empty');
        },
        dataUrl: function () { return dibujado ? canvas.toDataURL('image/png') : ''; }
      };
    }

    function leerArchivo(file) {
      return new Promise(function (resolve, reject) {
        var lector = new FileReader();
        lector.onload = function () { resolve(String(lector.result || '')); };
        lector.onerror = function () { reject(new Error('No se pudo leer la foto.')); };
        lector.readAsDataURL(file);
      });
    }

    function init() {
      var formContacto = $('form-contacto');
      if (formContacto) {
        formContacto.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var datos = portalNormalizarContacto({
            email: $('contacto-email') ? $('contacto-email').value : '',
            telefono: $('contacto-telefono') ? $('contacto-telefono').value : '',
            direccion: $('contacto-direccion') ? $('contacto-direccion').value : '',
            localidad: $('contacto-localidad') ? $('contacto-localidad').value : '',
            codigo_postal: $('contacto-cp') ? $('contacto-cp').value : ''
          });
          if (datos.error) { setMsg('contacto-msg', datos.error, 'error'); return; }
          var btn = $('btn-guardar-contacto');
          if (btn) btn.disabled = true;
          setMsg('contacto-msg', 'Guardando…', '');
          postPortal('portal-actualizar', datos).then(function (res) {
            if (estado.datos && estado.datos.caso) estado.datos.caso.familia = res.familia || datos;
            pintarContacto(res.familia || datos);
            setMsg('contacto-msg', res.guardado === false ? 'No se guardaron los cambios.' : 'Datos guardados. ¡Gracias!', res.guardado === false ? 'error' : 'ok');
          }).catch(function (err) {
            setMsg('contacto-msg', (err && err.message) || 'No se pudieron guardar los datos.', 'error');
          }).then(function () { if (btn) btn.disabled = false; });
        });
      }

      var inputFoto = $('foto-archivo');
      if (inputFoto) {
        inputFoto.addEventListener('change', function () {
          var file = inputFoto.files && inputFoto.files[0];
          estado.foto = null;
          mostrar('foto-preview-caja', false);
          if (!file) return;
          if (!/^image\/(jpeg|png|webp)$/.test(String(file.type || '').toLowerCase())) {
            setMsg('foto-msg', 'Formato no válido: usa JPG, PNG o WebP.', 'error');
            inputFoto.value = '';
            return;
          }
          if (file.size > PORTAL_MAX_FOTO_BYTES) {
            setMsg('foto-msg', 'La foto supera los 5 MB permitidos.', 'error');
            inputFoto.value = '';
            return;
          }
          leerArchivo(file).then(function (dataUrl) {
            estado.foto = { base64: dataUrl, mime: file.type, nombre: file.name || 'foto' };
            var prev = $('foto-preview');
            if (prev) { prev.src = dataUrl; mostrar('foto-preview-caja', true); }
            setMsg('foto-msg', '', '');
          }).catch(function (err) { setMsg('foto-msg', (err && err.message) || 'No se pudo leer la foto.', 'error'); });
        });
      }

      var formFoto = $('form-foto');
      if (formFoto) {
        formFoto.addEventListener('submit', function (ev) {
          ev.preventDefault();
          if (!estado.foto) { setMsg('foto-msg', 'Elige una foto primero.', 'error'); return; }
          var btn = $('btn-enviar-foto');
          if (btn) btn.disabled = true;
          setMsg('foto-msg', 'Enviando foto…', '');
          postPortal('portal-foto', {
            archivo_base64: estado.foto.base64,
            mime_type: estado.foto.mime,
            comentario: $('foto-comentario') ? $('foto-comentario').value : ''
          }).then(function (res) {
            var lista = res.seguimientos || (res.seguimiento ? [res.seguimiento] : []);
            if (estado.datos) estado.datos.seguimientos = lista;
            pintarSeguimientos(lista);
            estado.foto = null;
            if (inputFoto) inputFoto.value = '';
            if ($('foto-comentario')) $('foto-comentario').value = '';
            mostrar('foto-preview-caja', false);
            setMsg('foto-msg', res.mensaje || 'Foto recibida. ¡Gracias!', 'ok');
          }).catch(function (err) {
            setMsg('foto-msg', (err && err.message) || 'No se pudo enviar la foto.', 'error');
          }).then(function () { if (btn) btn.disabled = false; });
        });
      }

      var canvas1 = $('firma-canvas');
      var canvas2 = $('f2-canvas');
      if (canvas1) estado.f1 = crearPad(canvas1);
      if (canvas2) estado.f2 = crearPad(canvas2);
      var btnLimpiar = $('btn-limpiar');
      if (btnLimpiar) btnLimpiar.addEventListener('click', function () { if (estado.f1) estado.f1.limpiar(); });
      var btnLimpiar2 = $('btn-limpiar-tutor');
      if (btnLimpiar2) btnLimpiar2.addEventListener('click', function () { if (estado.f2) estado.f2.limpiar(); });

      var btnFirmar = $('btn-firmar');
      if (btnFirmar) {
        btnFirmar.addEventListener('click', function () {
          var contrato = (estado.datos && estado.datos.caso && estado.datos.caso.contrato) || {};
          var f1 = estado.f1 ? estado.f1.dataUrl() : '';
          if (!f1) { setMsg('firma-error', 'Firma en el recuadro antes de enviar.', 'error'); return; }
          var f2 = '';
          if (contrato.tutor) {
            f2 = estado.f2 ? estado.f2.dataUrl() : '';
            if (!f2) { setMsg('firma-error', 'Falta la firma del segundo tutor.', 'error'); return; }
          }
          if (!($('firma-acepto') && $('firma-acepto').checked)) {
            setMsg('firma-error', 'Marca la casilla para aceptar las condiciones del contrato.', 'error');
            return;
          }
          setMsg('firma-error', '', '');
          btnFirmar.disabled = true;
          postPortal('portal-firmar', { firma: f1, f2_firma: f2, terminos_aceptados: true }).then(function (res) {
            var nuevo = Object.assign({}, contrato, { disponible: false, firmado: true, fecha: res.fecha || '' });
            if (estado.datos && estado.datos.caso) estado.datos.caso.contrato = nuevo;
            pintarContrato(nuevo);
          }).catch(function (err) {
            setMsg('firma-error', (err && err.message) || 'No se pudo firmar el contrato.', 'error');
          }).then(function () { btnFirmar.disabled = false; });
        });
      }
    }

    init();
    if (!API_URL || !token) {
      mostrar('portal-cargando', false);
      mostrar('portal-error', true);
      if ($('portal-error-texto')) $('portal-error-texto').textContent = 'El enlace no incluye un token válido.';
      return;
    }
    pedirDatos().then(pintar).catch(function (err) {
      mostrar('portal-cargando', false);
      mostrar('portal-error', true);
      if ($('portal-error-texto')) $('portal-error-texto').textContent = (err && err.message) || 'No se pudo cargar el portal.';
    });
  })();
}
