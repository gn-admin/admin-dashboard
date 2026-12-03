/**
 * Datos de ejemplo de Voluntariado (solo demo).
 *
 * No hay datos reales: nombres, emails, DNI y documentos son ficticios.
 * Lo usan la página `demo-voluntarios.html` y el modo demo del gestor
 * (`demo-mode.js`, activado con `?demo=1`). Cada llamada a `crearApi()`
 * tiene su propio almacén en memoria.
 */
(function (root) {
  'use strict';

  function fila(extra) {
    return Object.assign({
      id: '', nombre: '', email: '', telefono: '', estado: 'SOLICITUD',
      seccion_asignada: '', area_actividad: '', fecha_solicitud: '2026-11-20',
      fecha_alta: '', fecha_baja: '', notas: '', dni_nie: '', fecha_nacimiento: '',
      direccion_postal: '', descripcion_actividades: '', disponibilidad_horaria: '',
      token_alta: '', token_expira_en: '', formacion_aceptada_at: '', version_formacion: '',
      compromiso_aceptado_at: '', ip_aceptacion: '', user_agent_aceptacion: '',
      url_doc_formacion_firmado: '', file_id_doc_formacion: '',
      url_doc_compromiso_firmado: '', file_id_doc_compromiso: '',
      webhook_recibido_at: '', webhook_payload_hash: '', form1_response_id: '', form2_response_id: '',
      creado_en: '2026-11-20T10:00:00.000Z', actualizado_en: '2026-11-20T10:00:00.000Z'
    }, extra);
  }

  function crearFichas() {
    return [
      fila({
        id: 'demo-solicitud-1', nombre: 'Lucía Ejemplo', email: 'lucia.ejemplo@example.com', telefono: '600 111 222',
        estado: 'SOLICITUD', seccion_asignada: 'Perros', area_actividad: 'Paseos',
        fecha_solicitud: '2026-11-28', dni_nie: '12345678Z', fecha_nacimiento: '1994-04-12',
        disponibilidad_horaria: 'Tardes de lunes a jueves',
        descripcion_actividades: 'Me gustaría ayudar con paseos y acompañar en eventos de captación.',
        notas: 'Llega recomendada por una socia.'
      }),
      fila({
        id: 'demo-solicitud-2', nombre: 'Marco Muestra', email: 'marco.muestra@example.com', telefono: '600 333 444',
        estado: 'SOLICITUD', seccion_asignada: 'Eventos', area_actividad: 'Captación',
        fecha_solicitud: '2026-11-30', disponibilidad_horaria: 'Fines de semana',
        descripcion_actividades: 'Experiencia en montaje de mesas y redes sociales.',
        notas: 'Falta el DNI: pedirlo antes de aprobar.'
      }),
      fila({
        id: 'demo-doc-1', nombre: 'Elena Prueba', email: 'elena.prueba@example.com', telefono: '600 555 666',
        estado: 'PENDIENTE_DOCUMENTACION', seccion_asignada: 'Gatos', area_actividad: 'Socialización',
        fecha_solicitud: '2026-11-24', dni_nie: '87654321X', fecha_nacimiento: '1988-09-03',
        token_alta: 'demo-token-elena', token_expira_en: '2026-12-18T23:59:59.000Z',
        version_formacion: 'v2026.1', disponibilidad_horaria: 'Mañanas',
        descripcion_actividades: 'Socialización de gatos y apoyo en colonias.',
        form1_response_id: 'form1-demo-3', notas: 'Enlace enviado el 24/11.'
      }),
      fila({
        id: 'demo-doc-2', nombre: 'Iván Demo', email: 'ivan.demo@example.com', telefono: '600 777 888',
        estado: 'PENDIENTE_DOCUMENTACION', seccion_asignada: 'Transporte', area_actividad: 'Traslados',
        fecha_solicitud: '2026-11-26', dni_nie: '11111111H', fecha_nacimiento: '1979-02-20',
        token_alta: 'demo-token-ivan', token_expira_en: '2026-12-05T23:59:59.000Z',
        version_formacion: 'v2026.1', disponibilidad_horaria: 'Flexible',
        descripcion_actividades: 'Traslados a veterinario y recogidas.',
        notas: 'El enlace caduca pronto.'
      }),
      fila({
        id: 'demo-revision-1', nombre: 'Sara Ejemplo', email: 'sara.ejemplo@example.com', telefono: '600 999 000',
        estado: 'PENDIENTE_REVISION_FINAL', seccion_asignada: 'Perros', area_actividad: 'Paseos',
        fecha_solicitud: '2026-11-18', dni_nie: '22222222J', fecha_nacimiento: '1991-07-08',
        direccion_postal: 'Calle Ejemplo 12, 3.º B', disponibilidad_horaria: 'Tardes',
        descripcion_actividades: 'Paseos y acompañamiento a adopciones.',
        token_alta: 'demo-token-sara', token_expira_en: '2026-12-20T23:59:59.000Z',
        version_formacion: 'v2026.1', formacion_aceptada_at: '2026-12-01T18:20:00.000Z',
        compromiso_aceptado_at: '2026-12-01T18:20:00.000Z',
        ip_aceptacion: '203.0.113.24', user_agent_aceptacion: 'Mozilla/5.0 (demo) Safari/605.1.15',
        url_doc_formacion_firmado: 'https://drive.example/doc-formacion-sara',
        file_id_doc_formacion: 'demo-file-formacion-sara',
        url_doc_compromiso_firmado: 'https://drive.example/doc-compromiso-sara',
        file_id_doc_compromiso: 'demo-file-compromiso-sara',
        webhook_recibido_at: '2026-12-01T18:20:05.000Z', webhook_payload_hash: 'a1b2c3d4e5f6',
        form2_response_id: 'form2:demo-sara', notas: 'Documentación correcta a falta de revisar el DNI.'
      }),
      fila({
        id: 'demo-revision-2', nombre: 'Diego Muestra', email: 'diego.muestra@example.com', telefono: '600 121 314',
        estado: 'PENDIENTE_REVISION_FINAL', seccion_asignada: 'Eventos', area_actividad: 'Montaje',
        fecha_solicitud: '2026-11-20', dni_nie: '33333333P', fecha_nacimiento: '1985-12-30',
        direccion_postal: 'Avenida Ejemplo 4', disponibilidad_horaria: 'Fines de semana',
        descripcion_actividades: 'Montaje de carpas y mesas en ferias.',
        token_alta: 'demo-token-diego', token_expira_en: '2026-12-22T23:59:59.000Z',
        version_formacion: 'v2026.1', formacion_aceptada_at: '2026-12-02T09:10:00.000Z',
        compromiso_aceptado_at: '2026-12-02T09:10:00.000Z',
        url_doc_formacion_firmado: 'https://drive.example/doc-formacion-diego',
        file_id_doc_formacion: 'demo-file-formacion-diego',
        webhook_recibido_at: '2026-12-02T09:10:04.000Z', form2_response_id: 'form2:demo-diego',
        notas: 'Solo subió la formación; el compromiso falta.'
      }),
      fila({
        id: 'demo-activo-1', nombre: 'Jorge Ejemplo', email: 'jorge.ejemplo@example.com', telefono: '600 141 516',
        estado: 'ACTIVO', seccion_asignada: 'Mantenimiento', area_actividad: 'Refugio',
        fecha_solicitud: '2026-08-30', fecha_alta: '2026-09-15', dni_nie: '55555555K',
        fecha_nacimiento: '1972-03-19', direccion_postal: 'Calle Ejemplo 8',
        version_formacion: 'v2026.1', formacion_aceptada_at: '2026-09-10T17:00:00.000Z',
        compromiso_aceptado_at: '2026-09-10T17:00:00.000Z',
        url_doc_compromiso_firmado: 'https://drive.example/doc-compromiso-jorge',
        file_id_doc_compromiso: 'demo-file-compromiso-jorge',
        webhook_recibido_at: '2026-09-10T17:00:02.000Z', form2_response_id: 'form2:demo-jorge',
        notas: 'Turno de mantenimiento los sábados.'
      }),
      fila({
        id: 'demo-baja-1', nombre: 'Nuria Ejemplo', email: 'nuria.ejemplo@example.com', telefono: '600 171 819',
        estado: 'BAJA', seccion_asignada: 'Perros', area_actividad: 'Paseos',
        fecha_solicitud: '2024-01-05', fecha_alta: '2024-01-15', fecha_baja: '2024-11-30',
        dni_nie: '44444444A', fecha_nacimiento: '1996-06-11',
        version_formacion: 'v2025.1', formacion_aceptada_at: '2024-01-10T10:00:00.000Z',
        compromiso_aceptado_at: '2024-01-10T10:00:00.000Z',
        notas: '[2024-11-30] Baja: cambio de ciudad.'
      }),
      fila({
        id: 'demo-activo-2', nombre: 'Nuria Ejemplo', email: 'nuria.ejemplo@example.com', telefono: '600 171 819',
        estado: 'ACTIVO', seccion_asignada: 'Perros', area_actividad: 'Paseos',
        fecha_solicitud: '2025-01-20', fecha_alta: '2025-02-10',
        dni_nie: '44444444A', fecha_nacimiento: '1996-06-11',
        direccion_postal: 'Calle Nueva 3', disponibilidad_horaria: 'Mañanas',
        version_formacion: 'v2026.1', formacion_aceptada_at: '2025-02-05T09:30:00.000Z',
        compromiso_aceptado_at: '2025-02-05T09:30:00.000Z',
        url_doc_formacion_firmado: 'https://drive.example/doc-formacion-nuria',
        file_id_doc_formacion: 'demo-file-formacion-nuria',
        webhook_recibido_at: '2025-02-05T09:30:03.000Z', form2_response_id: 'form2:demo-nuria-2',
        notas: 'Reingreso tras la baja de 2024.'
      }),
      fila({
        id: 'demo-rechazado-1', nombre: 'Pablo Muestra', email: 'pablo.muestra@example.com', telefono: '600 202 122',
        estado: 'RECHAZADO', seccion_asignada: 'Perros', area_actividad: 'Paseos',
        fecha_solicitud: '2026-10-02', dni_nie: '66666666M', fecha_nacimiento: '2001-11-23',
        notas: '[2026-10-05] Rechazado: no puede asumir la disponibilidad mínima.'
      })
    ];
  }

  function crearApi() {
    var store = crearFichas();

    function clonar(v) { return Object.assign({}, v); }

    function conRecurrente(lista) {
      var cuenta = {};
      lista.forEach(function (v) {
        var d = String(v.dni_nie || '');
        if (d) cuenta[d] = (cuenta[d] || 0) + 1;
      });
      return lista.map(function (v) {
        var d = String(v.dni_nie || '');
        return Object.assign(clonar(v), { recurrente: !!(d && cuenta[d] > 1), historial_count: d ? cuenta[d] : 0 });
      });
    }

    function ahora() { return new Date().toISOString(); }
    function hoy() { return new Date().toISOString().slice(0, 10); }

    function fallo(msg, status, code) {
      var e = new Error(msg);
      e.status = status || 'error';
      if (code) e.code = code;
      return e;
    }

    function buscar(id) {
      return store.filter(function (v) { return String(v.id) === String(id); })[0] || null;
    }

    function enCurso(estado) {
      return ['SOLICITUD', 'PENDIENTE_DOCUMENTACION', 'PENDIENTE_REVISION_FINAL'].indexOf(estado) !== -1;
    }

    return {
      getVoluntarios: async function () {
        return { status: 'success', data: conRecurrente(store) };
      },

      createVoluntario: async function (data) {
        var dni = String(data.dni_nie || '');
        if (dni) {
          var mismo = store.filter(function (v) { return String(v.dni_nie || '') === dni; });
          if (mismo.some(function (v) { return v.estado === 'ACTIVO'; })) {
            throw fallo('Ya existe un voluntario ACTIVO con ese DNI', 'warning');
          }
          if (mismo.some(function (v) { return enCurso(v.estado); })) {
            throw fallo('Ya hay una solicitud en curso con ese DNI; usa esa ficha', 'warning');
          }
        }
        var nueva = Object.assign({}, data, {
          id: 'demo-' + Date.now().toString(36),
          estado: 'SOLICITUD',
          fecha_solicitud: hoy(),
          creado_en: ahora(),
          actualizado_en: ahora()
        });
        store.push(nueva);
        return { status: 'success', data: clonar(nueva) };
      },

      updateVoluntario: async function (id, data) {
        var v = buscar(id);
        if (!v) throw fallo('Voluntario no encontrado', 'error', 404);
        var emailCambia = data.email !== undefined && String(data.email).toLowerCase() !== String(v.email || '').toLowerCase();
        var dniCambia = data.dni_nie !== undefined && String(data.dni_nie) !== String(v.dni_nie || '');
        Object.assign(v, data, { actualizado_en: ahora() });
        if ((emailCambia || dniCambia) && v.token_alta) {
          v.token_alta = '';
          v.token_expira_en = '';
          var aviso = fallo('Email/DNI modificados: el enlace de alta anterior se ha invalidado. Vuelve a aprobar para generar uno nuevo.', 'warning');
          aviso.data = clonar(v);
          throw aviso;
        }
        return { status: 'success', data: clonar(v) };
      },

      deleteVoluntario: async function (id) {
        store = store.filter(function (v) { return String(v.id) !== String(id); });
        return { status: 'success', data: { id: id } };
      },

      aprobarVoluntario: async function (id, data) {
        var v = buscar(id);
        if (!v) throw fallo('Voluntario no encontrado', 'error', 404);
        if (v.estado !== 'SOLICITUD' && v.estado !== 'PENDIENTE_DOCUMENTACION') {
          throw fallo('Solo se puede aprobar una solicitud en SOLICITUD o reenviar el enlace en PENDIENTE_DOCUMENTACION', 'error');
        }
        var dni = String((data && data.dni_nie) || v.dni_nie || '').trim();
        if (!dni) throw fallo('Falta el DNI/NIE para generar el enlace seguro', 'error');
        var expira = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString();
        v.estado = 'PENDIENTE_DOCUMENTACION';
        v.dni_nie = dni;
        if (data && data.seccion_asignada !== undefined) v.seccion_asignada = data.seccion_asignada;
        if (data && data.area_actividad !== undefined) v.area_actividad = data.area_actividad;
        v.token_alta = 'demo-' + id;
        v.token_expira_en = expira;
        v.version_formacion = v.version_formacion || 'v2026.1';
        v.actualizado_en = ahora();
        return {
          status: 'success',
          data: {
            id: id,
            estado: v.estado,
            token_expira_en: expira,
            version_formacion: v.version_formacion,
            url: 'https://gn-admin.github.io/main/alta-voluntariado?t=' + encodeURIComponent('DEMO-' + id)
          }
        };
      },

      confirmarVoluntario: async function (id) {
        var v = buscar(id);
        if (!v) throw fallo('Voluntario no encontrado', 'error', 404);
        if (v.estado !== 'PENDIENTE_REVISION_FINAL') {
          throw fallo('El voluntario debe estar en PENDIENTE_REVISION_FINAL para confirmarlo', 'error');
        }
        Object.assign(v, { estado: 'ACTIVO', fecha_alta: hoy(), token_alta: '', token_expira_en: '', actualizado_en: ahora() });
        return { status: 'success', data: clonar(v) };
      },

      rechazarVoluntario: async function (id, motivo) {
        var v = buscar(id);
        if (!v) throw fallo('Voluntario no encontrado', 'error', 404);
        if (!enCurso(v.estado)) throw fallo('Solo se puede rechazar una solicitud en curso', 'error');
        v.notas = (v.notas ? v.notas + '\n' : '') + '[' + hoy() + '] Rechazado' + (motivo ? ': ' + motivo : '');
        Object.assign(v, { estado: 'RECHAZADO', token_alta: '', token_expira_en: '', actualizado_en: ahora() });
        return { status: 'success', data: clonar(v) };
      },

      bajaVoluntario: async function (id, motivo) {
        var v = buscar(id);
        if (!v) throw fallo('Voluntario no encontrado', 'error', 404);
        if (v.estado !== 'ACTIVO') throw fallo('Solo se puede dar de baja un voluntario ACTIVO', 'error');
        v.notas = (v.notas ? v.notas + '\n' : '') + '[' + hoy() + '] Baja' + (motivo ? ': ' + motivo : '');
        Object.assign(v, { estado: 'BAJA', fecha_baja: hoy(), token_alta: '', token_expira_en: '', actualizado_en: ahora() });
        return { status: 'success', data: clonar(v) };
      },

      getDocumentoArchivo: async function (origen, id, tipo) {
        var texto = 'Documento de ejemplo (' + (tipo || 'documento') + ') de la ficha ' + id + '. En la app real se abre el PDF firmado privado desde Drive.';
        var base64 = '';
        if (typeof btoa === 'function') base64 = btoa(texto);
        else if (typeof Buffer !== 'undefined') base64 = Buffer.from(texto, 'binary').toString('base64');
        return {
          status: 'success',
          data: { nombre: 'documento-demo.txt', mime: 'text/plain', base64: base64 }
        };
      }
    };
  }

  var modulo = { crearFichas: crearFichas, crearApi: crearApi };
  root.VoluntariosDemo = modulo;
  if (typeof module !== 'undefined' && module.exports) module.exports = modulo;
})(typeof window !== 'undefined' ? window : globalThis);
