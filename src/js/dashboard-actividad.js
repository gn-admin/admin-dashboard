(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    const mod = factory();
    const destino = (typeof Dashboard !== 'undefined') ? Dashboard : root.Dashboard;
    if (destino) Object.assign(destino, mod);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  return {
  // La pantalla #actividad se retiró: el registro de actividad vive en el
  // Visor de auditoría. Aquí quedan solo las etiquetas y el formato de fecha
  // que usa el panel «Actividad reciente» del inicio.
  _tipoLogLabel(tipo) {
    if (typeof Utils !== 'undefined' && Utils.tipoLogLabel) return Utils.tipoLogLabel(tipo);
    const m = {
      adopcion: 'Adopcion', acogida: 'Acogida', candidatura: 'Candidatura',
      apadrinamiento: 'Apadrinamiento', 'apadrinamiento-fin': 'Fin apadrinamiento',
      'padrino-convertido': 'Padrino a socio', gasto: 'Gasto', donacion: 'Donacion',
      contrato: 'Contrato', seguimiento: 'Seguimiento', blacklist: 'Lista negra',
      voluntariado: 'Voluntariado'
    };
    return m[tipo] || tipo || 'General';
  },

  _tipoLogCls(tipo) {
    if (typeof Utils !== 'undefined' && Utils.tipoLogCls) return Utils.tipoLogCls(tipo);
    if (tipo === 'blacklist') return 'descartada';
    if (tipo === 'gasto' || tipo === 'donacion') return 'en_proceso';
    if (tipo === 'adopcion' || tipo === 'candidatura' || tipo === 'contrato') return 'aprobada';
    return '';
  },

  _fmtLogFecha(f) {
    return this._fmtFecha(f);
  }
};
});
