/**
 * GESTOR WEB · capa pública de contenido (admin)
 * ---------------------------------------------------------------------------
 * Pantalla "Publicaciones" (Web Contenido): cura qué se publica en la web
 * (animales, grupos, eventos, recuerdos y finales felices), con estado,
 * completitud, media, CTA y metadatos SEO de la publicación. Consume los
 * endpoints `web-*`.
 *
 * La lógica pura (slug, completitud, parsers) vive aquí sin DOM para poder
 * testearla con `node --test`.
 */

// Categorías públicas canónicas. «Caso externo» tiene que coincidir letra a letra
// con `WEB_CATEGORIA_CASO_EXTERNO` del backend: el filtro del canal compara
// exacto y una mayúscula de más parte la sección en dos (R2).
const CATEGORIAS_PUBLICAS = [
  'Gatos en adopción', 'Perros en adopción', 'Otros en adopción', 'Acogidas', 'Adoptados', 'Cerrados',
  'Caso externo', 'Eventos', 'Recuerdos', 'Prensa', 'Historias'
];

// Estilos inline del HTML de adopción que genera el botón «Generar datos».
// Viajan en el atributo `style` de cada etiqueta para que la web externa lo
// pinte igual sin depender de su hoja de estilos ni del CSS de publicación.
// El HTML solo usa etiquetas permitidas y el saneador del canal conserva
// únicamente propiedades CSS seguras.
const ESTILO_ADOPCION = {
  intro: 'margin:0 0 1rem;font-size:1.05rem;line-height:1.65;color:#1f2937',
  datos: 'display:flex;flex-wrap:wrap;gap:.5rem;margin:0 0 1.25rem;padding:0;list-style:none',
  dato: 'flex:1 1 150px;min-width:0;margin:0;padding:.75rem .875rem;border:1px solid #d3f3df;border-radius:12px;background:#f1fbf5;color:#1f2937;font-size:.95rem;line-height:1.4',
  etiqueta: 'display:block;margin:0 0 .2rem;font-size:.7rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#168a40',
  titulo: 'margin:1.25rem 0 .35rem;font-size:.75rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#168a40',
  motivos: 'margin:0 0 1.25rem;padding:0;list-style:none',
  motivo: 'margin:0 0 .6rem;color:#374151',
  numero: 'display:inline-block;width:1.35rem;height:1.35rem;margin:0 .45rem 0 0;border-radius:50%;background:#168a40;color:#fff;font-size:.75rem;font-weight:700;line-height:1.35rem;text-align:center;vertical-align:top',
  parrafo: 'margin:0 0 .9rem;font-size:1rem;line-height:1.65;color:#374151',
  cierre: 'margin:1.25rem 0 0;padding:1rem;border-left:4px solid #1fbf5b;border-radius:0 12px 12px 0;background:#f1fbf5;color:#166534',
  cierreTexto: 'margin:0 0 .75rem;font-style:italic;color:#166534',
  cierreCtaP: 'margin:0 0 .75rem',
  cta: 'display:inline-block;padding:.6rem 1.1rem;border-radius:999px;background:#127f3e;color:#fff;font-size:.875rem;font-weight:700;text-decoration:none',
  contacto: 'margin:0;font-size:.82rem;color:#4b5563',
  enlace: 'color:#168a40;font-weight:700'
};
// Marcas del bloque CSS que generaban versiones anteriores; se retiran al
// regenerar para que no se dupliquen estilos con los inline.
const MARCA_CSS_ADOPCION_INI = '/* adopcion-ficha:inicio */';
const MARCA_CSS_ADOPCION_FIN = '/* adopcion-ficha:fin */';

var CropUtils = (typeof module !== 'undefined' && module.exports)
  ? require('./crop-utils.js')
  : (typeof globalThis !== 'undefined' ? globalThis.CropUtils : null);

const Web = {
  _plural(n, singular, plural) { return Number(n) === 1 ? singular : plural; },

  // ---- Aviso «La ficha cambió después de publicar» (H-5) ----
  // Compara la fecha de la ficha interna del animal con la de su publicación
  // web. Si la ficha es más reciente, la página puede estar desactualizada.

  _fechaWebMs(valor) {
    if (valor === undefined || valor === null || valor === '') return 0;
    if (valor instanceof Date) { const t = valor.getTime(); return isNaN(t) ? 0 : t; }
    let s = String(valor).trim();
    if (!s) return 0;
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) s += 'T00:00:00';
    else if (/^\d{4}-\d{2}-\d{2} \d/.test(s)) s = s.replace(' ', 'T');
    const t = Date.parse(s);
    return isNaN(t) ? 0 : t;
  },

  /** True solo si ambas fechas son válidas y la ficha es más reciente. */
  fichaCambiadaDespuesDePublicar(fechaFicha, fechaPublicacion) {
    const f = this._fechaWebMs(fechaFicha);
    const p = this._fechaWebMs(fechaPublicacion);
    return f > 0 && p > 0 && f > p;
  },

  /** Fecha de la ficha interna en una fila del listado; respaldo en memoria. */
  _fechaFichaActualizadaWeb(a) {
    if (!a) return '';
    const directa = a.ficha_actualizado_en || a.ficha_actualizado || '';
    if (directa) return String(directa);
    try {
      if (typeof Dashboard !== 'undefined' && Dashboard && Array.isArray(Dashboard.animales)) {
        const id = String(a.animal_id || a.origen_id || a.id || '');
        const local = Dashboard.animales.find(x => x && String(x.id) === id);
        if (local) return String(local.actualizado_en || local.updated_at || local.fecha_modificacion || '');
      }
    } catch (e) {}
    return '';
  },

  /** Aviso visible (formulario) o solo acción compacta (opciones). */
  _avisoFichaCambiadaHtml(fechaFicha, fechaPublicacion, animalId, opts) {
    if (!this.fichaCambiadaDespuesDePublicar(fechaFicha, fechaPublicacion)) return '';
    const o = opts || {};
    const ico = (n) => (typeof Icons !== 'undefined' && Icons && Icons[n]) || '';
    const id = this._esc ? this._esc(animalId) : String(animalId || '');
    if (o.compacto) {
      return `<div class="web-ficha-cambiada-fila">${ico('alertTriangle')}<span>La ficha cambió después de publicar</span><button type="button" class="web-ficha-cambiada-revisar" data-action="abrirAnimalWeb" data-arg0="${id}">Revisar</button></div>`;
    }
    const fFecha = this._fechaCorta ? this._fechaCorta(fechaFicha) : String(fechaFicha || '');
    const fPub = this._fechaCorta ? this._fechaCorta(fechaPublicacion) : String(fechaPublicacion || '');
    return `<div class="web-ficha-cambiada" role="status">
      <p><strong>La ficha cambió después de publicar</strong> La ficha del animal se actualizó el ${this._esc ? this._esc(fFecha) : fFecha} y la publicación el ${this._esc ? this._esc(fPub) : fPub}. Revisa los datos o republica para regenerar la página con la ficha actual.</p>
      <div class="web-ficha-cambiada-acciones">
        <button type="button" class="btn btn-outline-green btn-sm" data-action="irFichaAnimalDesdeWeb" data-arg0="${id}">${ico('eye')} Revisar ficha</button>
        <button type="button" class="btn btn-primary btn-sm" data-action="republicarWebAnimal" data-arg0="${id}">${ico('refresh')} Republicar</button>
      </div>
    </div>`;
  },

  _tipoEditorial(tipo) {
    const t = String(tipo || '').trim();
    return t === 'historia' ? 'recuerdo' : t;
  },

  /** Pestaña visible → tipo editorial almacenado. Prensa es un recuerdo con categoría Prensa. */
  _tipoDeTab(tab) {
    return tab === 'prensa' ? 'recuerdo' : (tab === 'evento' || tab === 'recuerdo' || tab === 'final_feliz' ? tab : 'animal');
  },

  _esPrensa(e) {
    return this._normalizarTexto((e && e.categoria) || '') === 'prensa';
  },

  /** Normaliza el tipo de animal de un final feliz a Perro, Gato u Otro. */
  _normalizarTipoAnimal(valor) {
    const v = this._normalizarTexto(valor || '').trim();
    if (!v) return '';
    if (v.indexOf('perr') === 0) return 'Perro';
    if (v.indexOf('gat') === 0) return 'Gato';
    return 'Otro';
  },

  _soloAnimalesWeb() {
    return typeof Dashboard !== 'undefined' && typeof Dashboard._rolActual === 'function' &&
      Dashboard._rolActual() === 'voluntario';
  },
  tab: 'animal',
  animales: [],
  grupos: [],
  eventos: [],
  resumen: null,
  error: '',
  _filtros: { q: '', estado: '', incompletas: false },
  _ultimoPreview: null,
  _mediaIgnorados: 0,
  _portadaAjuste: null,
  _portadaAplicando: false,
  _deployEstado: null,
  _cuerpoEstado: undefined,
  _cargandoCuerpoWeb: false,
  _deployFallo: null,
  _saludSistemaAbierta: false,
  _secundarioCargado: false,
  _cargando: false,
  _cargado: false,
  candidatos: null,
  _candidatosCargados: false,
  _candidatosTotal: 0,
  paginacionAnimales: { page: 1, pageSize: 500, total: 0, totalPages: 1 },
  _filtroServidor: false,
  _candidatosServidor: false,
  _buscarTimer: null,
  _req: 0,
  _reqCarga: 0,
  _seqEventos: 0,
  _seqGrupos: 0,
  _slugsFallback: null,
  _animalesFinalFeliz: null,
  _secundarioP: null,
  _errorSecundario: '',
  _orden: 'nombre',
  _seleccion: [],
  _aplicandoLote: false,
  _saludAbierta: false,
  _guardando: {},
  _undo: null,
  _undoTimer: null,
  _reqFiltro: 0,
  _slugCheckSeq: 0,

  // ==================== LÓGICA PURA ====================

  /** Copia de las categorías canónicas, para selects y sugerencias del gestor. */
  categoriasPublicas() {
    return CATEGORIAS_PUBLICAS.slice();
  },

  /**
   * Bloque `sponsor` del payload (R3). La cuota admite coma decimal; vacía o
   * inválida viaja como `null` (el backend decide si se publica, según el check
   * y el estado del animal) y las notas se acotan a lo que acepta el backend.
   */
  sponsorDeFormulario(eur, notas) {
    const crudo = String(eur == null ? '' : eur).replace(',', '.').trim();
    const n = Number(crudo);
    return {
      monthlyEur: (crudo === '' || !isFinite(n) || n < 0) ? null : n,
      notes: String(notas == null ? '' : notas).trim().slice(0, 200)
    };
  },

  normalizarSlug(valor) {
    const mapa = { 'á': 'a', 'à': 'a', 'ä': 'a', 'â': 'a', 'ã': 'a', 'å': 'a', 'é': 'e', 'è': 'e', 'ë': 'e', 'ê': 'e', 'í': 'i', 'ì': 'i', 'ï': 'i', 'î': 'i', 'ó': 'o', 'ò': 'o', 'ö': 'o', 'ô': 'o', 'õ': 'o', 'ú': 'u', 'ù': 'u', 'ü': 'u', 'û': 'u', 'ñ': 'n', 'ç': 'c' };
    let s = String(valor == null ? '' : valor).toLowerCase().replace(/[áàäâãåéèëêíìïîóòöôõúùüûñç]/g, c => mapa[c] || c);
    s = s.replace(/[^a-z0-9]+/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '');
    if (s.length > 80) s = s.slice(0, 80).replace(/-+$/g, '');
    return s;
  },

  slugValido(slug) {
    return !!slug && slug.length <= 80 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  },

  /** Texto plano sin etiquetas HTML, con espacios normalizados. */
  textoPlano(html) {
    return String(html == null ? '' : html)
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]*>/g, ' ')
      .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ').trim();
  },

  /** Extracto automático de un recuerdo: hasta 160 caracteres de texto plano, sin cortar palabras. */
  extractoRecuerdo(html) {
    const max = 160;
    const texto = this.textoPlano(html);
    if (texto.length <= max) return texto;
    const ventana = texto.slice(0, max + 1);
    const re = /[.!?…](?=\s|$)/g;
    let finFrase = -1;
    let m;
    while ((m = re.exec(ventana))) {
      if (m.index >= max) break;
      finFrase = m.index + 1;
    }
    if (finFrase >= 60) return texto.slice(0, finFrase).trim();
    const espacio = texto.lastIndexOf(' ', max);
    if (espacio > 0) {
      const corte = texto.slice(0, espacio).replace(/[\s,;:–—-]+$/, '').trim();
      if (corte) return corte;
    }
    return texto.slice(0, max).trim();
  },

  /** Fecha local YYYY-MM-DD de un evento (sin conversiones UTC). */
  fechaLocalEvento(valor) {
    const m = String(valor == null ? '' : valor).trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : '';
  },

  /** Slug automático de evento (con fecha local) o recuerdo (título). */
  slugAutoEditorial(tipo, titulo, fechaEvento) {
    const base = this.normalizarSlug(titulo) || (tipo === 'evento' ? 'evento' : 'recuerdo');
    if (tipo !== 'evento') return base;
    const fecha = this.fechaLocalEvento(fechaEvento);
    if (!fecha) return base;
    const sufijo = '-' + fecha;
    const recorte = base.slice(0, Math.max(1, 80 - sufijo.length)).replace(/-+$/g, '');
    return (recorte || 'evento') + sufijo;
  },

  /** Reglas SEO automáticas del gestor: slug, meta title y meta description. */
  seoAutomaticoEditorial(tipo, datos) {
    const d = datos || {};
    const ev = d.event || d.evento || {};
    const titulo = String(d.titulo || '').trim();
    const esRecuerdo = this._tipoEditorial(tipo) === 'recuerdo';
    return {
      slug: this.slugAutoEditorial(esRecuerdo ? 'recuerdo' : 'evento', titulo, ev.startDate),
      metaTitle: titulo,
      metaDescription: esRecuerdo
        ? this.extractoRecuerdo(d.contenido_html)
        : String(d.extracto || '').trim().slice(0, 160)
    };
  },

  /** El check de contrato cedible al Ayuntamiento marca el origen municipal. */
  esAyuntamientoAnimal(a) {
    const v = a && a.contrato_ayuntamiento;
    return v === true || v === 1 || v === '1' || v === 'TRUE' || v === 'true' || v === 'SI' || v === 'Si';
  },

  /** Añade -2, -3… si el slug ya existe. Mantiene el límite de 80. */
  slugUnico(base, existentes) {
    const limpio = this.normalizarSlug(base) || 'animal';
    const usados = new Set((existentes || []).map(s => this.normalizarSlug(s)).filter(Boolean));
    if (!usados.has(limpio)) return limpio;
    let n = 2;
    let candidato = limpio;
    while (usados.has(candidato)) {
      const sufijo = '-' + n;
      candidato = limpio.slice(0, 80 - sufijo.length).replace(/-+$/g, '') + sufijo;
      n += 1;
    }
    return candidato;
  },

  /** Número de referencia del Ayuntamiento (el último si hay varios, p. ej. «18239 /18169»). */
  _numeroReferenciaAnimal(a) {
    const o = a || {};
    const ref = String(o.referencia == null ? '' : o.referencia).trim();
    const nums = ref.match(/\d{3,}/g);
    if (nums && nums.length) return nums[nums.length - 1];
    const extra = String(o.microchip || o.pasaporte || '').trim();
    const m = extra.match(/\d{3,}/g);
    return m && m.length ? m[m.length - 1] : '';
  },

  /**
   * Slug propuesto para una publicación nueva: nombre + número de referencia
   * si es del Ayuntamiento; nombre + raza si es propio. Si choca, añade un número.
   */
  slugAnimalSugerido(origen, existentes) {
    const a = origen || {};
    const identificacion = this.esAyuntamientoAnimal(a)
      ? this._numeroReferenciaAnimal(a)
      : (a.raza || '');
    const base = this.normalizarSlug([a.nombre, identificacion].filter(Boolean).join(' ')) || 'animal';
    return this.slugUnico(base, existentes);
  },

  /**
   * Descripción de respaldo para que la publicación no salga vacía. Si la
   * ficha ya tiene descripción, se usa tal cual; si no, una plantilla corta
   * distinta para animales del Ayuntamiento y propios.
   */
  descripcionSugeridaAnimal(origen) {
    const a = origen || {};
    const propia = String(a.descripcion || '').trim();
    if (propia) return propia;
    const nombre = String(a.nombre || 'Este animal').trim() || 'Este animal';
    const rasgos = [a.especie, a.raza].filter(Boolean).join(' ');
    const edadSexo = [a.edad, a.sexo].filter(Boolean).join(', ');
    const datos = [rasgos, edadSexo].filter(Boolean).join(', ');
    const partes = [nombre + ' busca una familia.'];
    if (datos) partes.push('Es ' + datos + '.');
    if (this.esAyuntamientoAnimal(a)) {
      partes.push('Está en las instalaciones municipales de Irun y necesita una segunda oportunidad.');
    } else {
      partes.push('Busca un hogar definitivo y una familia responsable.');
    }
    partes.push('Se entrega con contrato de adopción y seguimiento.');
    return partes.join(' ');
  },

  /** Convierte texto plano en párrafos HTML seguros para el editor. */
  _textoAHtmlParrafos(texto) {
    const trozos = String(texto || '').split(/\r?\n\s*\r?\n/).map(t => t.trim()).filter(Boolean);
    return trozos.map(t => '<p>' + this._esc(t).replace(/\r?\n/g, '<br>') + '</p>').join('');
  },

  /**
   * HTML fijo de la descripción de adopción generada con IA. Usa solo
   * etiquetas permitidas y lleva los estilos inline en cada etiqueta (clases
   * incluidas) para que se pinte igual en el gestor y en la web externa. Todo
   * el texto del modelo se escapa.
   */
  _htmlDescripcionAdopcion(ficha) {
    const d = ficha || {};
    const esc = v => this._esc(String(v == null ? '' : v));
    const e = ESTILO_ADOPCION;
    const motivos = (Array.isArray(d.motivos) ? d.motivos : [])
      .map(t => String(t || '').trim()).filter(Boolean).slice(0, 3);
    const bloques = [];
    if (String(d.intro || '').trim()) bloques.push(`<p class="adopcion-intro" style="${e.intro}">${esc(d.intro)}</p>`);
    const datos = [['Carácter', d.caracter], ['Necesita', d.necesita], ['Hogar ideal', d.ideal]]
      .filter(([, valor]) => String(valor || '').trim());
    if (datos.length) {
      bloques.push(`<ul class="adopcion-datos" style="${e.datos}">\n${datos.map(([etiqueta, valor]) => `  <li style="${e.dato}"><strong style="${e.etiqueta}">${esc(etiqueta)}</strong>${esc(valor)}</li>`).join('\n')}\n</ul>`);
    }
    const seccion = (titulo, texto) => String(texto || '').trim()
      ? `<h3 class="adopcion-titulo" style="${e.titulo}">${esc(titulo)}</h3>\n<p style="${e.parrafo}">${esc(texto)}</p>` : '';
    if (String(d.sobre || '').trim()) bloques.push(seccion('Cómo es', d.sobre));
    if (String(d.cuidados || '').trim()) bloques.push(seccion('Lo que necesita', d.cuidados));
    if (motivos.length) {
      bloques.push(`<h3 class="adopcion-titulo" style="${e.titulo}">Por qué adoptarle</h3>\n<ol class="adopcion-motivos" style="${e.motivos}">\n${motivos.map((m, i) => `  <li style="${e.motivo}"><strong class="adopcion-num" style="${e.numero}">${i + 1}</strong>${esc(m)}</li>`).join('\n')}\n</ol>`);
    }
    if (String(d.cierre || '').trim()) {
      bloques.push(`<blockquote class="adopcion-cierre" style="${e.cierre}">\n  <p class="adopcion-cierre-texto" style="${e.cierreTexto}">${esc(d.cierre)}</p>\n  <p style="${e.cierreCtaP}"><a class="adopcion-cierre-cta" style="${e.cta}" href="https://www.gruponebak.net/protocolo/">Ver protocolo de adopción →</a></p>\n  <p class="adopcion-cierre-contacto" style="${e.contacto}">¿Dudas? Escríbenos a <a style="${e.enlace}" href="mailto:nebakadopciones@gmail.com">nebakadopciones@gmail.com</a></p>\n</blockquote>`);
    }
    return bloques.join('\n');
  },

  /**
   * Campos que impiden publicar. Devuelve claves estables para pintar chips.
   * Para animales se combina con lo que ya calcula el backend (portada del
   * animal como respaldo), por eso se acepta `faltan` externo.
   */
  completitud(pub) {
    const p = pub || {};
    const media = p.media || {};
    const faltan = [];
    const tipo = this._tipoEditorial(p.tipo);
    if (tipo === 'final_feliz') {
      if (!String(p.titulo || '').trim()) faltan.push('titulo');
      if (!String((media.coverImage && media.coverImage.src) || '').trim()) faltan.push('imagen');
      return faltan;
    }
    if (!String(p.titulo || '').trim()) faltan.push('titulo');
    if (tipo === 'evento' || tipo === 'recuerdo') {
      if (!this.slugValido(this.normalizarSlug(p.slug))) faltan.push('slug');
      if (String(p.contenido_html || '').trim().length < 40) faltan.push('contenido');
      if (tipo === 'evento') {
        if (!String(p.extracto || '').trim()) faltan.push('extracto');
        if (!this.fechaLocalEvento((p.evento || p.event || {}).startDate)) faltan.push('event.startDate');
        if (!String((media.coverImage && media.coverImage.src) || '').trim()) faltan.push('imagen');
      }
      return faltan;
    }
    if (!this.slugValido(this.normalizarSlug(p.slug))) faltan.push('slug');
    if (!String(p.categoria || '').trim()) faltan.push('categoria');
    if (String(p.contenido_html || '').trim().length < 40) faltan.push('contenido');
    if (!String((media.coverImage && media.coverImage.src) || p.foto || '').trim()) faltan.push('imagen');
    if (!String((p.seo && p.seo.metaDescription) || p.extracto || '').trim()) faltan.push('seo');
    return faltan;
  },

  /* Convierte texto multilínea en galería `{src,alt,order}`. */
  /**
   * Normaliza un enlace de media pegado en el gestor. Los enlaces de carpeta de
   * Drive se rechazan (no son una imagen y expondrían el listado); un fichero
   * de Drive pasa a thumbnail (imagen) o a vista del fichero (vídeo/documento).
   */
  normalizarMediaUrl(valor, tipo) {
    const s = String(valor == null ? '' : valor).trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return s; // ruta relativa (assets/…)
    if (!/^https?:\/\//i.test(s)) return '';       // data:, javascript:, …
    if (/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders|folderview)/i.test(s)) return '';
    const id = (s.match(/\/d\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || [])[1] || '';
    if (id) {
      if (tipo === 'video' || tipo === 'documento') return 'https://drive.google.com/file/d/' + id + '/view';
      return 'https://drive.google.com/thumbnail?id=' + id + '&sz=w' + (tipo === 'portada' ? 1200 : 1600);
    }
    return s;
  },

  /** Miniatura ligera para listas y tarjetas: baja el `sz` de los enlaces de Drive. */
  _miniaturaMedia(valor, ancho) {
    const src = this.normalizarMediaUrl(valor, 'galeria');
    if (!src) return '';
    const n = Math.max(80, Math.round(Number(ancho) || 320));
    const m = src.match(/^(https:\/\/drive\.google\.com\/thumbnail\?id=[A-Za-z0-9_-]+?)(?:&sz=w\d+)?$/i);
    return m ? (m[1] + '&sz=w' + n) : src;
  },

  /** Galería como texto editable: `url|alt|pie` por línea (retrocompatible). */
  mediaTextoGaleria(lista) {
    return (lista || [])
      .map(g => {
        const origen = String((g && g.origen) || '').trim();
        return [g && g.src, g && g.alt, g && g.caption, origen ? '@' + origen : ''].map(x => String(x || '').trim());
      })
      .filter(p => p[0])
      .map(p => {
        while (p.length > 1 && !p[p.length - 1]) p.pop();
        return p.join('|');
      })
      .join('\n');
  },

  /** Ruta de la carpeta de la ficha dentro de la raíz de media. */
  _carpetaFicha(tipo, slug) {
    const t = this._tipoEditorial(tipo);
    const carpeta = { animal: 'animales', animal_grupo: 'animales', evento: 'eventos', recuerdo: 'historias', final_feliz: 'finales-felices' }[t] || 'publicaciones';
    return carpeta + '/' + (slug || 'sin-slug');
  },

  /* "url|alt|pie" por línea -> gallery[] (alt y pie opcionales). */
  parseGaleria(texto, altBase) {
    return String(texto || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean)
      .map((linea, i) => {
        const partes = linea.split('|').map(x => String(x || '').trim());
        const src = partes[0] || '';
        const alt = partes[1] || '';
        let resto = partes.slice(2);
        let origen = '';
        // El origen va al final con prefijo @ para no comerse los «|» del pie.
        if (resto.length && resto[resto.length - 1].charAt(0) === '@') {
          origen = resto[resto.length - 1].slice(1).trim();
          resto = resto.slice(0, -1);
        }
        const caption = resto.join(' | ').trim();
        const item = { src, alt: alt || (altBase ? altBase + ' ' : 'Imagen ') + (i + 1), caption, order: i };
        if (origen) item.origen = origen;
        return item;
      })
      .filter(g => g.src);
  },

  /* "icono|etiqueta|valor" por línea -> icons[] */
  parseIconos(texto) {
    return String(texto || '')
      .split(/\r?\n/)
      .map(l => l.split('|').map(x => String(x || '').trim()))
      .filter(p => p.length >= 2 && (p[0] || p[1]))
      .map(p => ({ icon: p[0] || '', label: p[1] || '', value: p[2] || '' }));
  },

  /* "título|url|orden" por línea -> videos[] (el orden es opcional). */
  parseVideos(texto) {
    return String(texto || '')
      .split(/\r?\n/)
      .map(l => l.split('|').map(x => String(x || '').trim()))
      .filter(p => p.length >= 2 && p[1])
      .map(p => {
        const u = String(p[1] || '').toLowerCase();
        const provider = /youtu/.test(u) ? 'youtube'
          : (/vimeo/.test(u) ? 'vimeo'
            : (/tiktok/.test(u) ? 'tiktok'
              : (/instagram/.test(u) ? 'instagram' : '')));
        const v = { title: p[0] || '', url: p[1], provider };
        const ordenTxt = p.length > 2 ? p[2] : '';
        const orden = Number(ordenTxt);
        if (ordenTxt !== '' && !isNaN(orden) && isFinite(orden)) v.order = orden;
        return v;
      });
  },

  /** Plataforma de un enlace de vídeo, para la etiqueta de la tarjeta. */
  _plataformaVideo(url) {
    const u = String(url || '').toLowerCase();
    if (/youtu\.?be|youtube\.com/.test(u)) return 'YouTube';
    if (/tiktok\.com/.test(u)) return 'TikTok';
    if (/instagram\.com/.test(u)) return 'Instagram';
    if (/vimeo\.com/.test(u)) return 'Vimeo';
    if (/\.(mp4|webm|mov)(\?|$)/.test(u)) return 'Archivo';
    return '';
  },

  /** Título sugerido para un enlace de vídeo sin título. */
  _tituloVideoUrl(url) {
    const plataforma = this._plataformaVideo(url);
    return plataforma && plataforma !== 'Archivo' ? 'Vídeo de ' + plataforma : 'Vídeo';
  },

  /** Categoría pública que se deduce sola de la especie y el estado. */
  categoriaSugerida(origen, tipo) {
    const o = origen || {};
    const t = this._tipoEditorial(tipo || o.tipo || 'animal');
    if (t === 'evento') return 'Eventos';
    if (t === 'recuerdo') return 'Recuerdos';
    const estado = String(o.estado_publico_derivado || o.estado_publico || o.estado || '').toLowerCase();
    if (estado === 'adoptado') return 'Adoptados';
    if (estado === 'cerrado') return 'Cerrados';
    if (estado === 'en_acogida' || estado === 'acogida') return 'Acogidas';
    const esp = String(o.especie || '').toLowerCase();
    if (/gato|gata/.test(esp)) return 'Gatos en adopción';
    if (/perro|perra/.test(esp)) return 'Perros en adopción';
    return 'Otros en adopción';
  },

  /** Categorías que tienen sentido para cada tipo de publicación. */
  categoriasPorTipo(tipo, actual) {
    const t = this._tipoEditorial(tipo || 'animal');
    let lista;
    if (t === 'evento') lista = ['Eventos'];
    else if (t === 'recuerdo') lista = ['Recuerdos', 'Prensa'];
    else if (t === 'final_feliz') lista = ['Historias'];
    else lista = ['Gatos en adopción', 'Perros en adopción', 'Otros en adopción', 'Caso externo'];
    const a = String(actual || '').trim();
    if (a && lista.indexOf(a) === -1) lista = lista.concat([a]);
    return lista;
  },

  /** Etiquetas recomendadas a partir de los datos de la ficha del animal. */
  tagsSugeridas(origen) {
    const o = origen || {};
    const tags = [];
    const add = t => { if (tags.indexOf(t) === -1) tags.push(t); };
    const urg = String(o.urgente == null ? '' : o.urgente).trim().toLowerCase();
    if (o.urgente === true || ['sí', 'si', 'true', '1'].indexOf(urg) !== -1) add('urgente');
    const especie = String(o.especie || '').trim().toLowerCase();
    if (especie) add(especie);
    const nec = o.necesidades_especiales;
    const necTxt = String(nec == null ? '' : nec).trim().toLowerCase();
    if (nec === true || (necTxt && ['no', 'false', '0'].indexOf(necTxt) === -1)) add('necesidades especiales');
    const edad = String(o.edad || '').toLowerCase();
    const m = edad.match(/(\d+)\s*(años|anos|año|meses|mes)\b/);
    if (m) {
      const n = Number(m[1]);
      if (/mes/.test(m[2]) || n < 1) add('cachorro');
      else if (n >= 8) add('senior');
    } else if (/cachorr|beb[eé]/.test(edad)) add('cachorro');
    else if (/senior|mayor/.test(edad)) add('senior');
    else if (/joven/.test(edad)) add('joven');
    const rasgos = [o.caracter, o.temperamento, Array.isArray(o.temperament) ? o.temperament.join(' ') : o.temperament, o.descripcion]
      .filter(Boolean).join(' ').toLowerCase();
    if (/sociab|buen[oa] con/.test(rasgos)) add('sociable');
    if (/t[ií]mid|miedos/.test(rasgos)) add('tímido');
    const estado = String(o.estado_publico_derivado || o.estado_publico || o.estado || '').toLowerCase();
    if (estado === 'disponible' || estado === 'en_adopcion' || estado === 'en adopcion') add('adopción');
    if (estado === 'en_acogida' || estado === 'acogida') add('acogida');
    if (estado === 'adoptado') add('adoptado');
    if (this.esAyuntamientoAnimal(o)) add('casos externos');
    return tags;
  },

  _tagsSugeridasHtml(origen, actuales) {
    const ya = (actuales || []).map(t => this._normalizarTexto(t));
    const sugeridas = this.tagsSugeridas(origen).filter(t => ya.indexOf(this._normalizarTexto(t)) === -1);
    if (!sugeridas.length) return '';
    return `<div id="web-tags-sug" class="web-tags-sugeridas"><span class="web-tags-sug-titulo">Sugeridas según la ficha:</span>${sugeridas.map(t => `<button type="button" class="web-tag-chip" data-action="anadirTagWeb" data-arg0="${this._esc(t)}">+ ${this._esc(t)}</button>`).join('')}</div>`;
  },

  anadirTagWeb(tag) {
    const input = document.getElementById('web-tags');
    if (!input) return;
    const actuales = this.parseLista(input.value);
    const nuevo = String(tag || '').trim();
    if (!nuevo) return;
    if (!actuales.some(t => this._normalizarTexto(t) === this._normalizarTexto(nuevo))) actuales.push(nuevo);
    input.value = actuales.join(', ');
    const cont = document.getElementById('web-tags-sug');
    if (cont) {
      const html = this._tagsSugeridasHtml(this._webOrigen, actuales);
      if (html) cont.outerHTML = html; else cont.remove();
    }
    input.focus();
  },

  /** URLs sueltas dentro de un texto con forma de objeto de Apps Script. */
  _urlsDeTexto(texto) {
    const out = [];
    const re = /https?:\/\/[^\s"'|,;}\]]+/g;
    let m;
    while ((m = re.exec(String(texto || ''))) !== null) out.push(m[0]);
    return out;
  },

  /**
   * Galería de la ficha como lista de URLs. La hoja guarda la galería de tres
   * formas: array JSON, un solo objeto y el texto que devuelve Apps Script
   * (`{order=0.0, src=https://…}`). Se aceptan las tres.
   */
  _galeriaFichaAnimal(origen) {
    const o = origen || {};
    let gal = o.galeria;
    if (typeof gal === 'string') {
      const t = gal.trim();
      if (!t) return [];
      try { gal = JSON.parse(t); } catch (e) { return this._urlsDeTexto(t); }
    }
    if (!gal) return [];
    const lista = Array.isArray(gal) ? gal : [gal];
    return lista
      .map(g => (g && typeof g === 'object') ? (g.url || g.src || g.href || '') : String(g || ''))
      .map(u => String(u || '').trim())
      .filter(Boolean);
  },

  /** Fotos de la ficha interna que se pueden importar a la galería web. */
  _fotosFichaAnimal(origen) {
    const o = origen || {};
    const out = [];
    const vistos = {};
    const add = (u, alt) => {
      const src = String(u || '').trim();
      if (!src || vistos[src]) return;
      vistos[src] = true;
      out.push({ src, alt: String(alt || o.nombre || '').trim() });
    };
    add(o.portada_url || o.foto, o.portada_alt || o.nombre);
    this._galeriaFichaAnimal(o).forEach(u => add(u, o.nombre));
    return out;
  },

  /* "nombre|url" por línea -> documents[] (solo gestor; no se publican). */
  parseDocumentos(texto) {
    return String(texto || '')
      .split(/\r?\n/)
      .map(l => l.split('|').map(x => String(x || '').trim()))
      .filter(p => p.length >= 2 && p[1])
      .map(p => ({ name: p[0] || 'Documento', url: p[1] }));
  },

  /* Lista separada por comas. */
  parseLista(texto) {
    return String(texto || '')
      .split(',')
      .map(x => x.trim())
      .filter(Boolean);
  },

  /** Meta título SEO: el guardado o, si está vacío, el propio título. */
  seoTitle(pub) {
    const p = pub || {};
    const meta = String((p.seo && p.seo.metaTitle) || '').trim();
    return meta || String(p.titulo || '').trim();
  },

  /** Guía para rellenar el SEO sin conocimientos técnicos. */
  _seoGuiaHtml(d) {
    const p = d || {};
    const titulo = this._esc(String(p.titulo || 'Título público').slice(0, 70));
    const extracto = this._esc(String(p.extracto || 'Resumen de la ficha').slice(0, 160));
    return `<div class="web-seo-guia">
      <p class="web-seo-guia-titulo">${Icons.search} SEO básico: no hace falta tocar nada</p>
      <p>La web ya genera estos datos sola. Si no sabes qué poner, deja los campos vacíos o con el valor automático:</p>
      <ul>
        <li><b>Título SEO</b> → título público: <i>${titulo}</i></li>
        <li><b>Descripción SEO</b> → extracto: <i>${extracto}</i></li>
        <li><b>URL canónica</b> → dominio + slug de la ficha.</li>
        <li><b>Imagen para redes</b> → portada de la publicación.</li>
        <li><b>Robots</b> → indexable si está marcada «Indexable»; si no, noindex.</li>
      </ul>
      <p>Escribe en los campos solo si quieres cambiar el resultado automático. Evita repetir palabras clave, listas de términos o textos genéricos.</p>
    </div>`;
  },

  /** Separador visual entre lo imprescindible y los datos opcionales. */
  _avanzadoIntroHtml() {
    return `<div class="web-avanzado-intro">
      <p class="web-avanzado-titulo">El resto es opcional <span class="web-avanzado-pill">Se completa solo</span></p>
      <p class="web-nota">Puedes guardar con el título, la descripción y la portada. Las secciones siguientes añaden fotos, vídeos y datos extra; usa la barra de arriba para abrir solo la que necesites.</p>
    </div>`;
  },

  /** Une nombres en español: «Luna», «Luna y Sol», «Luna, Sol y Nube». */
  _unirNombresGrupo(nombres) {
    const lista = (Array.isArray(nombres) ? nombres : []).map(n => String(n || '').trim()).filter(Boolean);
    if (!lista.length) return '';
    if (lista.length === 1) return lista[0];
    if (lista.length === 2) return lista[0] + ' y ' + lista[1];
    return lista.slice(0, -1).join(', ') + ' y ' + lista[lista.length - 1];
  },

  /** Título automático del grupo con los nombres de sus miembros. */
  _tituloGrupo(miembros) {
    return this._unirNombresGrupo((Array.isArray(miembros) ? miembros : []).map(m => m && m.nombre));
  },

  /** Slug automático del grupo: «luna-sol-y-nube». */
  _slugGrupo(miembros) {
    const partes = (Array.isArray(miembros) ? miembros : [])
      .map(m => this.normalizarSlug((m && m.nombre) || ''))
      .filter(Boolean);
    return this.normalizarSlug(partes.join('-'));
  },

  /** Todas las fotos públicas de las fichas de los miembros, sin duplicados. */
  _fotosGrupo(miembros) {
    const out = [];
    const vistos = {};
    (Array.isArray(miembros) ? miembros : []).forEach(m => {
      if (!m) return;
      const lista = [];
      const propia = String(m.foto || '').trim();
      if (propia) lista.push({ src: propia, alt: String(m.nombre || '').trim() });
      (Array.isArray(m.fotos) ? m.fotos : []).forEach(f => {
        const src = String((f && f.src) || f || '').trim();
        if (src) lista.push({ src, alt: String((f && f.alt) || m.nombre || '').trim() });
      });
      lista.forEach(f => {
        if (!f.src || vistos[f.src]) return;
        vistos[f.src] = true;
        out.push(f);
      });
    });
    return out;
  },

  /** Primera foto disponible de los miembros; misma regla que webPortadaGrupo. */
  _respaldoGrupo(miembros) {
    const ms = Array.isArray(miembros) ? miembros : [];
    for (let i = 0; i < ms.length; i++) {
      const foto = String((ms[i] && ms[i].foto) || '').trim();
      if (foto) return foto;
    }
    return '';
  },

  /** En una publicación virtual de grupo, la portada que llega ya es el respaldo:
   *  no se pinta en el campo como si fuera una portada propia. */
  _coverGrupoFormulario(d, miembros) {
    const cover = (d && d.media && d.media.coverImage) || {};
    const respaldo = this._respaldoGrupo(miembros);
    const src = String(cover.src || '').trim();
    if (!d.id && src && respaldo && src === respaldo) return Object.assign({}, cover, { src: '' });
    return cover;
  },

  /** Portada en la zona básica: URL, alt, subida directa y recorte cuadrado. */
  _portadaBasicaHtml(prefix, cover, id, hint, fallback, respaldoTexto, opciones) {
    const opts = opciones || {};
    const c = cover || {};
    const src = String(c.src || '').trim();
    // La API puede devolver un enlace de archivo de Drive (`/file/d/…/view`),
    // que no carga dentro de un <img>. La vista previa usa el thumbnail; el
    // campo conserva el enlace original y el guardado lo normaliza.
    const srcVista = src ? this.normalizarMediaUrl(src, 'portada') : '';
    const respaldo = String(fallback || '').trim();
    const vista = srcVista || respaldo;
    const altAuto = String(opts.altAuto || c.alt || '').trim();
    const altValor = String(c.alt || altAuto || '').trim();
    const requerida = !!opts.requerida;
    const icono = (typeof Icons !== 'undefined' && Icons.pencil) || '';
    const iconoSubir = (typeof Icons !== 'undefined' && Icons.upload) || '';
    const iconoFoto = (typeof Icons !== 'undefined' && Icons.eye) || '';
    const esRect = !!opts.rectangular;
    const editor = this._portadaEditorHtml(prefix, id, respaldo, esRect ? 'Aplicar recorte 4:3' : 'Usar imagen cuadrada', opts);
    const nota = src
      ? (esRect
        ? 'La web muestra la ficha en formato rectangular (4:3). Ajusta el encuadre para centrar al animal.'
        : 'La web la muestra en cuadrado. Puedes ajustar el encuadre cuando quieras.')
      : (respaldo
        ? 'Si no subes una, se usa ' + String(respaldoTexto || 'la foto de la ficha') + '.'
        : 'Sin portada. Añade una foto para que la publicación destaque al compartirla.');
    const foco = (c.focus && typeof c.focus === 'object') ? c.focus : {};
    const focoX = Number.isFinite(Number(foco.x)) ? Math.max(0, Math.min(100, Math.round(Number(foco.x)))) : 50;
    const focoY = Number.isFinite(Number(foco.y)) ? Math.max(0, Math.min(100, Math.round(Number(foco.y)))) : 50;
    return `<div class="web-cover-card ${vista ? 'tiene-imagen' : 'sin-imagen'}" id="${prefix}-cover-card" data-required="${requerida ? '1' : '0'}">
      <div class="web-cover-thumb">
        <img id="${prefix}-portada-actual" src="${this._esc(vista)}" alt="${this._esc(altValor || 'Portada')}" decoding="async"${vista ? '' : ' hidden'}>
        <span class="web-cover-placeholder" aria-hidden="true">${iconoFoto}</span>
      </div>
      <div class="web-cover-info">
        <p class="web-cover-title">Portada${requerida ? ' *' : ''}</p>
        <p class="web-cover-help">${requerida ? 'Obligatoria. ' : ''}${this._esc(nota)}</p>
        <div class="web-cover-actions">
          <button type="button" class="btn btn-primary btn-sm" data-action="subirPortadaWeb" data-arg0="${prefix}">${iconoSubir} ${src ? 'Cambiar foto' : 'Subir foto'}</button>
          ${vista ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="abrirAjustePortadaWeb" data-arg0="${prefix}">${icono} Ajustar imagen</button>` : ''}
        </div>
        <details class="web-cover-avanzado">
          <summary>Usar una URL o cambiar el texto para Google</summary>
          <div class="form-group"><label for="${prefix}-cover">URL de la imagen</label><input type="text" id="${prefix}-cover" class="form-input" value="${this._esc(src)}" placeholder="https://..."${opts.preview ? ' data-input="actualizarPreviewFinalFeliz"' : ''}><p class="web-slug-hint">${this._esc(hint || 'Si está vacía, se usa la imagen de la ficha.')}</p></div>
          <div class="form-group"><label for="${prefix}-cover-alt">Texto para Google (alt)</label><input type="text" id="${prefix}-cover-alt" class="form-input" value="${this._esc(altValor)}" placeholder="${this._esc(altAuto || 'Describe la imagen')}"><p class="web-slug-hint">Por defecto se usa el nombre.</p></div>
        </details>
        <input type="file" id="${prefix}-file-portada" accept="image/*" hidden data-change="subirMediaWeb" data-cpass="el" data-carg0="portada" data-carg1="${prefix}" data-carg2="${this._esc(id || '')}">
        <input type="hidden" id="${prefix}-cover-focus-x" value="${focoX}">
        <input type="hidden" id="${prefix}-cover-focus-y" value="${focoY}">
      </div>
    </div>
    ${editor}`;
  },

  /** Editor inline de recorte: ventana con la proporción elegida, centro y zoom. */
  _portadaEditorHtml(prefix, id, fallback, botonTexto, opciones) {
    const opts = opciones || {};
    const ratios = opts.ratio
      ? `<div class="form-group web-portada-editor-ratio"><label for="${prefix}-portada-ratio">Proporción</label><select id="${prefix}-portada-ratio" class="form-input"><option value="1.7777778">16:9</option><option value="1.3333333" selected>4:3</option><option value="1.5">3:2</option><option value="1">1:1</option><option value="0.75">4:3 vertical</option><option value="0.5625">9:16</option></select></div>`
      : '';
    return `<div class="web-portada-editor" id="${prefix}-portada-editor" data-fallback="${this._esc(fallback || '')}" hidden>
      <p class="web-nota">La zona clara es lo que se verá en la web. Arrastra sobre la foto o usa los controles. Si la publicación aún no está guardada, al aplicar se guardará un borrador para poder subir la imagen.</p>
      <div class="web-portada-editor-preview" id="${prefix}-portada-preview">
        <img id="${prefix}-portada-foto" alt="Vista previa del recorte">
        <span class="web-portada-editor-ventana" id="${prefix}-portada-ventana" aria-hidden="true"></span>
      </div>
      <div class="web-portada-editor-rangos">
        ${ratios}
        <div class="form-group"><label for="${prefix}-portada-x">Horizontal <span id="${prefix}-portada-x-val">50%</span></label><input type="range" id="${prefix}-portada-x" min="0" max="100" step="1" value="50"></div>
        <div class="form-group"><label for="${prefix}-portada-y">Vertical <span id="${prefix}-portada-y-val">50%</span></label><input type="range" id="${prefix}-portada-y" min="0" max="100" step="1" value="50"></div>
        <div class="form-group web-portada-editor-zoom"><label for="${prefix}-portada-zoom">Zoom <span id="${prefix}-portada-zoom-val">100%</span></label><input type="range" id="${prefix}-portada-zoom" min="100" max="300" step="5" value="100"></div>
      </div>
      <div class="web-portada-editor-acciones">
        <button type="button" class="btn btn-primary btn-sm" data-action="aplicarAjustePortadaWeb" data-arg0="${prefix}" data-arg1="${this._esc(id || '')}">${this._esc(botonTexto || 'Aplicar recorte')}</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="centrarAjustePortadaWeb" data-arg0="${prefix}">Centrar</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="cerrarAjustePortadaWeb" data-arg0="${prefix}">Cancelar</button>
      </div>
    </div>`;
  },

  /** URL directa (lh3) que permite recortar la imagen en un canvas. */
  _portadaSrcRecorte(src) {
    const s = String(src || '').trim();
    if (!/(?:drive|docs)\.google\.com|googleusercontent\.com/i.test(s)) return s;
    const m = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || s.match(/\/d\/([A-Za-z0-9_-]{10,})/);
    if (!m) return s;
    return 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(m[1]) + '=w1600';
  },

  /** Recorta la imagen a la proporción indicada (1 = cuadrado). Devuelve '' si no puede. */
  async _recortarPortadaCuadrada(src, x, y, zoom, ratio) {
    const img = await CropUtils.cargarImagen(src);
    const W = img && Number(img.naturalWidth);
    const H = img && Number(img.naturalHeight);
    if (!(W > 0) || !(H > 0)) return '';
    const r = CropUtils.rectRecorte(W, H, (ratio === undefined || ratio === null || ratio === '') ? 1 : ratio, x, y, zoom);
    if (!r) return '';
    // `auto` conserva el PNG si la imagen tiene transparencia; si no, JPEG.
    return CropUtils.recortarCanvas(img, r, { maxLado: 1200, calidad: 0.92, formato: 'auto' });
  },

  _webPortadaEstado(prefijo) {
    const st = this._portadaAjuste;
    return st && st.prefijo === prefijo ? st : null;
  },

  _webPortadaPintar(prefijo) {
    const st = this._webPortadaEstado(prefijo);
    const foto = document.getElementById(prefijo + '-portada-foto');
    const ventana = document.getElementById(prefijo + '-portada-ventana');
    if (!st || !foto || !ventana) return;
    const W = Number(foto.naturalWidth);
    const H = Number(foto.naturalHeight);
    if (!(W > 0) || !(H > 0)) { ventana.style.display = 'none'; return; }
    const r = CropUtils.rectRecorte(W, H, (st && st.ratio) || 1, st.x, st.y, st.zoom);
    if (!r) return;
    ventana.style.display = 'block';
    ventana.style.left = (r.left / W * 100) + '%';
    ventana.style.top = (r.top / H * 100) + '%';
    ventana.style.width = (r.width / W * 100) + '%';
    ventana.style.height = (r.height / H * 100) + '%';
  },

  _webPortadaControles(prefijo) {
    const st = this._webPortadaEstado(prefijo);
    if (!st) return;
    const x = Math.round(st.x);
    const y = Math.round(st.y);
    const z = Math.round(st.zoom);
    const rx = document.getElementById(prefijo + '-portada-x');
    const ry = document.getElementById(prefijo + '-portada-y');
    const rz = document.getElementById(prefijo + '-portada-zoom');
    if (rx) rx.value = x;
    if (ry) ry.value = y;
    if (rz) rz.value = z;
    const lx = document.getElementById(prefijo + '-portada-x-val');
    const ly = document.getElementById(prefijo + '-portada-y-val');
    const lz = document.getElementById(prefijo + '-portada-zoom-val');
    if (lx) lx.textContent = x + '%';
    if (ly) ly.textContent = y + '%';
    if (lz) lz.textContent = z + '%';
    this._webPortadaPintar(prefijo);
  },

  _webPortadaBind(prefijo) {
    const preview = document.getElementById(prefijo + '-portada-preview');
    if (!preview || preview.dataset.bound === '1') return;
    preview.dataset.bound = '1';
    const rx = document.getElementById(prefijo + '-portada-x');
    const ry = document.getElementById(prefijo + '-portada-y');
    const rz = document.getElementById(prefijo + '-portada-zoom');
    const rr = document.getElementById(prefijo + '-portada-ratio');
    if (rx) rx.addEventListener('input', () => this._webPortadaSet(prefijo, rx.value, ry ? ry.value : 50));
    if (ry) ry.addEventListener('input', () => this._webPortadaSet(prefijo, rx ? rx.value : 50, ry.value));
    if (rz) rz.addEventListener('input', () => this._webPortadaZoom(prefijo, rz.value));
    if (rr) rr.addEventListener('change', () => {
      const st = this._webPortadaEstado(prefijo);
      if (!st) return;
      const ratio = Number(rr.value) || 1;
      if (Math.abs(ratio - Number(st.ratio || 1)) > 0.001) {
        st.ratio = ratio;
        st.cambiado = true;
      }
      this._webPortadaPintar(prefijo);
    });
    let arrastrando = false;
    const fijar = ev => {
      const r = preview.getBoundingClientRect();
      if (!r.width || !r.height) return;
      this._webPortadaSet(prefijo, ((ev.clientX - r.left) / r.width) * 100, ((ev.clientY - r.top) / r.height) * 100);
    };
    preview.addEventListener('pointerdown', ev => {
      if (ev.button !== 0) return;
      arrastrando = true;
      try { preview.setPointerCapture(ev.pointerId); } catch (e) { /* navegador antiguo */ }
      fijar(ev);
      ev.preventDefault();
    });
    preview.addEventListener('pointermove', ev => { if (arrastrando) fijar(ev); });
    const soltar = () => { arrastrando = false; };
    preview.addEventListener('pointerup', soltar);
    preview.addEventListener('pointercancel', soltar);
  },

  _webPortadaSet(prefijo, x, y) {
    const st = this._webPortadaEstado(prefijo);
    if (!st) return;
    const nx = Math.max(0, Math.min(100, Math.round(Number(x) || 0)));
    const ny = Math.max(0, Math.min(100, Math.round(Number(y) || 0)));
    if (nx !== st.x || ny !== st.y) st.cambiado = true;
    st.x = nx;
    st.y = ny;
    this._webPortadaControles(prefijo);
  },

  _webPortadaZoom(prefijo, z) {
    const st = this._webPortadaEstado(prefijo);
    if (!st) return;
    const nz = Math.max(100, Math.min(300, Math.round(Number(z) || 100)));
    if (nz !== st.zoom) st.cambiado = true;
    st.zoom = nz;
    this._webPortadaControles(prefijo);
  },

  async abrirAjustePortadaWeb(prefijo, srcOverride, ratioOverride) {
    const p = prefijo || 'web';
    const editor = document.getElementById(p + '-portada-editor');
    if (!editor) return;
    const input = document.getElementById(p + '-cover');
    const fallback = String(editor.getAttribute('data-fallback') || '').trim();
    const src = String(srcOverride || (input && input.value) || fallback || '').trim();
    if (!src) { this._snack('Añade una imagen antes de ajustar', 'warning'); return; }
    const ratioSel = document.getElementById(p + '-portada-ratio');
    let ratio = (ratioOverride === undefined || ratioOverride === null || ratioOverride === '') ? null : Number(ratioOverride);
    if (!ratio && ratioSel) ratio = Number(ratioSel.value) || null;
    if (!ratio) ratio = 1;
    if (ratioSel && ratioSel.options) {
      for (let i = 0; i < ratioSel.options.length; i++) {
        if (Math.abs(Number(ratioSel.options[i].value) - ratio) < 0.001) {
          ratio = Number(ratioSel.options[i].value);
          ratioSel.value = ratioSel.options[i].value;
          break;
        }
      }
    }
    const fx = document.getElementById(p + '-cover-focus-x');
    const fy = document.getElementById(p + '-cover-focus-y');
    const x0 = fx && Number.isFinite(Number(fx.value)) ? Math.max(0, Math.min(100, Math.round(Number(fx.value)))) : 50;
    const y0 = fy && Number.isFinite(Number(fy.value)) ? Math.max(0, Math.min(100, Math.round(Number(fy.value)))) : 50;
    const estado = { prefijo: p, src: this._portadaSrcRecorte(src), x: x0, y: y0, zoom: 100, ratio: ratio, cambiado: false };
    this._portadaAjuste = estado;
    // Las fotos de Drive pueden fallar por CORS en el canvas. Se piden al
    // backend en base64 y se recortan desde un data URL.
    if (/(?:drive|docs)\.google\.com|googleusercontent\.com/i.test(src)) {
      try {
        const r = await API.leerMediaWeb({ url: src });
        const d = (r && r.data) || {};
        if (d.base64) estado.src = 'data:' + (d.mime || 'image/jpeg') + ';base64,' + d.base64;
      } catch (e) { /* se queda la URL directa como respaldo */ }
    }
    // Cerrar el editor anula el estado y abrir otra imagen lo sustituye por
    // un objeto nuevo. Si el formulario se cerró y se volvió a abrir, el
    // editor viejo ya no está en el documento. En ambos casos la respuesta
    // vieja termina aquí y no toca la foto ni vuelve a abrir el editor.
    if (this._portadaAjuste !== estado || editor.isConnected === false) return;
    const foto = document.getElementById(p + '-portada-foto');
    if (foto) {
      foto.crossOrigin = 'anonymous';
      foto.addEventListener('load', () => this._webPortadaPintar(p), { once: true });
      foto.src = estado.src;
    }
    this._webPortadaControles(p);
    this._webPortadaBind(p);
    editor.hidden = false;
    if (typeof editor.scrollIntoView === 'function') editor.scrollIntoView({ block: 'nearest' });
  },

  centrarAjustePortadaWeb(prefijo) {
    const p = prefijo || 'web';
    const st = this._webPortadaEstado(p);
    if (!st) return;
    if (st.x !== 50 || st.y !== 50 || st.zoom !== 100) st.cambiado = true;
    st.x = 50;
    st.y = 50;
    st.zoom = 100;
    this._webPortadaControles(p);
  },

  /**
   * Si el usuario ajustó el encuadre y pulsa Guardar sin pulsar «Aplicar
   * recorte», aplica el recorte antes de leer el formulario. Si falla, el
   * guardado se detiene para no guardar la portada anterior sin avisar.
   */
  async _aplicarRecortePendienteAntesDeGuardar(form) {
    let vueltas = 0;
    while (this._portadaAplicando && vueltas < 600) {
      await new Promise(resolve => setTimeout(resolve, 100));
      vueltas += 1;
    }
    const st = this._portadaAjuste;
    if (!st || !st.cambiado) return true;
    const p = st.prefijo;
    const editor = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById(p + '-portada-editor') : null;
    if (!editor || editor.hidden || editor.isConnected === false) return true;
    if (form && typeof form.contains === 'function' && !form.contains(editor)) return true;
    const btn = form && typeof form.querySelector === 'function'
      ? form.querySelector(`[data-action="aplicarAjustePortadaWeb"][data-arg0="${p}"]`)
      : null;
    const pubId = btn ? String(btn.getAttribute('data-arg1') || '') : '';
    this._snack('Aplicando el recorte antes de guardar…');
    await this.aplicarAjustePortadaWeb(p, pubId);
    return !this._webPortadaEstado(p);
  },

  cerrarAjustePortadaWeb(prefijo) {
    const p = prefijo || 'web';
    const editor = document.getElementById(p + '-portada-editor');
    if (editor) editor.hidden = true;
    if (this._portadaAjuste && this._portadaAjuste.prefijo === p) this._portadaAjuste = null;
  },

  /** Guarda un borrador si la publicación aún no tiene id, para poder subir la portada. */
  async _guardarBorradorPortadaWeb(prefijo) {
    const p = prefijo || 'web';
    const editor = document.getElementById(p + '-portada-editor');
    const form = editor && typeof editor.closest === 'function' ? editor.closest('form') : null;
    const accion = form && form.getAttribute('data-submit');
    if (!form || !accion) throw new Error('No se encontró el formulario de la publicación');
    let res;
    if (accion === 'saveWebAnimal') {
      const animalId = form.getAttribute('data-sarg0');
      if (!animalId) throw new Error('No se encontró el animal de la publicación');
      const datos = this._leerFormAnimal();
      datos.estado_publicacion = 'borrador';
      res = await API.saveWebAnimal({ animal_id: animalId, ...datos });
    } else if (accion === 'saveWebEvento') {
      const datos = this._leerFormEvento();
      datos.estado_publicacion = 'borrador';
      const idForm = form.getAttribute('data-sarg0') || '';
      res = await API.saveWebEvento(Object.assign({}, idForm ? { id: idForm } : {}, datos));
    } else if (accion === 'saveWebFinalFeliz') {
      const datos = this._leerFormFinalFeliz('borrador');
      const idForm = form.getAttribute('data-sarg0') || '';
      res = await API.saveWebEvento(Object.assign({}, idForm ? { id: idForm } : {}, datos));
    } else {
      throw new Error('Este formulario no se puede guardar como borrador');
    }
    const id = res && res.data && res.data.id;
    if (!id) throw new Error((res && res.error) || 'No se pudo guardar el borrador');
    // El formulario sigue abierto: enlázalo al id nuevo para el guardado final.
    if (accion === 'saveWebEvento' || accion === 'saveWebFinalFeliz') form.setAttribute('data-sarg0', id);
    // El borrador ya cambió la versión: el guardado final debe usar la nueva.
    const nuevaVersion = res && res.data ? res.data.version : undefined;
    if (nuevaVersion !== undefined && nuevaVersion !== null && nuevaVersion !== '') {
      const oculto = form.querySelector('input[type="hidden"][id$="-version"]');
      if (oculto) oculto.value = nuevaVersion;
    }
    const btns = form.querySelectorAll('[data-action="aplicarAjustePortadaWeb"]');
    for (let i = 0; i < btns.length; i++) btns[i].setAttribute('data-arg1', id);
    const uploads = form.querySelectorAll('[data-carg2]');
    for (let i = 0; i < uploads.length; i++) uploads[i].setAttribute('data-carg2', id);
    return id;
  },

  async aplicarAjustePortadaWeb(prefijo, publicacionId) {
    const p = prefijo || 'web';
    const st = this._webPortadaEstado(p);
    if (!st || this._portadaAplicando) return;
    this._portadaAplicando = true;
    try {
      let pubId = publicacionId;
      if (!pubId) {
        this._snack('Guardando un borrador para subir la portada…');
        pubId = await this._guardarBorradorPortadaWeb(p);
      }
      const esGaleria = String(p || '').indexOf('webg') === 0;
      const ratio = (st && st.ratio) || 1;
      this._snack(esGaleria ? 'Recortando la foto…' : 'Recortando la portada…');
      const dataUrl = await this._recortarPortadaCuadrada(st.src, st.x, st.y, st.zoom, ratio);
      const mime = String(dataUrl).indexOf('data:image/png') === 0 ? 'image/png' : 'image/jpeg';
      const nombre = (esGaleria ? 'galeria-recorte-' : (Math.abs(ratio - 1) < 0.01 ? 'portada-cuadrada-' : 'portada-rectangular-')) + Date.now() + (mime === 'image/png' ? '.png' : '.jpg');
      const tipoSubida = esGaleria ? 'galeria' : 'portada';
      const res = await API.subirMediaWeb(pubId, tipoSubida, dataUrl, nombre, mime);
      const d = (res && res.data) || {};
      if (!d.url) throw new Error((res && res.error) || 'El backend no devolvió la URL');
      if (esGaleria) {
        const destino = this._galeriaCrop || { prefijo: 'web', idx: -1 };
        const prefijoGal = destino.prefijo || 'web';
        const items = this._leerGaleriaItems(prefijoGal);
        const idx = Number(destino.idx);
        const alt = (idx >= 0 && items[idx] && items[idx].alt) ? items[idx].alt : this._altBasePublicacion(prefijoGal);
        if (idx >= 0 && idx < items.length) {
          items[idx] = Object.assign({}, items[idx], { src: d.url, alt: alt || items[idx].alt || '' });
        } else {
          items.push({ src: d.url, alt: alt || '', caption: '' });
        }
        this._escribirGaleriaItems(prefijoGal, items);
        this._galeriaCrop = null;
        this.cerrarAjustePortadaWeb(p);
        this._snack('Foto recortada. Guarda la publicación para aplicarla.');
        return;
      }
      const campo = document.getElementById(p + '-cover');
      if (campo) campo.value = d.url;
      const fx = document.getElementById(p + '-cover-focus-x');
      const fy = document.getElementById(p + '-cover-focus-y');
      if (fx) fx.value = String(Math.round(st.x));
      if (fy) fy.value = String(Math.round(st.y));
      const alt = document.getElementById(p + '-cover-alt');
      if (alt && !String(alt.value || '').trim()) alt.value = this._altBasePublicacion(p) || 'Portada de la publicación';
      const actual = document.getElementById(p + '-portada-actual');
      if (actual) { actual.src = d.url; actual.hidden = false; }
      this._pintarMediaFormulario(p);
      if (typeof document !== 'undefined' && document.querySelector('form[data-submit="saveWebFinalFeliz"]')) this.actualizarPreviewFinalFeliz();
      this.cerrarAjustePortadaWeb(p);
      this._snack('Portada recortada' + (Math.abs(ratio - 1) < 0.01 ? ' en cuadrado' : ' en 4:3') + '. Guarda la publicación para aplicarla.');
    } catch (err) {
      this._snackErr(err, 'No se pudo aplicar la portada: ' + this._errTexto(err));
    } finally {
      this._portadaAplicando = false;
    }
  },

  estadoLabel(estado) {
    const m = { publicado: 'Publicado', borrador: 'Borrador', privado: 'Privado (interno)', oculto: 'Oculto', retirado: 'Retirado', sin_publicar: 'Sin publicar' };
    return m[estado] || 'Sin publicar';
  },

  /** Vocabulario público del animal (D1). `urgente` nunca es estado. */
  _estadoPublicoLabel(estado) {
    const m = { en_adopcion: 'En adopción', en_acogida: 'En acogida', reservado: 'Reservado', adoptado: 'Adoptado', cerrado: 'Cerrado' };
    return m[estado] || String(estado || '').replace(/_/g, ' ') || 'En adopción';
  },

  _heredadoItem(nombre, valor) {
    return `<div class="web-heredado-item"><span class="web-heredado-clave">${this._esc(nombre)}</span><span class="web-heredado-valor">${this._esc(valor || '—')}</span></div>`;
  },

  _heredadoBool(valor, si, no) {
    const normalizado = String(valor == null ? '' : valor).toLowerCase();
    if (!normalizado) return 'Sin dato';
    if (normalizado === 'no' || normalizado === 'false' || normalizado === '0') return no;
    return si;
  },

  estadoCls(estado) {
    const m = { publicado: 'aprobada', borrador: 'pendiente', privado: 'pendiente', oculto: 'descartada', retirado: 'descartada' };
    return m[estado] || '';
  },

  /** Animales que YA tienen publicación web (es lo único que se lista). */
  publicacionesAnimales(lista) {
    return (lista || []).filter(a => a && a.publicacion_id);
  },

  /** Animal web que la web pública pinta en «Finales felices»: publicado y con
   *  estado público adoptado o categoría «Adoptados» (la misma regla que el canal). */
  esAnimalFinalFeliz(a) {
    if (!a) return false;
    const estado = String(a.estado_publico || '').toLowerCase();
    const cat = this._normalizarTexto(a.categoria || '').trim();
    return estado === 'adoptado' || cat === 'adoptados' || cat === 'adoptado';
  },

  animalesFinalFelizPublicados(lista) {
    return (lista || this.animales || []).filter(a => a && a.estado_publicacion === 'publicado' && this.esAnimalFinalFeliz(a));
  },

  /**
   * Candidatos del selector "Nueva publicación": animales sin publicación y
   * que no pertenecen a un grupo con publicación viva (exclusividad 1:1; si
   * salieran sueltos, el backend los rechazaría al publicar).
   */
  animalesSinPublicacion(lista) {
    return (lista || []).filter(a => a && !a.publicacion_id && !a.grupo_publicado);
  },

  /** Miembros de un grupo ya publicado: no se ofrecen sueltos, pero se avisa. */
  animalesEnGrupoVigente(lista) {
    return (lista || []).filter(a => a && !a.publicacion_id && !!a.grupo_publicado);
  },

  // ==================== ACCIONES DE UI (desde Dashboard) ====================

  // ==================== CACHÉ LOCAL Y BORRADORES ====================
  // El contenido del gestor es público; guardarlo en el navegador permite
  // pintar el listado al instante y revalidar después. Se borra al cerrar
  // sesión porque usa el prefijo `gn_cache_` (Auth._clearUserData).
  _cacheClave: 'gn_cache_web_cms_v1',
  _cacheMaxMs: 5 * 60 * 1000,
  _cacheMaxChars: 1500000,

  _cacheLeer() {
    try {
      const raw = localStorage.getItem(this._cacheClave);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || !o.t || (Date.now() - o.t) > this._cacheMaxMs) return null;
      return o;
    } catch (e) { return null; }
  },

  _cacheGuardar() {
    try {
      const datos = {
        t: Date.now(),
        resumen: this.resumen || null,
        animales: this.animales || [],
        eventos: this.eventos || [],
        grupos: this.grupos || [],
        paginacion: this.paginacionAnimales || null,
        filtroServidor: !!this._filtroServidor
      };
      const json = JSON.stringify(datos);
      if (json.length > this._cacheMaxChars) return;
      localStorage.setItem(this._cacheClave, json);
    } catch (e) { /* sin espacio o modo privado: se sigue sin caché */ }
  },

  _cacheLimpiar() {
    try { localStorage.removeItem(this._cacheClave); } catch (e) {}
  },

  /** Refresco instantáneo entre pestañas del mismo navegador. */
  _initCanal() {
    if (this._canal || typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return;
    try {
      this._canal = new BroadcastChannel('gn-web-cms');
      this._canal.onmessage = (ev) => {
        if (!ev.data || ev.data.tipo !== 'guardado') return;
        if (this._refrescoSyncBloqueado()) return;
        this._cacheLimpiar();
        this.refrescarDesdeSync();
      };
    } catch (e) { this._canal = null; }
  },

  _avisarGuardado() {
    this._cacheLimpiar();
    try { if (this._canal) this._canal.postMessage({ tipo: 'guardado', t: Date.now() }); } catch (e) {}
  },

  /** Tipo del formulario, para separar los borradores de publicaciones nuevas. */
  _tipoBorrador(form) {
    const accion = (form && form.getAttribute('data-submit')) || '';
    if (accion === 'saveWebEvento') {
      if (this._valorCampoFormulario(form, 'we-tipo') === 'evento') return 'evento';
      const categoria = this._normalizarTexto(this._valorCampoFormulario(form, 'we-categoria') || '');
      return categoria === 'prensa' ? 'prensa' : 'recuerdo';
    }
    if (accion === 'saveWebFinalFeliz') return 'final_feliz';
    if (accion === 'saveEventoVoluntariado') return 'voluntariado';
    if (accion === 'saveWebAnimal') return 'animal';
    if (accion === 'guardarGrupoWeb') return 'grupo';
    return 'web';
  },

  _valorCampoFormulario(form, id) {
    let el = null;
    if (form && typeof form.querySelector === 'function') el = form.querySelector('#' + id);
    if (!el && typeof document !== 'undefined' && typeof document.getElementById === 'function') el = document.getElementById(id);
    return el ? String(el.value || '').trim() : '';
  },

  // Un borrador por formulario. Al reabrir se ofrece restaurarlo; el guardado
  // correcto lo borra. La clave usa `gn_cache_` para limpiarse al cerrar sesión.
  // Las publicaciones nuevas añaden su tipo: evento, recuerdo y prensa comparten
  // acción (`saveWebEvento`) y no deben compartir borrador.
  _claveBorrador(form) {
    const accion = (form && form.getAttribute('data-submit')) || 'web';
    const id = (form && form.getAttribute('data-sarg0')) || 'nuevo';
    if (id === 'nuevo') return 'gn_cache_web_draft_' + accion + '_' + this._tipoBorrador(form) + '_nuevo';
    return 'gn_cache_web_draft_' + accion + '_' + id;
  },

  /** Clave antigua de una publicación nueva (sin tipo), solo para recuperar borradores previos. */
  _claveBorradorLegacy(form) {
    const accion = (form && form.getAttribute('data-submit')) || 'web';
    const id = (form && form.getAttribute('data-sarg0')) || 'nuevo';
    return id === 'nuevo' ? 'gn_cache_web_draft_' + accion + '_nuevo' : '';
  },

  /** ¿El borrador antiguo es del mismo tipo que el formulario abierto? */
  _borradorDeEsteTipo(form, datos) {
    const accion = (form && form.getAttribute('data-submit')) || '';
    if (accion !== 'saveWebEvento') return true;
    const tipoDato = String((datos && datos['we-tipo']) || '').trim();
    const tipoForm = this._tipoBorrador(form);
    if (tipoForm === 'evento') return tipoDato === 'evento';
    if (tipoDato !== 'recuerdo') return false;
    const esPrensa = this._normalizarTexto((datos && datos['we-categoria']) || '') === 'prensa';
    return tipoForm === 'prensa' ? esPrensa : !esPrensa;
  },

  _borrarBorradorLegacy(form) {
    const legado = form ? this._claveBorradorLegacy(form) : '';
    if (!legado || legado === this._borradorClaveActual) return;
    try {
      const raw = localStorage.getItem(legado);
      if (!raw) return;
      const guardado = JSON.parse(raw);
      // El borrador antiguo de otro tipo se conserva para su formulario.
      if (guardado && guardado.datos && !this._borradorDeEsteTipo(form, guardado.datos)) return;
      localStorage.removeItem(legado);
    } catch (e) {}
  },

  _serializarFormulario(form) {
    const out = {};
    if (!form) return out;
    form.querySelectorAll('input,select,textarea').forEach((el) => {
      if (!el.id || el.type === 'file') return;
      // Los campos "pegar URL" de las tarjetas de media son transitorios: se
      // vacían al añadir el archivo y no forman parte de lo que se guarda.
      if (/-url-add$/.test(el.id)) return;
      // La versión de concurrencia la pone el servidor; no debe persistir en
      // borradores locales ni restaurarse, porque provocaría VERSION_CONFLICT.
      if (el.type === 'hidden' && /-version$/.test(el.id)) return;
      // El tipo de publicación lo fija el formulario abierto: un borrador no lo cambia.
      if (el.id === 'we-tipo') return;
      out[el.id] = (el.type === 'checkbox' || el.type === 'radio') ? (el.checked ? '1' : '0') : String(el.value || '');
    });
    return out;
  },

  _borradorDifiere(a, b) {
    const claves = Object.keys(a || {});
    for (let i = 0; i < claves.length; i++) {
      const k = claves[i];
      if (String((a || {})[k]) !== String((b || {})[k])) return true;
    }
    return false;
  },

  /** ¿El formulario de publicación abierto tiene cambios sin guardar? */
  _hayCambiosSinGuardar() {
    const form = this._borradorForm;
    if (!form || !form.isConnected || !this._borradorBase) return false;
    return this._borradorDifiere(this._serializarFormulario(form), this._borradorBase);
  },

  _initBorradorFormulario() {
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
    const form = document.querySelector('#form-body form');
    if (!form || form.dataset.borradorInit === '1') return;
    form.dataset.borradorInit = '1';
    this._borradorForm = form;
    this._borradorClaveActual = this._claveBorrador(form);
    this._borradorBase = this._serializarFormulario(form);
    this._borradorPendiente = null;
    this._initEstadoBorrador(form);
    this._initContadores(form);
    try {
      let raw = localStorage.getItem(this._borradorClaveActual);
      const legado = this._claveBorradorLegacy(form);
      if (!raw && legado && legado !== this._borradorClaveActual) {
        const rawLegado = localStorage.getItem(legado);
        const guardadoLegado = rawLegado ? JSON.parse(rawLegado) : null;
        if (guardadoLegado && guardadoLegado.datos && this._borradorDeEsteTipo(form, guardadoLegado.datos)) raw = rawLegado;
      }
      const guardado = raw ? JSON.parse(raw) : null;
      if (guardado && guardado.datos && this._borradorDifiere(guardado.datos, this._borradorBase)) {
        this._mostrarBannerBorrador(form, guardado);
      }
    } catch (e) {}
    const auto = () => {
      clearTimeout(this._borradorTimer);
      this._borradorTimer = setTimeout(() => this._guardarBorrador(), 900);
    };
    form.addEventListener('input', auto);
    form.addEventListener('change', auto);
    form.addEventListener('keydown', (ev) => { this._atajoGuardado(ev, form); });
  },

  _guardarBorrador() {
    const form = this._borradorForm;
    const clave = this._borradorClaveActual;
    if (!form || !clave || !form.isConnected) return;
    const datos = this._serializarFormulario(form);
    if (!this._borradorDifiere(datos, this._borradorBase)) {
      try { localStorage.removeItem(clave); } catch (e) {}
      this._pintarEstadoBorrador('');
      return;
    }
    try {
      localStorage.setItem(clave, JSON.stringify({ t: Date.now(), datos }));
      this._borrarBorradorLegacy(form);
      this._pintarEstadoBorrador('Borrador local guardado. Se borra al guardar.');
    } catch (e) {
      this._pintarEstadoBorrador('No se pudo guardar el borrador local.');
    }
  },

  _limpiarBorrador() {
    clearTimeout(this._borradorTimer);
    this._borradorTimer = null;
    if (this._borradorClaveActual) { try { localStorage.removeItem(this._borradorClaveActual); } catch (e) {} }
    this._borrarBorradorLegacy(this._borradorForm);
    this._borradorPendiente = null;
    this._quitarBannerBorrador();
    this._pintarEstadoBorrador('');
  },

  _haceTexto(ts) {
    const min = Math.max(0, Math.round((Date.now() - Number(ts || 0)) / 60000));
    if (min < 1) return 'hace menos de un minuto';
    if (min === 1) return 'hace 1 minuto';
    if (min < 60) return 'hace ' + min + ' minutos';
    const h = Math.round(min / 60);
    return h === 1 ? 'hace 1 hora' : 'hace ' + h + ' horas';
  },

  _mostrarBannerBorrador(form, guardado) {
    this._quitarBannerBorrador();
    this._borradorPendiente = guardado;
    const div = document.createElement('div');
    div.className = 'web-draft-banner';
    div.id = 'web-draft-banner';
    div.innerHTML = '<span>Hay un borrador sin guardar (' + this._esc(this._haceTexto(guardado.t)) + ').</span>' +
      '<div><button type="button" class="btn btn-sm btn-primary" data-borrador="restaurar">Restaurar</button>' +
      '<button type="button" class="btn btn-sm btn-outline-green" data-borrador="descartar">Descartar</button></div>';
    const destino = form.querySelector('.pub-form-main') || form;
    destino.insertBefore(div, destino.firstChild);
    div.addEventListener('click', (e) => {
      const b = e.target.closest('[data-borrador]');
      if (!b) return;
      if (b.getAttribute('data-borrador') === 'restaurar') this._restaurarBorrador();
      else this._descartarBorrador();
    });
  },

  _quitarBannerBorrador() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const el = document.getElementById('web-draft-banner');
    if (el) el.remove();
  },

  _restaurarBorrador() {
    const form = this._borradorForm;
    const b = this._borradorPendiente;
    if (!form || !b || !b.datos) { this._quitarBannerBorrador(); return; }
    Object.keys(b.datos).forEach((id) => {
      const el = document.getElementById(id);
      if (!el || !form.contains(el)) return;
      // La versión de control de concurrencia debe venir siempre del servidor,
      // nunca de un borrador local antiguo (provocaría VERSION_CONFLICT al guardar).
      if (el.type === 'hidden' && /-version$/.test(id)) return;
      // El tipo de publicación del formulario abierto no se toca al restaurar.
      if (id === 'we-tipo') return;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = b.datos[id] === '1';
      else el.value = b.datos[id];
    });
    form.querySelectorAll('[data-html-editor]').forEach((ed) => {
      const surface = ed.querySelector('.html-editor-surface');
      const source = ed.querySelector('.html-editor-source');
      if (surface && source) surface.innerHTML = source.value;
    });
    form.querySelectorAll('[maxlength],[data-max]').forEach((el) => this._pintarContador(el));
    this._actualizarEstadosSecciones(form);
    this._actualizarResumenEvento(form);
    this._borradorPendiente = null;
    this._quitarBannerBorrador();
    this._snack('Borrador restaurado. Revisa los cambios y guarda.');
    this._pintarEstadoBorrador('Borrador restaurado. Guarda para aplicarlo.');
  },

  _descartarBorrador() {
    if (this._borradorClaveActual) { try { localStorage.removeItem(this._borradorClaveActual); } catch (e) {} }
    this._borrarBorradorLegacy(this._borradorForm);
    this._borradorPendiente = null;
    this._quitarBannerBorrador();
    this._pintarEstadoBorrador('');
  },

  /** Estado discreto del autoguardado, junto al pie del formulario. */
  _initEstadoBorrador(form) {
    if (!form || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    if (typeof document.getElementById === 'function' && document.getElementById('web-draft-estado')) return;
    const acciones = form.querySelector('.form-actions');
    if (!acciones || !acciones.parentNode) return;
    const p = document.createElement('p');
    p.id = 'web-draft-estado';
    p.className = 'web-draft-estado';
    p.setAttribute('aria-live', 'polite');
    acciones.parentNode.insertBefore(p, acciones);
  },

  _pintarEstadoBorrador(texto) {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const el = document.getElementById('web-draft-estado');
    if (el) el.textContent = texto || '';
  },

  /** Ctrl/Cmd+S guarda el formulario abierto sin abrir el diálogo del navegador. */
  _atajoGuardado(ev, form) {
    if (!ev || !(ev.ctrlKey || ev.metaKey) || String(ev.key || '').toLowerCase() !== 's') return false;
    if (!form || typeof form.requestSubmit !== 'function') return false;
    ev.preventDefault();
    form.requestSubmit();
    return true;
  },

  /** Contador bajo cada campo con `maxlength` (títulos y metadatos SEO). */
  _initContadores(form) {
    if (!form || typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    form.querySelectorAll('[maxlength],[data-max]').forEach((el) => {
      if (!el.id) return;
      const max = Number(el.getAttribute('maxlength') || el.getAttribute('data-max'));
      if (!max) return;
      const p = document.createElement('p');
      p.className = 'web-contador';
      p.setAttribute('data-contador', el.id);
      el.insertAdjacentElement('afterend', p);
      el.addEventListener('input', () => this._pintarContador(el));
      this._pintarContador(el);
    });
  },

  _pintarContador(el) {
    if (!el || !el.id) return;
    if (typeof document === 'undefined' || typeof document.querySelector !== 'function') return;
    const p = document.querySelector('[data-contador="' + el.id + '"]');
    if (!p) return;
    const max = Number(el.getAttribute('maxlength') || el.getAttribute('data-max')) || 0;
    const n = String(el.value || '').length;
    p.textContent = n + ' / ' + max;
    p.className = 'web-contador' + (max && n > max ? ' web-contador--alto' : '');
  },

  async render(el) {
    if (!el) return;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard.puedeAccederPagina === 'function' && !Dashboard.puedeAccederPagina('web-publicaciones')) {
      Dashboard._sinPermisoPage(el);
      Dashboard.injectIcons();
      return;
    }
    // Restaura pestaña, filtro y orden desde la URL (si los trae).
    this._restaurarEstadoUrl();
    if (this._soloAnimalesWeb()) this.tab = 'animal';
    // Pintado inmediato: si hay caché local reciente se pinta al instante y
    // se revalida después; si no, queda el esqueleto mientras llega la red.
    this.error = '';
    const cache = this._cacheLeer();
    if (cache) {
      this.resumen = cache.resumen || null;
      this.animales = Array.isArray(cache.animales) ? cache.animales : [];
      this.eventos = Array.isArray(cache.eventos) ? cache.eventos : [];
      this.grupos = Array.isArray(cache.grupos) ? cache.grupos : [];
      if (cache.paginacion) this.paginacionAnimales = cache.paginacion;
      this._filtroServidor = !!cache.filtroServidor;
      this._cargado = true;
    }
    if (this._soloAnimalesWeb()) {
      this.tab = 'animal';
      this.eventos = [];
      this.grupos = [];
    }
    this._cargando = !cache;
    this._mostrandoCache = !!cache;
    this._initCanal();
    el.innerHTML = this._html();
    if (typeof Dashboard !== 'undefined' && Dashboard.injectIcons) Dashboard.injectIcons();
    // Con caché en pantalla la carga es una revalidación en segundo plano: si
    // tarda más de 1,5 s se avisa con el indicador discreto.
    await (cache ? this._conIndicadorRecarga(() => this.cargarEsencial()) : this.cargarEsencial());
    this._cargando = false;
    const soloWeb = this._soloAnimalesWeb();
    // Grupos y eventos se cargan siempre en la gestión completa: los grupos
    // se listan dentro de la pestaña Animales.
    this._pendienteSecundario = !soloWeb && !this._secundarioCargado;
    this._renderPantalla();
    if (!this.error) this._cacheGuardar();
    if (!soloWeb) this._cargarEstadoDeploy();
    if (!this.error) {
      if (soloWeb) {
        this._secundarioCargado = true;
        this._pendienteSecundario = false;
        this._errorSecundario = '';
      } else {
        this._conIndicadorRecarga(() => this.cargarSecundario()).then((ok) => {
          if (ok) { this._cacheGuardar(); this._renderPantalla(); }
        }).catch(() => {});
      }
    }
  },

  async cargarEsencial() {
    this.error = '';
    // Con caché en pantalla no se vacían las listas: la tabla visible sigue
    // siendo clicable mientras revalida. Un fallo sí limpia (abajo).
    if (!this._mostrandoCache) {
      this.animales = [];
      this.grupos = [];
      this.eventos = [];
      this.resumen = null;
    }
    this._invalidarCandidatos();
    this._animalesFinalFeliz = null;
    this._slugsFallback = null;
    this._secundarioCargado = false;
    this._errorSecundario = '';
    this._seleccion = [];
    this._req += 1;
    try {
      const [resumen, animales] = await Promise.all([
        API.getWebResumen(),
        API.getWebAnimales({ pageSize: this.paginacionAnimales.pageSize, page: 1, con_publicacion: 1, orden: this._orden })
      ]);
      this.resumen = resumen.data || null;
      this.animales = animales.data || [];
      this.paginacionAnimales = animales.pagination || { page: 1, pageSize: this.paginacionAnimales.pageSize, total: this.animales.length, totalPages: 1 };
      this._filtroServidor = !!(animales && animales.filtro_con_publicacion === '1');
      if (this._soloAnimalesWeb()) { this.eventos = []; this.grupos = []; }
      this._cargado = true;
    } catch (err) {
      this.error = this._errTexto(err);
      this.animales = [];
      this.resumen = null;
      this.grupos = [];
      this.eventos = [];
      this._secundarioCargado = false;
    } finally {
      this._mostrandoCache = false;
    }
  },

  /** Eventos y grupos: una sola petición en vuelo y sin pisar una recarga posterior. */
  cargarSecundario() {
    if (this._soloAnimalesWeb()) {
      this.eventos = [];
      this.grupos = [];
      this._secundarioCargado = true;
      this._pendienteSecundario = false;
      this._errorSecundario = '';
      return Promise.resolve(true);
    }
    if (this._secundarioP) return this._secundarioP;
    this._pendienteSecundario = true;
    const token = this._req;
    const seqEventos = this._seqEventos;
    const seqGrupos = this._seqGrupos;
    const p = Promise.all([
      API.getWebEventos(),
      typeof API.getWebGrupos === 'function' ? API.getWebGrupos({}) : Promise.resolve({ data: [] })
    ]).then(([eventos, grupos]) => {
      if (token !== this._req) return false;
      // Si mientras tanto una recarga parcial ya trajo una lista más nueva, se respeta.
      if (seqEventos === this._seqEventos) this.eventos = eventos.data || [];
      if (seqGrupos === this._seqGrupos) this.grupos = (grupos && grupos.data) ? grupos.data : (Array.isArray(grupos) ? grupos : []);
      this._secundarioCargado = true;
      this._pendienteSecundario = false;
      this._errorSecundario = '';
      return true;
    }).catch((err) => {
      if (token === this._req) {
        this._errorSecundario = this._errTexto(err);
        this._pendienteSecundario = false;
      }
      return false;
    });
    this._secundarioP = p;
    p.then(() => { if (this._secundarioP === p) this._secundarioP = null; });
    return p;
  },

  /** Reintenta la carga de la pestaña que falló, sin recargar todo el gestor. */
  async reintentarSecundario() {
    this._errorSecundario = '';
    this._secundarioP = null;
    const el = document.getElementById('web-lista');
    if (el) {
      el.innerHTML = `<div class="web-lista-cargando" role="status" aria-label="Cargando">${this._esqueletoFilas(3)}</div>`;
    }
    const ok = await this.cargarSecundario();
    if (ok) this._renderPantalla();
    else if (el && el.isConnected !== false) el.innerHTML = this._tabla();
  },

  /** Parámetros del listado de animales: los filtros viajan al servidor para
   *  que `total` y paginación cuenten las fichas filtradas de verdad. */
  _paramsAnimales(page) {
    const p = {
      pageSize: Number(this.paginacionAnimales && this.paginacionAnimales.pageSize) || 500,
      page: page || 1,
      con_publicacion: 1,
      orden: this._orden
    };
    const q = String(this._filtros.q || '').trim();
    if (q) p.q = q;
    if (this._filtros.estado) p.estado_publicacion = this._filtros.estado;
    if (this._filtros.incompletas) p.incompletas = 1;
    return p;
  },

  /**
   * Carga las listas del gestor. Sin argumentos recarga todo; con `partes`
   * (`{ resumen, animales, eventos, grupos }`) pide solo lo indicado: tras
   * guardar no hace falta volver a leer las hojas que no han cambiado.
   */
  async cargar(partes) {
    this.error = '';
    const token = ++this._reqCarga;
    const completo = !partes;
    // Una recarga completa invalida la carga secundaria en vuelo, porque ya
    // trae eventos y grupos. Una parcial no la corta: se cruza por secuencia.
    if (completo) this._req += 1;
    const solo = this._soloAnimalesWeb();
    const p = Object.assign({ resumen: true, animales: true, eventos: true, grupos: true }, partes || {});
    if (solo) { p.eventos = false; p.grupos = false; }
    const pedirGrupos = () => (typeof API.getWebGrupos === 'function' ? API.getWebGrupos({}) : Promise.resolve({ data: [] }));
    const [resumen, animales, eventos, grupos] = await Promise.allSettled([
      p.resumen ? API.getWebResumen() : Promise.resolve(null),
      p.animales ? API.getWebAnimales(this._paramsAnimales(1)) : Promise.resolve(null),
      p.eventos ? API.getWebEventos() : Promise.resolve(null),
      p.grupos ? pedirGrupos() : Promise.resolve(null)
    ]);
    // Una respuesta lenta no puede pisar una recarga posterior.
    if (token !== this._reqCarga) return false;
    if (p.resumen && resumen.status === 'fulfilled' && resumen.value) this.resumen = resumen.value.data || null;
    if (p.animales && animales.status === 'fulfilled' && animales.value) {
      this.animales = animales.value.data || [];
      this.paginacionAnimales = animales.value.pagination || Object.assign({}, this.paginacionAnimales, { page: 1, total: this.animales.length, totalPages: 1 });
      this._filtroServidor = !!(animales.value && animales.value.filtro_con_publicacion === '1');
    }
    if (p.eventos && eventos.status === 'fulfilled' && eventos.value) {
      this.eventos = eventos.value.data || [];
      this._seqEventos += 1;
    }
    if (p.grupos && grupos.status === 'fulfilled' && grupos.value) {
      const g = grupos.value;
      this.grupos = (g && g.data) ? g.data : (Array.isArray(g) ? g : []);
      this._seqGrupos += 1;
    }
    const lecturas = [];
    if (p.resumen) lecturas.push(resumen);
    if (p.animales) lecturas.push(animales);
    if (p.eventos) lecturas.push(eventos);
    if (p.grupos) lecturas.push(grupos);
    const fallos = lecturas.filter(r => r.status === 'rejected');
    // Sin datos previos el error se pinta; con datos se conservan las filas y
    // solo se avisa, para no vaciar la pantalla tras guardar.
    const totalLecturas = lecturas.length;
    if (fallos.length === totalLecturas && !this._cargado) {
      this.error = this._errTexto(fallos[0].reason);
      this.animales = [];
      this.grupos = [];
      this.eventos = [];
    } else if (fallos.length) {
      this._snack('No se pudieron actualizar todas las listas: se muestran los últimos datos', 'warning');
    } else {
      this._cargado = true;
    }
    if (solo) {
      this._secundarioCargado = true;
      this._pendienteSecundario = false;
      this._errorSecundario = '';
    } else if (p.eventos && p.grupos) {
      this._secundarioCargado = eventos.status === 'fulfilled' && grupos.status === 'fulfilled';
      this._pendienteSecundario = !this._secundarioCargado;
      this._errorSecundario = this._secundarioCargado ? '' : 'No se pudieron cargar los grupos o los eventos.';
    }
    if (completo) {
      this._animalesFinalFeliz = null;
      this._slugsFallback = null;
    }
    // Los candidatos del selector solo dependen de publicaciones de animal y
    // de grupo: se conservan si el guardado no los ha tocado.
    if (completo || p.grupos) this._invalidarCandidatos();
    this._seleccion = [];
    // El refresco automático solo confirma la versión si todas las lecturas
    // salieron bien; así un fallo puntual no se traga el cambio ajeno.
    return fallos.length === 0;
  },

  _errTexto(err) {
    return (typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : String((err && err.message) || err);
  },

  /** Refresca las zonas con datos sin reconstruir la página (foco y scroll). */
  _renderPantalla() {
    const el = document.getElementById('page-web-publicaciones');
    if (!el) return false;
    const lista = el.querySelector('#web-lista');
    if (this.error || !lista) {
      el.innerHTML = this._html();
      if (typeof Dashboard !== 'undefined' && Dashboard.injectIcons) Dashboard.injectIcons();
      return true;
    }
    lista.innerHTML = this._tabla();
    lista.setAttribute('aria-busy', this._cargando ? 'true' : 'false');
    this._pintarFiltrosActivos();
    this._actualizarResultadoStatus();
    const meta = el.querySelector('#web-meta-texto');
    if (meta) meta.textContent = this._metaHtml();
    const pills = el.querySelector('#web-resumen-pills');
    if (pills) pills.innerHTML = this._pillsHtml();
    const salud = el.querySelector('#web-salud-host');
    if (salud) this._renderSalud(salud);
    const aviso = el.querySelector('#web-aviso');
    if (aviso) aviso.innerHTML = this._avisoPublicados();
    this._pintarBarraSel();
    this._actualizarContadoresTabs();
    if (typeof Dashboard !== 'undefined' && Dashboard.injectIcons) Dashboard.injectIcons();
    return true;
  },

  _esqueletoFilas(n) {
    return Array.from({ length: Number(n) || 4 }, () => `<div class="skeleton-table-row" aria-hidden="true">
      <span class="skeleton-thumb"></span>
      <div class="skeleton-lines"><div class="skeleton-line"></div><div class="skeleton-line skeleton-line--short"></div></div>
      <span class="skeleton-pill"></span>
    </div>`).join('');
  },

  _esqueletoLista() {
    return `<div class="card web-table-card web-lista-cargando" role="status" aria-label="Cargando publicaciones">
      <div class="web-list-head"><div><div class="skeleton-line skeleton-line--short"></div><div class="skeleton-line skeleton-line--medium"></div></div></div>
      <div class="card-body-flush">${this._esqueletoFilas(5)}</div>
    </div>`;
  },

  _pillsHtml() {
    const t = (this.resumen && this.resumen.totales) || {};
    const pendientes = Number(t.incompletas) || 0;
    const retiradas = Number(t.retirados) || 0;
    const privadas = Number(t.privados) || 0;
    // Mientras llega el resumen no se pintan ceros: parecería que el canal se
    // ha vaciado. Se mantiene la estructura con puntos suspensivos.
    const cargando = this._cargando && !this.resumen;
    const num = v => cargando ? '…' : (Number(v) || 0);
    // Cada píldora filtra el listado; la activa se vuelve a pulsar para quitarla.
    const pill = (clave, n, texto, extra) => {
      const activa = clave === 'incompletas' ? !!this._filtros.incompletas : this._filtros.estado === clave;
      return `<button type="button" class="web-summary-pill ${extra || ''} ${activa ? 'is-active' : ''}" data-action="filtrarResumenWeb" data-arg0="${clave}" aria-pressed="${activa}">
        <span class="web-summary-n">${n}</span><span class="web-summary-label">${this._esc(texto)}</span></button>`;
    };
    return `${pill('publicado', num(t.publicados), this._plural(t.publicados, 'visible', 'visibles'), 'is-live')}
          ${pill('borrador', num(t.borradores), this._plural(t.borradores, 'borrador', 'borradores'))}
          ${privadas ? pill('privado', privadas, this._plural(privadas, 'privada', 'privadas')) : ''}
          ${pill('incompletas', num(pendientes), this._plural(pendientes, 'pendiente', 'pendientes'), pendientes ? 'is-warn' : '')}
          ${retiradas ? pill('retirado', retiradas, this._plural(retiradas, 'retirada', 'retiradas')) : ''}`;
  },

  /** Item de prueba/QA (títulos, slugs o ids tipo «ZZ TEST ...» o «E2E ...»). */
  _esItemSaludPrueba(it) {
    if (!it) return false;
    const re = /(?:^|[^a-z0-9])(zz[\s_-]*(?:test|qa)|e2e)(?=$|[^a-z0-9])/;
    return [it.titulo, it.slug, it.id].some(v => re.test(this._normalizarTexto(v || '')));
  },

  /** Salud del contenido: chequeos que no se ven en la tabla, con acceso a la ficha. */
  _saludHtml() {
    const s = this.resumen && this.resumen.salud;
    if (!s) return '';
    const defs = [
      ['huerfanas', 'Sin ficha de origen', 'Su animal o grupo ya no existe. Revisa la hoja de publicaciones.'],
      ['slugs_duplicados', 'Slugs repetidos', 'Dos fichas comparten URL; solo una puede publicarse.'],
      ['sin_portada', 'Sin portada', 'No se pueden publicar hasta añadir una imagen.'],
      ['borradores_antiguos', 'Borradores parados', 'Sin tocar desde hace más de 60 días.']
    ];
    const datos = clave => {
      const check = s[clave] || {};
      const crudos = Array.isArray(check.items) ? check.items : [];
      const items = crudos.filter(it => !this._esItemSaludPrueba(it));
      const ocultos = crudos.length - items.length;
      const n = Math.max(0, (Number(check.total) || 0) - ocultos);
      return { items, n };
    };
    const total = defs.reduce((n, d) => n + datos(d[0]).n, 0);
    const bloques = defs.map(d => {
      const { items, n } = datos(d[0]);
      if (!n) return '';
      const lista = items.map(it => {
        const titulo = this._esc(it.titulo || it.slug || 'Sin título');
        const slug = it.slug ? ` <code>${this._esc(it.slug)}</code>` : '';
        if (it.huerfana || !it.id) return `<li><span title="Sin ficha de origen">${titulo}</span>${slug}${it.huerfana ? ' <span class="web-sub">huérfana</span>' : ''}</li>`;
        const tipoNorm = this._tipoEditorial(it.tipo);
        const tipo = tipoNorm === 'animal_grupo' ? 'grupo' : (['evento', 'recuerdo', 'final_feliz'].indexOf(tipoNorm) !== -1 ? 'evento' : 'animal');
        return `<li><button type="button" class="web-salud-item" data-action="abrirSaludWeb" data-arg0="${tipo}" data-arg1="${this._esc(String(it.id || ''))}">${titulo}</button>${slug}</li>`;
      }).join('');
      return `<div class="web-salud-check">
        <div class="web-salud-head"><b>${this._esc(d[1])}</b><span class="web-sub">${this._esc(d[2])}</span><span class="web-salud-n">${n}</span></div>
        <ul class="web-salud-items">${lista}</ul>
        ${n > items.length ? `<p class="web-sub">y ${n - items.length} más</p>` : ''}
      </div>`;
    }).join('');
    return `<details class="web-salud" id="web-salud"${this._saludAbierta ? ' open' : ''}>
      <summary><span class="web-salud-titulo">Salud del contenido</span><span class="web-salud-count ${total ? 'is-warn' : ''}">${total ? total + (total === 1 ? ' aviso' : ' avisos') : 'Todo en orden'}</span></summary>
      <div class="web-salud-lista">${total ? bloques : '<p class="web-sub">Sin huérfanas, slugs repetidos, portadas que falten ni borradores parados.</p>'}</div>
    </details>`;
  },

  /** Fecha corta para los avisos de salud del sistema (puro). */
  _fechaSaludWeb(v) {
    if (!v) return '';
    const d = new Date(v);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch (e) {
      return d.toISOString().slice(0, 16).replace('T', ' ');
    }
  },

  /** Salud del sistema: avisos de estado pendiente (deploy, endpoints, versión). */
  _saludSistemaHtml() {
    if (this._soloAnimalesWeb()) return '';
    const checks = [];
    const add = (estado, texto, extra) => checks.push({ estado: estado, texto: texto, extra: extra || '' });
    const dep = this._deployEstado;
    if (dep === null || dep === undefined) {
      add('warn', 'Endpoint `web-deploy-estado` sin desplegar o sin respuesta', 'No se puede comprobar el deploy automático.');
    } else if (!dep.configurado) {
      add('warn', 'Deploy automático sin configurar', 'Falta GITHUB_DEPLOY_TOKEN en las propiedades de Apps Script.');
    } else {
      add('ok', 'Deploy automático activo', (dep.repo || 'repo') + ' · ' + (dep.workflow || 'deploy.yml') + ' (' + (dep.ref || 'main') + ')');
    }
    const ultimo = dep && dep.ultimo_deploy;
    if (ultimo && ultimo.conclusion) {
      const concl = String(ultimo.conclusion);
      const fecha = this._fechaSaludWeb(ultimo.actualizado || ultimo.creado);
      const numero = ultimo.numero ? ' · run ' + ultimo.numero : '';
      const fallo = ['failure', 'timed_out', 'cancelled', 'startup_failure', 'action_required'].indexOf(concl) !== -1;
      if (fallo) add('warn', 'Último deploy fallido (' + concl + ')', (fecha || '') + numero + (ultimo.url ? ' · ' + ultimo.url : ''));
      else if (concl === 'success') add('ok', 'Último deploy correcto', (fecha || '') + numero);
      else add('ok', 'Último deploy en curso (' + concl + ')', (fecha || '') + numero);
    } else if (ultimo && ultimo.estado && ultimo.estado !== 'completed') {
      add('ok', 'Deploy en curso (' + ultimo.estado + ')', (this._fechaSaludWeb(ultimo.creado) || '') + (ultimo.url ? ' · ' + ultimo.url : ''));
    }
    const falloLocal = this._leerFalloDeployWeb();
    if (falloLocal) {
      const fechaFallo = new Date(falloLocal.t);
      const fechaBack = ultimo && (ultimo.actualizado || ultimo.creado) ? Date.parse(ultimo.actualizado || ultimo.creado) : 0;
      if (!fechaBack || Number(falloLocal.t) > fechaBack) {
        add('warn', 'Deploy fallido al ' + (falloLocal.contexto || 'guardar') + ': ' + falloLocal.motivo,
          (isNaN(fechaFallo.getTime()) ? '' : fechaFallo.toLocaleString('es-ES')) + ' · Reintenta con «Regenerar web».');
      }
    }
    if (this._cuerpoEstado === undefined) {
      add('ok', 'Comprobando la versión del backend…', '');
    } else if (this._cuerpoEstado === null) {
      add('warn', 'Endpoint `web-deploy-cuerpo` sin desplegar o sin respuesta', 'No se puede leer la versión real del backend.');
    } else {
      const c = this._cuerpoEstado;
      if (c.version) add('ok', 'Backend desplegado', 'versión ' + String(c.version));
      else add('warn', 'Backend sin sello de versión', 'Falta desplegar `web-deploy-cuerpo` actualizado.');
      if (c.construir_con_saneado === false) add('warn', 'Backend desactualizado', 'Falta desplegar `webSanearHtml` en la publicación.');
    }
    const avisos = checks.filter(c => c.estado === 'warn').length;
    const filas = checks.map(c => `<li class="web-salud-sistema-item is-${c.estado}"><span class="web-salud-sistema-icono" aria-hidden="true">${c.estado === 'warn' ? '⚠' : '✓'}</span><span><b>${this._esc(c.texto)}</b>${c.extra ? ` <span class="web-sub">${this._esc(c.extra)}</span>` : ''}</span></li>`).join('');
    const boton = ((dep && dep.configurado) || falloLocal)
      ? '<button type="button" class="btn btn-outline-green btn-sm web-salud-sistema-btn" data-action="regenerarWeb" data-pass="el">Regenerar web</button>'
      : '';
    return `<details class="web-salud web-salud--sistema" id="web-salud-sistema"${this._saludSistemaAbierta ? ' open' : ''}>
      <summary><span class="web-salud-titulo">Salud del sistema</span><span class="web-salud-count ${avisos ? 'is-warn' : ''}">${avisos ? avisos + (avisos === 1 ? ' aviso' : ' avisos') : 'Todo en orden'}</span></summary>
      <div class="web-salud-lista">
        <ul class="web-salud-sistema-lista">${filas}</ul>
        ${boton}
      </div>
    </details>`;
  },

  /** Guarda el último fallo local de deploy para que la salud lo avise. */
  _registrarFalloDeployWeb(d, contexto) {
    const motivo = (d && (d.error || (d.codigo ? 'GitHub respondió ' + d.codigo : d.motivo))) || 'sin detalle';
    const rec = { t: Date.now(), motivo: String(motivo), contexto: String(contexto || 'publicar') };
    this._deployFallo = rec;
    try { if (typeof localStorage !== 'undefined') localStorage.setItem('gn_web_deploy_fallo', JSON.stringify(rec)); } catch (e) {}
    this._renderSaludSistema();
    return rec;
  },

  _leerFalloDeployWeb() {
    if (this._deployFallo) return this._deployFallo;
    try {
      if (typeof localStorage === 'undefined') return null;
      const raw = localStorage.getItem('gn_web_deploy_fallo');
      if (!raw) return null;
      const r = JSON.parse(raw);
      if (r && r.t) { this._deployFallo = r; return r; }
    } catch (e) {}
    return null;
  },

  _limpiarFalloDeployWeb() {
    this._deployFallo = null;
    try { if (typeof localStorage !== 'undefined') localStorage.removeItem('gn_web_deploy_fallo'); } catch (e) {}
  },

  /** Comprueba el cuerpo desplegado en el backend (`web-deploy-cuerpo`). */
  async _cargarCuerpoWeb() {
    if (this._cargandoCuerpoWeb) return this._cuerpoEstado;
    if (this._soloAnimalesWeb()) { this._cuerpoEstado = null; return null; }
    if (typeof API === 'undefined' || !API || typeof API.estadoCuerpoWeb !== 'function') {
      this._cuerpoEstado = null;
      this._renderSaludSistema();
      return null;
    }
    this._cargandoCuerpoWeb = true;
    try {
      const res = await API.estadoCuerpoWeb();
      this._cuerpoEstado = (res && res.data) || null;
    } catch (e) {
      this._cuerpoEstado = null;
    } finally {
      this._cargandoCuerpoWeb = false;
    }
    this._renderSaludSistema();
    return this._cuerpoEstado;
  },

  /** Repinta la salud del sistema en su sitio sin tocar el resto del panel. */
  _renderSaludSistema() {
    if (typeof document === 'undefined' || !document.getElementById) return false;
    const host = document.getElementById('web-salud-host');
    if (!host) return false;
    this._renderSalud(host);
    return true;
  },

  /** Repinta el panel de salud conservando si estaba abierto (restaurar, guardar). */
  _renderSalud(host) {
    if (!host) return;
    const q = sel => (typeof host.querySelector === 'function' ? host.querySelector(sel) : null);
    const antes = q('#web-salud');
    if (antes && typeof antes.open === 'boolean') this._saludAbierta = antes.open;
    const antesSis = q('#web-salud-sistema');
    if (antesSis && typeof antesSis.open === 'boolean') this._saludSistemaAbierta = antesSis.open;
    host.innerHTML = this._saludHtml() + this._saludSistemaHtml();
    const engancha = (sel, campo) => {
      const det = q(sel);
      if (det && typeof det.addEventListener === 'function') {
        det.addEventListener('toggle', () => { this[campo] = !!det.open; });
      }
    };
    engancha('#web-salud', '_saludAbierta');
    engancha('#web-salud-sistema', '_saludSistemaAbierta');
    if (this._cuerpoEstado === undefined) this._cargarCuerpoWeb();
  },

  _html() {
    if (this.error) {
      const sinHoja = /sin configurar|no configurado/i.test(this.error);
      return `<div class="empty-state empty-state-illustrated">
        <div class="empty-state-icon">${Icons.alertTriangle}</div>
        <h3>${sinHoja ? 'Gestor web sin activar' : 'No se pudo cargar el gestor web'}</h3>
        <p>${this._esc(sinHoja ? 'Falta la hoja de publicaciones en el backend. Créala y configura SHEET_WEB_PUBLICACIONES_ID; después vuelve a entrar.' : this.error)}</p>
        ${sinHoja && this.error ? `<p class="web-sub">${this._esc(this.error)}</p>` : ''}
        <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="loadPage" data-arg0="web-publicaciones">Reintentar</button>
      </div>`;
    }
    const c = this._cargando
      ? { animal: { total: '…' }, grupo: { total: '…' }, evento: { total: '…' }, recuerdo: { total: '…' }, prensa: { total: '…' }, final_feliz: { total: '…' } }
      : this._contadoresTab();
    const filtrosActivos = this._filtrosActivosHtml();
    const soloAnimales = this._soloAnimalesWeb();
    // Grupos y eventos se piden al abrir su pestaña: hasta entonces el
    // contador muestra puntos suspensivos, no un 0 que parezca vacío.
    const secundarioPendiente = !soloAnimales && this._pendienteSecundario;
    const contadoresPendientes = this._cargando || secundarioPendiente;
    const cuentaSec = (n) => contadoresPendientes ? '…' : n;
    const srSec = (n) => contadoresPendientes ? ', sin cargar' : `, ${n} ${n === 1 ? 'publicación' : 'publicaciones'}`;
    const accionPrincipal = soloAnimales || this.tab === 'animal'
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="nuevaPublicacionWeb">${Icons.plus} Publicar animal</button>`
      : (this.tab === 'evento'
        ? `<button type="button" class="btn btn-primary btn-sm" data-action="abrirEventoWeb">${Icons.plus} Nuevo evento</button>`
        : (this.tab === 'recuerdo'
          ? `<button type="button" class="btn btn-primary btn-sm" data-action="nuevaPublicacionRecuerdoWeb">${Icons.plus} Nuevo recuerdo</button>`
          : (this.tab === 'prensa'
            ? `<button type="button" class="btn btn-primary btn-sm" data-action="nuevaPublicacionPrensaWeb">${Icons.plus} Nueva nota de prensa</button>`
            : `<button type="button" class="btn btn-primary btn-sm" data-action="nuevaPublicacionFinalFelizWeb">${Icons.plus} Nuevo final feliz</button>`)));
    const totalAnimales = contadoresPendientes ? 0 : Number(c.animal.total || 0) + Number(c.grupo.total || 0);
    const tabBtn = (key, label, icon, total, sr) => `<button type="button" role="tab" id="web-tab-${key}" aria-controls="web-panel" class="web-tab ${this.tab === key ? 'active' : ''}" aria-selected="${this.tab === key}" data-action="cambiarTabWeb" data-arg0="${key}"><span class="web-tab-icon" aria-hidden="true">${icon || ''}</span><span class="web-tab-label">${this._esc(label)}</span><span class="web-tab-count" aria-hidden="true">${total}</span><span class="sr-only">${sr}</span></button>`;
    return `<div class="page-list-container">
      <section class="web-page-head">
        <div class="web-page-copy">
          <span class="web-page-eyebrow">Web Contenido</span>
          <h2 class="web-page-title">Publicaciones</h2>
          <p class="web-page-sub">${soloAnimales ? 'Gestiona las fichas de animal que ve la web. Lo que no publicas no sale del canal.' : 'Gestiona lo que se publica en la web: fichas de animales, grupos, eventos, recuerdos, notas de prensa y finales felices.'}</p>
        </div>
        <div class="web-page-actions">
          ${accionPrincipal}
          <details class="action-menu web-page-menu">
            <summary class="btn btn-outline-green btn-sm web-more-btn" aria-label="Más acciones" title="Más acciones"><span aria-hidden="true">⋮</span><span class="web-more-text">Más</span></summary>
            <div class="action-menu-list">
              ${soloAnimales ? '' : `<button type="button" class="btn btn-outline-green btn-sm" data-action="nuevaPublicacionGrupoWeb">${Icons.users} Publicar grupo</button>`}
              <button type="button" class="btn btn-outline-green btn-sm" data-action="recargarWeb">${Icons.refresh} Actualizar</button>
              ${soloAnimales ? '' : `<button type="button" class="btn btn-outline-green btn-sm" data-action="regenerarWeb" data-pass="el" title="Lanza el despliegue de GitHub Pages ahora">${Icons.refresh} Regenerar web</button>`}
              <a class="btn btn-outline-green btn-sm" href="https://gruponebak.net" target="_blank" rel="noopener">${Icons.eye} Ver web pública</a>
            </div>
          </details>
        </div>
        <div class="web-page-summary" id="web-resumen-pills" aria-label="Resumen de publicaciones">${this._pillsHtml()}</div>
      </section>
      <div class="web-meta">
        <span class="web-meta-texto" id="web-meta-texto">${this._esc(this._metaHtml())}</span>
        ${soloAnimales ? '' : '<div id="web-deploy-estado" class="web-deploy-estado" aria-live="polite"></div>'}
      </div>
      ${soloAnimales ? '' : `<div id="web-salud-host">${this._saludHtml() || (this._cargando ? '<details class="web-salud web-salud--cargando" aria-hidden="true"><summary><span class="web-salud-titulo">Salud del contenido</span><span class="web-salud-count">Cargando…</span></summary></details>' : '')}${this._saludSistemaHtml()}</div>`}
      <div class="web-tabs" role="tablist" aria-label="Contenido publicable">
        ${tabBtn('animal', 'Animales', Icons.paw, contadoresPendientes ? '…' : totalAnimales, contadoresPendientes ? ', sin cargar' : `, ${totalAnimales} ${totalAnimales === 1 ? 'publicación' : 'publicaciones'}`)}
        ${soloAnimales ? '' : [
          tabBtn('evento', 'Eventos', Icons.calendar, cuentaSec(c.evento.total), srSec(c.evento.total)),
          tabBtn('recuerdo', 'Recuerdos', Icons.fileText || Icons.calendar, cuentaSec(c.recuerdo.total), srSec(c.recuerdo.total)),
          tabBtn('prensa', 'Prensa', Icons.newspaper || Icons.fileText || Icons.calendar, cuentaSec(c.prensa.total), srSec(c.prensa.total)),
          tabBtn('final_feliz', 'Finales felices', Icons.heart || Icons.checkCircle || Icons.paw, cuentaSec(c.final_feliz.total), srSec(c.final_feliz.total))
        ].join('')}
      </div>
      <div class="web-panel" id="web-panel" role="tabpanel" aria-labelledby="web-tab-${this.tab}">
      <div class="web-filter-panel">
        <div class="web-toolbar">
          <div class="web-filter web-filter--search">
            <label for="web-buscar">Buscar</label>
            <div class="search-box"><span class="search-icon" aria-hidden="true"></span><input id="web-buscar" type="text" aria-label="${this.tab === 'animal' ? 'Buscar por nombre, grupo, título o slug' : 'Buscar por título, slug o categoría'}" placeholder="${this.tab === 'animal' ? 'Nombre, grupo o slug...' : 'Título o categoría...'}" value="${this._esc(this._filtros.q)}" data-input="onWebSearch"></div>
          </div>
          <div class="web-filter web-filter--estado">
            <label for="web-estado">Estado</label>
            <select id="web-estado" aria-label="Filtrar por estado de publicación" data-change="onWebEstadoFilter" data-cpass="value">
              <option value="">Todos los estados</option>
              ${['publicado', 'borrador', 'privado', 'oculto', 'retirado'].map(e => `<option value="${e}" ${this._filtros.estado === e ? 'selected' : ''}>${this.estadoLabel(e)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div id="web-filtros-activos" class="web-filtros-activos" role="group" aria-label="Filtros activos"${filtrosActivos ? '' : ' hidden'}>${filtrosActivos}</div>
      </div>
      <div id="web-aviso">${this._avisoPublicados()}</div>
      <div id="web-sel-barra" class="web-sel-barra" ${this._seleccion.length ? '' : 'hidden'}>
        <span class="web-sel-texto" aria-live="polite">${this._seleccion.length} ${this._seleccion.length === 1 ? 'publicación seleccionada' : 'publicaciones seleccionadas'}</span>
        <div class="web-sel-acciones">
          <button type="button" class="btn btn-primary btn-sm" data-action="aplicarSeleccionWeb" data-arg0="publicado">Publicar</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="aplicarSeleccionWeb" data-arg0="oculto">Ocultar</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="limpiarSeleccionWeb">Quitar selección</button>
        </div>
      </div>
      <p class="sr-only" id="web-resultado-status" role="status" aria-live="polite"></p>
      <div id="web-lista" class="web-lista" aria-busy="${this._cargando ? 'true' : 'false'}">${this._cargando ? this._esqueletoLista() : this._tabla()}</div>
      <p class="web-nota">La guía SEO de cada ficha explica qué se rellena solo. La previsualización muestra exactamente el payload que entregará el canal público.</p>
      </div>
    </div>
    <div class="page-detail-container"></div>`;
  },

  /** Texto del chip de estado del deploy (puro, para poder testearlo). */
  estadoDeployTexto(data) {
    if (!data) return { texto: 'Estado del deploy automático: no disponible (backend sin `web-deploy-estado`)', ok: false };
    if (data.configurado) {
      return { texto: 'Deploy automático activo · ' + (data.repo || 'repo') + ' (' + (data.ref || 'main') + ')', ok: true };
    }
    return { texto: 'Deploy automático sin configurar: falta GITHUB_DEPLOY_TOKEN en Apps Script', ok: false };
  },

  /** Mensaje del botón «Regenerar web» a partir de la respuesta del backend. */
  mensajeDeployManual(res) {
    const r = res || {};
    if (r.ok === false) {
      const motivo = r.error || (r.codigo ? 'GitHub respondió ' + r.codigo : 'sin detalle');
      return { texto: 'No se pudo lanzar el deploy (' + motivo + '). La web no se actualizará hasta el próximo despliegue.', tipo: 'warning' };
    }
    if (r.disparado === false) return { texto: 'Ya hay un despliegue en marcha: la web se actualizará en 2–3 min', tipo: undefined };
    return { texto: 'Deploy lanzado. La web se actualizará en 2–3 min', tipo: undefined };
  },

  _pintarChipDeploy() {
    const cont = document.getElementById('web-deploy-estado');
    if (!cont) return false;
    const info = this.estadoDeployTexto(this._deployEstado);
    cont.innerHTML = `<span class="web-deploy-chip ${info.ok ? 'ok' : 'ko'}">${this._esc(info.texto)}</span>`;
    return true;
  },

  async _cargarEstadoDeploy(intento) {
    if (this._soloAnimalesWeb()) { this._deployEstado = null; return null; }
    if (typeof API.estadoDeployWeb !== 'function') {
      this._deployEstado = null;
      this._cargarCuerpoWeb();
      this._pintarChipDeploy();
      return null;
    }
    const res = await API.estadoDeployWeb();
    this._deployEstado = (res && res.data) || null;
    if (this._cuerpoEstado === undefined) this._cargarCuerpoWeb();
    this._renderSaludSistema();
    // El panel monta la página en varios pasos: si el chip aún no está en el
    // DOM, se reintenta un par de veces en vez de quedarse vacío.
    if (!this._pintarChipDeploy() && (intento || 0) < 4) {
      await new Promise(r => setTimeout(r, 300));
      return this._cargarEstadoDeploy((intento || 0) + 1);
    }
    return this._deployEstado;
  },

  /** Botón «Regenerar web»: dispara el workflow y cuenta el resultado. */
  async regenerarWeb(el) {
    const boton = el && el.tagName ? el : null;
    // Anti-doble-toque: no lanzar dos workflows de GitHub Actions a la vez.
    if (this._webOcupado('deploy-web')) return;
    if (boton) { boton.disabled = true; boton.setAttribute('aria-busy', 'true'); }
    this._snack('Lanzando el despliegue de la web…');
    try {
      const res = await API.dispararDeployWeb();
      if (res && res.ok === false) this._registrarFalloDeployWeb(res, 'regenerar web');
      else this._limpiarFalloDeployWeb();
      const aviso = this.mensajeDeployManual(res);
      this._snack(aviso.texto, aviso.tipo);
      await this._cargarEstadoDeploy();
    } catch (err) {
      this._snackErr(err, 'No se pudo lanzar el deploy: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre('deploy-web');
      if (boton) { boton.disabled = false; boton.removeAttribute('aria-busy'); }
    }
  },

  /** Aviso cuando nada está visible en la web: explica el siguiente paso. */
  _avisoPublicados() {
    const t = (this.resumen && this.resumen.totales) || {};
    // Sin resumen todavía no se sabe si hay publicaciones: no avisar en falso.
    if (this._cargando && !this.resumen) return '';
    if (Number(t.publicados) > 0) return '';
    const detalle = this._soloAnimalesWeb()
      ? 'Pulsa <b>Publicar animal</b> para elegir un animal y publica para que aparezca en'
      : 'Pulsa <b>Publicar animal</b> para elegir un animal (o crea un <b>evento, recuerdo o final feliz</b> desde su pestaña) y publica para que aparezca en';
    return `<div class="web-aviso"><span aria-hidden="true">ℹ️</span><span>Todavía no hay nada visible en la web. ${detalle} <a href="https://gruponebak.net" target="_blank" rel="noopener">la web pública</a>.</span></div>`;
  },

  /** Contadores por pestaña: lo que lista cada una (no el total global del resumen). */
  _listaEditorial(tipo) {
    const t = this._tipoEditorial(tipo);
    return (this.eventos || []).filter(e => e && this._tipoEditorial(e.tipo) === t);
  },

  /** Lista visible de una pestaña: Recuerdos y Prensa se reparten por categoría. */
  _listaTab(tab) {
    if (tab === 'prensa') return this._listaEditorial('recuerdo').filter(e => this._esPrensa(e));
    if (tab === 'recuerdo') return this._listaEditorial('recuerdo').filter(e => !this._esPrensa(e));
    if (tab === 'evento' || tab === 'final_feliz') return this._listaEditorial(tab);
    return [];
  },

  _contadoresTab() {
    const cuenta = lista => {
      const out = { total: 0, publicado: 0, borrador: 0, privado: 0, oculto: 0, retirado: 0 };
      (lista || []).forEach(x => {
        if (!x) return;
        out.total += 1;
        const e = x.estado_publicacion || 'borrador';
        if (Object.prototype.hasOwnProperty.call(out, e)) out[e] += 1;
      });
      return out;
    };
    const recuerdos = this._listaEditorial('recuerdo');
    return {
      animal: cuenta(this.publicacionesAnimales(this.animales)),
      grupo: cuenta(this.grupos || []),
      evento: cuenta(this._listaEditorial('evento')),
      recuerdo: cuenta(recuerdos.filter(e => !this._esPrensa(e))),
      prensa: cuenta(recuerdos.filter(e => this._esPrensa(e))),
      final_feliz: cuenta(this._listaEditorial('final_feliz').concat(this.animalesFinalFelizPublicados().map(() => ({ estado_publicacion: 'publicado' }))))
    };
  },

  /** Línea única de metadatos: frescura y recuentos secundarios sin tarjetas. */
  _metaHtml() {
    const t = (this.resumen && this.resumen.totales) || {};
    if (this._cargando && !this.resumen) return 'Cargando datos de la web…';
    const partes = [];
    const edad = this._haceCuanto(this.resumen && this.resumen.generado_en);
    partes.push(edad ? 'Actualizado ' + edad : 'Sin actualizar');
    const secundarios = [];
    if (Number(t.privados)) secundarios.push(Number(t.privados) + ' ' + this._plural(t.privados, 'privada', 'privadas'));
    if (Number(t.ocultos)) secundarios.push(Number(t.ocultos) + ' ' + this._plural(t.ocultos, 'oculta', 'ocultas'));
    if (Number(t.sin_publicar)) secundarios.push(Number(t.sin_publicar) + ' sin configurar');
    if (Number(t.sin_seo)) secundarios.push(Number(t.sin_seo) + ' sin SEO');
    partes.push.apply(partes, secundarios);
    return partes.join(' · ');
  },

  _textoResultado(n) {
    const total = Number(n) || 0;
    const donde = { grupo: 'Grupos', evento: 'Eventos', recuerdo: 'Recuerdos', prensa: 'Prensa', final_feliz: 'Finales felices' }[this.tab] || 'Animales';
    return total + (total === 1 ? ' publicación' : ' publicaciones') + ' en ' + donde;
  },

  _actualizarResultadoStatus() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const el = document.getElementById('web-resultado-status');
    if (!el) return;
    let n = 0;
    const filas = document.querySelectorAll('#web-lista tbody tr');
    if (filas && typeof filas.forEach === 'function') filas.forEach(() => { n += 1; });
    el.textContent = this._textoResultado(n);
  },

  _haceCuanto(iso) {
    if (!iso) return '';
    const t = typeof iso === 'number' ? iso : Date.parse(iso);
    if (!t) return '';
    const min = Math.round((Date.now() - t) / 60000);
    if (min <= 0) return 'hace un momento';
    if (min < 60) return 'hace ' + min + ' min';
    const h = Math.round(min / 60);
    if (h < 24) return 'hace ' + h + ' h';
    return 'hace ' + Math.round(h / 24) + ' d';
  },

  /** Texto comparable: minúsculas, sin tildes y con espacios colapsados («adopcion» encuentra «Adopción»). */
  _normalizarTexto(valor) {
    return String(valor == null ? '' : valor)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  },

  /** Orden del listado visible, con la misma clave que `nombreClave` del backend:
   *  minúsculas, sin tildes y comparación simple. Con localeCompare('es') la «ñ»
   *  va tras la «n» y el orden cambiaba al cruzar de página. */
  _ordenar(lista) {
    const arr = (lista || []).slice();
    const clave = (x) => this._normalizarTexto(x.nombre || x.titulo || '');
    const nombre = (a, b) => {
      const na = clave(a), nb = clave(b);
      if (na < nb) return -1;
      if (na > nb) return 1;
      return 0;
    };
    const peso = { publicado: 0, borrador: 1, privado: 2, oculto: 3, retirado: 4, sin_publicar: 5 };
    const de = (x) => {
      const e = (x && x.estado_publicacion) || 'borrador';
      return peso[e] === undefined ? 9 : peso[e];
    };
    if (this._orden === 'actualizado') {
      return arr.sort((a, b) => String(b.actualizado_en || '').localeCompare(String(a.actualizado_en || '')) || nombre(a, b));
    }
    if (this._orden === 'estado') return arr.sort((a, b) => de(a) - de(b) || nombre(a, b));
    return arr.sort(nombre);
  },

  /** Una sola marca de completitud en la fila; el detalle va en el title. */
  _chipCompletitud(faltan) {
    if (!faltan || !faltan.length) return `<span class="estado-badge aprobada">Completa</span>`;
    const labels = faltan.map(f => this._campoLabel(f));
    return `<span class="web-chip-missing" title="Falta: ${this._esc(labels.join(', '))}">${faltan.length} ${faltan.length === 1 ? 'pendiente' : 'pendientes'}</span>`;
  },

  /** Error propio de la pestaña que falló, con reintento sin recargar el gestor. */
  _errorTabla() {
    const que = this.tab === 'grupo' ? 'los grupos' : (this.tab === 'prensa' ? 'las notas de prensa' : (this.tab === 'recuerdo' ? 'los recuerdos' : (this.tab === 'final_feliz' ? 'los finales felices' : 'los eventos')));
    return `<div class="empty-state empty-state-illustrated" role="alert">
      <div class="empty-state-icon">${Icons.alertTriangle}</div>
      <h3>No se pudieron cargar ${que}</h3>
      <p>${this._esc(this._errorSecundario || 'Comprueba la conexión y vuelve a intentarlo.')}</p>
      <button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="reintentarSecundarioWeb">Reintentar</button>
    </div>`;
  },

  /** Grupos y eventos se piden al abrir su pestaña: hasta que llegan, esqueleto. */
  _cargandoTablaSecundario() {
    const que = this.tab === 'grupo' ? 'los grupos' : (this.tab === 'prensa' ? 'las notas de prensa' : (this.tab === 'recuerdo' ? 'los recuerdos' : (this.tab === 'final_feliz' ? 'los finales felices' : 'los eventos')));
    return `<div class="card web-table-card" aria-busy="true">
      <div class="web-lista-cargando" role="status" aria-label="Cargando ${que}">
        ${this._esqueletoFilas(4)}
      </div>
    </div>`;
  },

  // ==================== SELECCIÓN MÚLTIPLE ====================

  _claveSel(tipo, id) {
    return tipo + ':' + String(id);
  },

  _estaSel(tipo, id) {
    return this._seleccion.indexOf(this._claveSel(tipo, id)) !== -1;
  },

  toggleSel(tipo, id, el) {
    const clave = this._claveSel(tipo, id);
    const i = this._seleccion.indexOf(clave);
    const marcado = el && typeof el.checked === 'boolean' ? el.checked : i === -1;
    if (marcado && i === -1) this._seleccion.push(clave);
    else if (!marcado && i !== -1) this._seleccion.splice(i, 1);
    this._pintarBarraSel();
  },

  _pintarBarraSel() {
    this._pintarCabeceraSel();
    const barra = document.getElementById('web-sel-barra');
    if (!barra) return;
    const n = this._seleccion.length;
    barra.hidden = n === 0;
    const txt = typeof barra.querySelector === 'function' ? barra.querySelector('.web-sel-texto') : null;
    if (txt) txt.textContent = n + (n === 1 ? ' publicación seleccionada' : ' publicaciones seleccionadas');
  },

  /** Sincroniza la casilla «Todas» con lo que hay pintado ahora mismo. */
  _pintarCabeceraSel() {
    const todas = document.getElementById('web-sel-todas');
    if (!todas || typeof document.querySelectorAll !== 'function') return;
    const cajas = document.querySelectorAll('#web-lista tbody input.web-sel');
    let marcadas = 0;
    cajas.forEach((c) => { if (c.checked) marcadas += 1; });
    todas.checked = cajas.length > 0 && marcadas === cajas.length;
    todas.indeterminate = marcadas > 0 && marcadas < cajas.length;
    todas.disabled = cajas.length === 0;
  },

  /** Marca o desmarca de golpe las filas visibles de la pestaña actual. */
  seleccionarTodas(el) {
    const marcar = !!(el && el.checked);
    if (typeof document.querySelectorAll !== 'function') return;
    document.querySelectorAll('#web-lista tbody input.web-sel').forEach((c) => {
      const tipo = c.dataset ? c.dataset.carg0 : '';
      const id = c.dataset ? c.dataset.carg1 : '';
      if (!tipo || !id) return;
      const clave = this._claveSel(tipo, id);
      const i = this._seleccion.indexOf(clave);
      if (marcar && i === -1) this._seleccion.push(clave);
      else if (!marcar && i !== -1) this._seleccion.splice(i, 1);
      c.checked = marcar;
    });
    this._pintarBarraSel();
  },

  limpiarSeleccion() {
    this._seleccion = [];
    if (typeof document.querySelectorAll === 'function') {
      document.querySelectorAll('.web-sel').forEach((c) => { c.checked = false; });
    }
    this._pintarBarraSel();
  },

  /** Publica u oculta en lote lo seleccionado, contando los fallos sin abortar. */
  async aplicarSeleccion(estado) {
    if (this._aplicandoLote) return;
    const claves = this._seleccion.slice();
    if (!claves.length) return;
    const destino = estado === 'publicado' ? 'publicado' : 'oculto';
    this._aplicandoLote = true;
    this._snack('Aplicando a ' + claves.length + (claves.length === 1 ? ' publicación…' : ' publicaciones…'));
    let ok = 0;
    let fallos = 0;
    const tocadas = { animal: false, grupo: false, editorial: false };
    for (const clave of claves) {
      const partes = clave.split(':');
      const tipo = partes[0];
      const id = partes.slice(1).join(':');
      if (tipo === 'animal') tocadas.animal = true;
      else if (tipo === 'grupo') tocadas.grupo = true;
      else tocadas.editorial = true;
      try {
        if (tipo === 'animal') await API.setWebAnimalEstado(id, destino);
        else if (tipo === 'grupo') await API.setWebGrupoEstado(id, destino);
        else await API.setWebEventoEstado(id, destino);
        ok += 1;
      } catch (err) {
        fallos += 1;
      }
    }
    this._aplicandoLote = false;
    this._seleccion = [];
    const texto = ok + (ok === 1 ? ' publicación actualizada' : ' publicaciones actualizadas') + (fallos ? ' · ' + fallos + ' con error' : '');
    this._snack(texto, fallos ? 'warning' : 'success');
    this._avisarGuardado();
    await this.recargarTrasGuardado(Object.keys(tocadas).filter(k => tocadas[k]));
  },

  /** Cambia el orden y, en animales, lo pide al backend antes de paginar. */
  async onWebOrden(valor) {
    this._orden = (valor === 'estado' || valor === 'actualizado') ? valor : 'nombre';
    this._actualizarUrl();
    const c = document.getElementById('web-lista');
    if (this.tab !== 'animal') {
      if (c) c.innerHTML = this._tabla();
      this._pintarBarraSel();
      return;
    }
    // Pintado inmediato con lo cargado: el backend tarda segundos y el cambio
    // de orden no debe dejar la lista en esqueleto. Su respuesta manda después.
    if (c) c.innerHTML = this._tabla();
    this._pintarBarraSel();
    const pedido = this._orden;
    try {
      const res = await API.getWebAnimales(Object.assign(this._paramsAnimales(1), { orden: pedido }));
      if (this._orden !== pedido) return; // respuesta de un orden ya descartado
      this.animales = (res && res.data) || [];
      this.paginacionAnimales = (res && res.pagination) || Object.assign({}, this.paginacionAnimales, { page: 1, total: this.animales.length, totalPages: 1 });
      if (res && res.filtro_con_publicacion === '1') this._filtroServidor = true;
    } catch (err) {
      if (this._orden !== pedido) return;
      this._snackErr(err, 'No se pudo cambiar el orden');
      return; // se queda el orden local de lo ya cargado
    }
    this._renderPantalla();
  },

  _tablaCard(titulo, sub, total, tabla, seleccionables) {
    const claves = seleccionables || [];
    const todas = claves.length > 0 && claves.every((k) => this._seleccion.indexOf(k) !== -1);
    return `<div class="card web-table-card">
      <div class="web-list-head">
        <div class="web-list-copy">
          <div class="web-list-title-row"><h3 class="web-list-title">${this._esc(titulo)}</h3><span class="web-list-count" aria-label="${total} ${total === 1 ? 'publicación' : 'publicaciones'}">${total}</span></div>
          <p class="web-list-sub">${this._esc(sub)}</p>
        </div>
        <div class="web-list-tools">
          ${claves.length ? `<label class="web-sel-todas" title="Seleccionar todas las visibles">
            <input type="checkbox" id="web-sel-todas" class="web-sel" data-change="seleccionarTodasWeb" data-cpass="el" aria-label="Seleccionar todas las visibles" ${todas ? 'checked' : ''}>
            <span class="web-sel-todas-txt">Todas</span>
          </label>` : ''}
          <label class="sr-only" for="web-orden">Ordenar publicaciones</label>
          <select id="web-orden" class="web-orden" data-change="onWebOrden" data-cpass="value" aria-label="Ordenar publicaciones">
            <option value="nombre" ${this._orden === 'nombre' ? 'selected' : ''}>Nombre</option>
            <option value="estado" ${this._orden === 'estado' ? 'selected' : ''}>Estado</option>
            <option value="actualizado" ${this._orden === 'actualizado' ? 'selected' : ''}>Actualizado</option>
          </select>
        </div>
      </div>
      <div class="card-body-flush">${tabla}</div>
    </div>`;
  },

  /** Fecha corta dd/mm/aaaa para la columna «Actualizado». */
  _fechaCorta(iso) {
    const s = String(iso || '').trim();
    if (!s) return '—';
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return m[3] + '/' + m[2] + '/' + m[1];
    const d = new Date(s);
    if (isNaN(d.getTime())) return '—';
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return dd + '/' + mm + '/' + d.getFullYear();
  },

  _tabla() {
    if (this.tab === 'grupo') this.tab = 'animal';
    const q = this._normalizarTexto(this._filtros.q).trim();
    const coincide = (texto) => !q || this._normalizarTexto(texto).includes(q);
    if (this.tab !== 'animal' && this._pendienteSecundario && !this._errorSecundario) {
      return this._cargandoTablaSecundario();
    }
    if (this.tab !== 'animal' && this._errorSecundario) {
      const lista = this.eventos || [];
      if (!lista.length) return this._errorTabla();
    }
    if (this.tab === 'animal') {
      const filas = this._ordenar(this.publicacionesAnimales(this.animales).filter(a => {
        if (this._filtros.estado && a.estado_publicacion !== this._filtros.estado) return false;
        if (this._filtros.incompletas && (a.estado_publicacion === 'retirado' || !((a.completitud && a.completitud.faltan) || []).length)) return false;
        return coincide((a.nombre || '') + ' ' + (a.titulo || '') + ' ' + (a.slug || '') + ' ' + (a.especie || ''));
      }));
      const filasGrupo = this._ordenar((this.grupos || []).filter(g => {
        if (!g.publicacion_id && !g.grupo_obligatorio) return false;
        if (this._filtros.estado && (g.estado_publicacion || 'sin_publicar') !== this._filtros.estado) return false;
        if (this._filtros.incompletas && ((g.estado_publicacion || 'sin_publicar') === 'retirado' || !((g.completitud && g.completitud.faltan) || []).length)) return false;
        return coincide((g.nombre || '') + ' ' + (g.titulo || '') + ' ' + (g.slug || '') + ' ' + (g.miembros_nombres || []).join(' '));
      }));
      if (!filas.length && !filasGrupo.length) return this._hayFiltros() ? this._sinResultados('animales o grupos') : this._sinPublicaciones();
      const tablaAnimales = filas.length
        ? `<table class="data-table web-tabla web-tabla--animal"><thead><tr><th scope="col">Animal</th><th scope="col">Actualizado</th><th scope="col">Estado web</th><th scope="col">Completitud</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${filas.map(a => this._filaAnimal(a)).join('')}</tbody></table>`
        : '';
      const tablaGrupos = filasGrupo.length
        ? `<table class="data-table web-tabla web-tabla--grupo"><thead><tr><th scope="col">Grupo</th><th scope="col">Miembros</th><th scope="col">Actualizado</th><th scope="col">Estado web</th><th scope="col">Completitud</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${filasGrupo.map(g => this._filaGrupo(g)).join('')}</tbody></table>`
        : '';
      const claves = filas.filter(f => f.estado_publicacion !== 'retirado').map(f => 'animal:' + f.animal_id)
        .concat(filasGrupo.filter(g => g.publicacion_id && g.estado_publicacion !== 'retirado').map(g => 'grupo:' + g.grupo_id));
      const tituloLista = filas.length && filasGrupo.length ? 'Animales y grupos' : (filasGrupo.length ? 'Grupos de adopción conjunta' : 'Fichas de animales');
      return this._tablaCard(tituloLista, 'Cada ficha o grupo puede estar visible u oculta en la web. Los grupos agrupan varios animales en una sola publicación.', filas.length + filasGrupo.length, tablaAnimales + tablaGrupos + this._pieAnimales(), claves);
    }
    const esFinal = this.tab === 'final_feliz';
    const esPrensa = this.tab === 'prensa';
    const esRecuerdo = this.tab === 'recuerdo';
    const filas = this._ordenar(this._listaTab(this.tab).filter(e => {
      if (this._filtros.estado && e.estado_publicacion !== this._filtros.estado) return false;
      if (this._filtros.incompletas && (e.estado_publicacion === 'retirado' || !((e.completitud && e.completitud.faltan) || []).length)) return false;
      return coincide((e.titulo || '') + ' ' + (e.slug || '') + ' ' + (e.categoria || '') + ' ' + (e.especie || ''));
    }));
    // La web pinta en Finales felices también las fichas de animales adoptados
    // publicadas. Se listan aparte para que la pestaña y la galería pública coincidan.
    let filasAnimales = [];
    if (esFinal) {
      filasAnimales = this._ordenar(this.animalesFinalFelizPublicados().filter(a => {
        if (this._filtros.estado && this._filtros.estado !== 'publicado') return false;
        if (this._filtros.incompletas) return false;
        return coincide((a.nombre || '') + ' ' + (a.titulo || '') + ' ' + (a.slug || '') + ' ' + (a.especie || '') + ' Adoptados');
      }).map(a => Object.assign({}, a, { titulo: a.nombre || a.titulo || '' })));
    }
    const etiqueta = esFinal ? 'finales felices' : (esPrensa ? 'notas de prensa' : (esRecuerdo ? 'recuerdos' : 'eventos'));
    if (!filas.length && !filasAnimales.length) {
      if (this._hayFiltros()) return this._sinResultados(etiqueta);
      if (esFinal) return this._vacio('No hay finales felices', 'Crea el primero con el botón "Nuevo final feliz" o publica en Animales una ficha de un animal adoptado.', 'nuevaPublicacionFinalFelizWeb', 'Nuevo final feliz');
      if (esPrensa) return this._vacio('No hay notas de prensa', 'Crea la primera con el botón "Nueva nota de prensa".', 'nuevaPublicacionPrensaWeb', 'Nueva nota de prensa');
      if (esRecuerdo) return this._vacio('No hay recuerdos', 'Crea el primero con el botón "Nuevo recuerdo".', 'nuevaPublicacionRecuerdoWeb', 'Nuevo recuerdo');
      return this._vacio('No hay eventos', 'Crea el primero con el botón "Nuevo evento".', 'abrirEventoWeb', 'Nuevo evento');
    }
    const claves = filas.filter(e => e.estado_publicacion !== 'retirado').map(e => (this._tipoEditorial(e.tipo) || this.tab) + ':' + e.id);
    const titulo = esFinal ? 'Finales felices' : (esPrensa ? 'Prensa' : (esRecuerdo ? 'Recuerdos' : 'Eventos'));
    const sub = esFinal ? 'Galería de animales que encontraron su hogar, con su tipo de animal. También salen los animales adoptados publicados en Animales.' : (esPrensa ? 'Entrevistas, reportajes y apariciones en medios de comunicación.' : (esRecuerdo ? 'Historias y recuerdos de la asociación.' : 'Agenda pública de la asociación.'));
    const colTipo = `<th scope="col">${esFinal ? 'Tipo de animal' : 'Tipo'}</th>`;
    const claseTabla = 'web-tabla--evento' + (esFinal ? ' web-tabla--final' : '') + (esPrensa ? ' web-tabla--prensa' : '');
    const tablaEditorial = filas.length ? `<table class="data-table web-tabla ${claseTabla}"><thead><tr><th scope="col">${esFinal ? 'Nombre' : 'Título'}</th>${colTipo}<th scope="col">Actualizado</th><th scope="col">Estado web</th><th scope="col">Completitud</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${filas.map(e => this._filaEvento(e)).join('')}</tbody></table>` : '';
    const tablaAnimales = esFinal ? this._tablaAnimalesFinalFeliz(filasAnimales) : '';
    return this._tablaCard(titulo, sub, filas.length + filasAnimales.length, tablaEditorial + tablaAnimales, claves);
  },

  /** Pie de la tabla de animales: avisa y permite traer la página siguiente. */
  _pieAnimales() {
    // Con el filtro en servidor el total ya es el filtrado; sin eco, no se sabe.
    if (this._hayFiltros() && !this._filtroServidor) return '';
    // Sin el eco del backend no se sabe si `total` cuenta solo las publicaciones:
    // mejor no enseñar contadores que enseñarlos falsos.
    if (!this._filtroServidor) return '';
    const pag = this.paginacionAnimales || {};
    const total = Number(pag.total) || 0;
    const mostrados = (this.animales || []).length;
    if (!total || mostrados >= total) return '';
    return `<div class="web-lista-pie">
      <span class="web-sub">Mostrando ${mostrados} de ${total} publicaciones</span>
      <button type="button" class="btn btn-outline-green btn-sm" data-action="cargarMasAnimalesWeb">${Icons.refresh} Cargar más</button>
    </div>`;
  },

  async cargarMasAnimales() {
    const pag = this.paginacionAnimales || {};
    const page = (Number(pag.page) || 1) + 1;
          const pageSize = Number(pag.pageSize) || 500;
    try {
      const res = await API.getWebAnimales(Object.assign(this._paramsAnimales(page), { pageSize }));
      const vistos = {};
      (this.animales || []).forEach(a => { vistos[String(a.animal_id)] = true; });
      const nuevos = ((res && res.data) || []).filter(a => a && !vistos[String(a.animal_id)]);
      this.animales = (this.animales || []).concat(nuevos);
      this.paginacionAnimales = (res && res.pagination) || Object.assign({}, pag, { page, total: this.animales.length });
      if (res && res.filtro_con_publicacion === '1') this._filtroServidor = true;
      this._renderPantalla();
    } catch (err) {
      this._snackErr(err, 'No se pudieron cargar más publicaciones');
    }
  },

  /** Tabla de fichas de animales adoptados que la web pública pinta en la galería. */
  _tablaAnimalesFinalFeliz(lista) {
    if (!lista || !lista.length) return '';
    return `<div class="web-finales-origen">
      <div class="web-finales-origen-head"><h4 class="web-finales-origen-titulo">Animales adoptados publicados en la web <span class="web-list-count">${lista.length}</span></h4>
      <p class="web-nota">La web pinta en Finales felices la ficha del animal cuando está publicada y adoptada (o con categoría «Adoptados»). Se edita en <b>Animales</b>: al ocultarla o cambiar su estado, deja de salir en la galería.</p></div>
      <table class="data-table web-tabla web-tabla--final web-tabla--final-animal"><thead><tr><th scope="col">Nombre</th><th scope="col">Tipo de animal</th><th scope="col">Actualizado</th><th scope="col">Estado web</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${lista.map(a => this._filaFinalFelizAnimal(a)).join('')}</tbody></table>
    </div>`;
  },

  _filaFinalFelizAnimal(a) {
    const id = String(a.animal_id || '');
    const nombre = a.nombre || a.titulo || '—';
    const especie = a.especie || '';
    const adoptado = String(a.estado_animal || '').toLowerCase() === 'adoptado';
    const estadoAnimal = this._estadoPublicoLabel(a.estado_publico || a.estado_animal || '');
    const aviso = !adoptado ? `<div class="web-sub web-finales-aviso">Estado del animal: ${this._esc(estadoAnimal)}. Si no debe salir aquí, cambia su categoría pública en la ficha web o su estado.</div>` : '';
    const icono = especie === 'Perro' ? Icons.dog : (especie === 'Gato' ? Icons.cat : Icons.paw);
    return `<tr>
      <td data-label="Nombre"><div class="web-celda-nombre"><span class="web-item-icon" aria-hidden="true">${icono}</span><div class="web-celda-texto"><b>${this._esc(nombre)}</b><div class="web-sub">Ficha de animal${a.slug ? ` · <code>${this._esc(a.slug)}</code>` : ''}</div></div></div></td>
      <td data-label="Tipo de animal"><span class="chip-neutral">${this._esc(especie || 'Sin indicar')}</span></td>
      <td data-label="Actualizado"><span class="web-sub" title="Última actualización">${this._esc(this._fechaCorta(a.actualizado_en))}</span></td>
      <td data-label="Estado web"><span class="estado-badge ${this.estadoCls(a.estado_publicacion)}">${this._esc(this.estadoLabel(a.estado_publicacion))}</span><div class="web-sub">${adoptado ? 'Animal adoptado' : 'Animal sin adoptar'}</div>${aviso}</td>
      <td data-label="Acciones" class="table-actions"><button type="button" class="btn btn-outline-green btn-sm" data-action="abrirAnimalWeb" data-arg0="${this._esc(id)}">${Icons.pencil} Editar en Animales</button>${a.slug ? `<a class="btn btn-outline-green btn-sm" href="https://gruponebak.net/publicaciones/${encodeURIComponent(a.slug)}.html" target="_blank" rel="noopener">${Icons.eye} Ver ficha</a>` : ''}</td>
    </tr>`;
  },

  _filaAnimal(a) {
    const faltan = (a.completitud && a.completitud.faltan) || [];
    const retirado = a.estado_publicacion === 'retirado';
    const publicado = a.estado_publicacion === 'publicado';
    const publicoEfectivo = a.estado_publico_efectivo || a.estado_publico || '';
    const id = String(a.animal_id || '');
    const sel = retirado ? '' : `<input type="checkbox" class="web-sel" data-change="toggleSelWeb" data-cpass="el" data-carg0="animal" data-carg1="${this._esc(id)}" ${this._estaSel('animal', id) ? 'checked' : ''} aria-label="Seleccionar ${this._esc(a.nombre || 'animal')}">`;
    const icono = a.especie === 'Perro' ? Icons.dog : (a.especie === 'Gato' ? Icons.cat : Icons.paw);
    const fechaFicha = this._fechaFichaActualizadaWeb(a);
    const fichaCambiada = !!(a.publicacion_id && publicado && this.fichaCambiadaDespuesDePublicar(fechaFicha, a.actualizado_en));
    return `<tr>
      <td data-label="Animal">
        <div class="web-celda-nombre">${sel}<span class="web-item-icon" aria-hidden="true">${icono}</span><div class="web-celda-texto"><b>${this._esc(a.nombre || '—')}</b>${a.urgente ? ' <span class="urgente-badge">Urgente</span>' : ''}<div class="web-sub">${this._esc(a.especie || '')}${a.slug ? ` · <code>${this._esc(a.slug)}</code>` : ''}</div></div></div>
      </td>
      <td data-label="Actualizado"><span class="web-sub" title="Última actualización">${this._esc(this._fechaCorta(a.actualizado_en))}</span></td>
      <td data-label="Estado web"><span class="estado-badge ${this.estadoCls(a.estado_publicacion)}">${this._esc(this.estadoLabel(a.estado_publicacion))}</span>${this._guardando['animal:' + id] ? '<div class="web-sub web-guardando">Guardando…</div>' : ''}${publicoEfectivo ? `<div class="web-sub">${this._esc(this._estadoPublicoLabel(publicoEfectivo))}${publicado && this.esAnimalFinalFeliz(a) ? ' · aparece en Finales felices' : ''}</div>` : ''}${a.featured ? ' <span class="chip-neutral">Destacado</span>' : ''}${fichaCambiada ? this._avisoFichaCambiadaHtml(fechaFicha, a.actualizado_en, id, { compacto: true }) : ''}</td>
      <td data-label="Completitud">${this._chipCompletitud(faltan)}</td>
      <td data-label="Acciones" class="table-actions${a.publicacion_id ? '' : ' table-actions--single'}">
        ${retirado
          ? `<span class="web-sub" title="Enlace retirado (410); el slug sigue reservado">Enlace 410 · slug reservado</span>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="restaurarWebAnimal" data-arg0="${this._esc(a.animal_id)}" data-arg1="${this._esc(a.nombre || '')}">Restaurar</button>`
          : `<button type="button" class="btn ${a.publicacion_id ? 'btn-outline-green' : 'btn-primary'} btn-sm" data-action="abrirAnimalWeb" data-arg0="${this._esc(a.animal_id)}">${Icons.pencil} ${a.publicacion_id ? 'Editar' : 'Configurar'}</button>
        <details class="action-menu">
          <summary class="btn btn-outline-green btn-sm web-more-btn" aria-label="Más acciones" title="Más acciones"><span aria-hidden="true">⋮</span><span class="web-more-text">Más</span></summary>
          <div class="action-menu-list">
            ${a.publicacion_id
              ? (publicado
                ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="cambiarEstadoWeb" data-arg0="animal" data-arg1="${this._esc(id)}" data-arg2="oculto">${Icons.eye} Ocultar</button>`
                : `<button type="button" class="btn btn-outline-green btn-sm" data-action="cambiarEstadoWeb" data-arg0="animal" data-arg1="${this._esc(id)}" data-arg2="publicado">${Icons.checkCircle} Publicar</button>`)
              : ''}
            ${a.publicacion_id ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="previewWeb" data-arg0="animal" data-arg1="${this._esc(id)}">${Icons.fileText} Ver JSON</button>` : ''}
            ${fichaCambiada ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="republicarWebAnimal" data-arg0="${this._esc(id)}" title="Guardar de nuevo la publicación y regenerar la página con la ficha actual">${Icons.refresh} Republicar</button>` : ''}
            ${publicado && a.slug ? `<a class="btn btn-outline-green btn-sm" href="https://gruponebak.net/publicaciones/${encodeURIComponent(a.slug)}.html" target="_blank" rel="noopener">${Icons.eye} Ver ficha</a>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="copiarEnlaceWeb" data-arg0="${this._esc(a.slug)}" data-arg1="${this._esc(a.nombre || '')}" title="Copiar el enlace de la página estática canónica">${Icons.clipboard} Copiar enlace</button>` : ''}
            ${a.publicacion_id && !publicado
              ? `<button type="button" class="btn btn-danger btn-sm" data-action="retirarWebAnimal" data-arg0="${this._esc(a.animal_id)}" data-arg1="${this._esc(a.nombre || '')}" title="Retirar (410): el enlace pasa a lápida y el slug queda reservado">${Icons.trash} Retirar</button>` : ''}
            ${a.publicacion_id && !publicado
              ? `<button type="button" class="btn btn-danger btn-sm" data-action="eliminarWebAnimal" data-arg0="${this._esc(a.animal_id)}" data-arg1="${this._esc(a.nombre || '')}" title="Eliminar publicación web (solo configuración, la ficha del animal no se modifica)">${Icons.trash} Eliminar borrador</button>`
              : ''}
          </div>
        </details>`}
      </td>
    </tr>`;
  },

  _filaEvento(e) {
    const faltan = (e.completitud && e.completitud.faltan) || [];
    const retirado = e.estado_publicacion === 'retirado';
    const publicado = e.estado_publicacion === 'publicado';
    const id = String(e.id || '');
    const tipo = this._tipoEditorial(e.tipo) || 'evento';
    const esFinal = tipo === 'final_feliz';
    const esPrensa = this._esPrensa(e);
    const sel = retirado ? '' : `<input type="checkbox" class="web-sel" data-change="toggleSelWeb" data-cpass="el" data-carg0="${this._esc(tipo)}" data-carg1="${this._esc(id)}" ${this._estaSel(tipo, id) ? 'checked' : ''} aria-label="Seleccionar ${this._esc(e.titulo || 'publicación')}">`;
    const icono = esFinal ? (Icons.heart || Icons.checkCircle || Icons.paw) : (esPrensa ? (Icons.newspaper || Icons.fileText || Icons.calendar) : (tipo === 'recuerdo' ? (Icons.fileText || Icons.calendar) : Icons.calendar));
    const etiquetaTipo = esFinal ? (e.especie || 'Sin indicar') : (tipo === 'recuerdo' ? (esPrensa ? 'Prensa' : (e.recuerdo_tipo === 'evento' ? 'Recuerdo · evento' : 'Recuerdo')) : 'Evento');
    const sufijoTipo = `<td data-label="${esFinal ? 'Tipo de animal' : 'Tipo'}"><span class="chip-neutral">${this._esc(etiquetaTipo)}</span></td>`;
    const subTitulo = esFinal
      ? (e.origen_tipo === 'animal' ? 'Animal adoptado' : 'Subido a mano')
      : `${this._esc(e.categoria || '')}${e.slug ? ` · <code>${this._esc(e.slug)}</code>` : ''}`;
    const iconoPortada = esFinal && e.media && e.media.coverImage && e.media.coverImage.src
      ? `<img src="${this._esc(this._miniaturaMedia(e.media.coverImage.src, 160) || e.media.coverImage.src)}" alt="" loading="lazy" decoding="async" style="width:38px;height:38px;object-fit:cover;border-radius:8px;flex:none">`
      : `<span class="web-item-icon" aria-hidden="true">${icono}</span>`;
    return `<tr>
      <td data-label="${esFinal ? 'Nombre' : 'Título'}">
        <div class="web-celda-nombre">${sel}${iconoPortada}<div class="web-celda-texto"><b>${this._esc(e.titulo || '—')}</b><div class="web-sub">${subTitulo}</div></div></div>
      </td>
      ${sufijoTipo}
      <td data-label="Actualizado"><span class="web-sub" title="Última actualización">${this._esc(this._fechaCorta(e.actualizado_en))}</span></td>
      <td data-label="Estado web"><span class="estado-badge ${this.estadoCls(e.estado_publicacion)}">${this._esc(this.estadoLabel(e.estado_publicacion))}</span>${this._guardando[tipo + ':' + id] ? '<div class="web-sub web-guardando">Guardando…</div>' : ''}</td>
      <td data-label="Completitud">${this._chipCompletitud(faltan)}</td>
      <td data-label="Acciones" class="table-actions">
        ${retirado
          ? `${esFinal ? '<span class="web-sub">Fuera de la galería</span>' : '<span class="web-sub" title="Enlace retirado (410); el slug sigue reservado">Enlace 410 · slug reservado</span>'}
        <button type="button" class="btn btn-outline-green btn-sm" data-action="restaurarWebEvento" data-arg0="${this._esc(e.id)}" data-arg1="${this._esc(e.titulo || '')}">Restaurar</button>`
          : `<button type="button" class="btn btn-outline-green btn-sm" data-action="${esFinal ? 'abrirFinalFelizWeb' : 'abrirEventoWeb'}" data-arg0="${this._esc(e.id)}">${Icons.pencil} Editar</button>
        <details class="action-menu">
          <summary class="btn btn-outline-green btn-sm web-more-btn" aria-label="Más acciones" title="Más acciones"><span aria-hidden="true">⋮</span><span class="web-more-text">Más</span></summary>
          <div class="action-menu-list">
            ${esFinal ? '' : `<button type="button" class="btn btn-outline-green btn-sm" data-action="duplicarEventoWeb" data-arg0="${this._esc(e.id)}">${Icons.copy} Duplicar</button>`}
            ${publicado
              ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="cambiarEstadoWeb" data-arg0="${this._esc(tipo)}" data-arg1="${this._esc(id)}" data-arg2="oculto">${Icons.eye} Ocultar</button>`
              : `<button type="button" class="btn btn-outline-green btn-sm" data-action="cambiarEstadoWeb" data-arg0="${this._esc(tipo)}" data-arg1="${this._esc(id)}" data-arg2="publicado">${Icons.checkCircle} Publicar</button>`}
            <button type="button" class="btn btn-outline-green btn-sm" data-action="previewWeb" data-arg0="${this._esc(tipo)}" data-arg1="${this._esc(id)}">${Icons.fileText} Ver JSON</button>
            ${publicado && e.slug ? `<a class="btn btn-outline-green btn-sm" href="https://gruponebak.net/publicaciones/${encodeURIComponent(e.slug)}.html" target="_blank" rel="noopener">${Icons.eye} Ver ficha</a>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="copiarEnlaceWeb" data-arg0="${this._esc(e.slug)}" data-arg1="${this._esc(e.titulo || '')}" title="Copiar el enlace de la página estática canónica">${Icons.clipboard} Copiar enlace</button>` : ''}
            <button type="button" class="btn btn-danger btn-sm" data-action="archivarWeb" data-arg0="${this._esc(id)}" aria-label="${esFinal ? 'Quitar' : 'Retirar'} ${this._esc(e.titulo || 'publicación')}" title="${esFinal ? 'Lo quita de la galería sin lápida 410' : 'Retirar (410): el enlace pasa a lápida y el slug queda reservado'}">${Icons.trash} ${esFinal ? 'Quitar' : 'Retirar'}</button>
            ${!publicado
              ? `<button type="button" class="btn btn-danger btn-sm" data-action="eliminarWebEvento" data-arg0="${this._esc(id)}" data-arg1="${this._esc(e.titulo || '')}" title="Eliminar publicación web (solo borradores u ocultas; no se puede deshacer)">${Icons.trash} Eliminar borrador</button>`
              : ''}
          </div>
        </details>`}
      </td>
    </tr>`;
  },

  _filaGrupo(g) {
    const faltan = (g && g.completitud && g.completitud.faltan) || [];
    const retirado = g.estado_publicacion === 'retirado';
    const publicado = g.estado_publicacion === 'publicado';
    const estadoPublico = g.estado_publico || '';
    const nombres = Array.isArray(g.miembros_nombres) ? g.miembros_nombres : [];
    const miembros = nombres.length ? nombres : [];
    const conflicto = !!g.conflicto_individual_publicado;
    const id = String(g.grupo_id || '');
    const sel = (g.publicacion_id && !retirado) ? `<input type="checkbox" class="web-sel" data-change="toggleSelWeb" data-cpass="el" data-carg0="grupo" data-carg1="${this._esc(id)}" ${this._estaSel('grupo', id) ? 'checked' : ''} aria-label="Seleccionar ${this._esc(g.nombre || 'grupo')}">` : '';
    return `<tr>
      <td data-label="Grupo">
        <div class="web-celda-nombre">${sel}<span class="web-item-icon" aria-hidden="true">${Icons.users}</span><div class="web-celda-texto"><b>${this._esc(g.nombre || '—')}</b>${g.urgente ? ' <span class="urgente-badge">Urgente</span>' : ''}<div class="web-sub">${Number(g.miembros_count) || 0} miembro${Number(g.miembros_count) === 1 ? '' : 's'}${g.slug ? ` · <code>${this._esc(g.slug)}</code>` : ''}</div></div></div>
      </td>
      <td data-label="Miembros"><span class="web-sub">${this._esc(miembros.join(', ') || '—')}</span>${conflicto ? '<div class="web-sub">Hay publicaciones individuales publicadas: resuélvelas para publicar el grupo.</div>' : ''}</td>
      <td data-label="Actualizado"><span class="web-sub" title="Última actualización">${this._esc(this._fechaCorta(g.actualizado_en))}</span></td>
      <td data-label="Estado web"><span class="estado-badge ${this.estadoCls(g.estado_publicacion)}">${this._esc(this.estadoLabel(g.estado_publicacion))}</span>${this._guardando['grupo:' + String(g.grupo_id)] ? '<div class="web-sub web-guardando">Guardando…</div>' : ''}${estadoPublico ? `<div class="web-sub">${this._esc(this._estadoPublicoLabel(estadoPublico))}</div>` : ''}</td>
      <td data-label="Completitud">${this._chipCompletitud(faltan)}</td>
      <td data-label="Acciones" class="table-actions${g.publicacion_id ? '' : ' table-actions--single'}">
        ${retirado
          ? `<span class="web-sub" title="Enlace retirado (410); el slug sigue reservado">Enlace 410 · slug reservado</span>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="restaurarWebGrupo" data-arg0="${this._esc(g.grupo_id)}" data-arg1="${this._esc(g.nombre || '')}">Restaurar</button>`
          : `<button type="button" class="btn ${g.publicacion_id ? 'btn-outline-green' : 'btn-primary'} btn-sm" data-action="abrirGrupoWeb" data-arg0="${this._esc(g.grupo_id)}">${Icons.pencil} ${g.publicacion_id ? 'Editar' : 'Configurar'}</button>
        ${g.publicacion_id ? `<details class="action-menu">
          <summary class="btn btn-outline-green btn-sm web-more-btn" aria-label="Más acciones" title="Más acciones"><span aria-hidden="true">⋮</span><span class="web-more-text">Más</span></summary>
          <div class="action-menu-list">
            ${g.publicacion_id
              ? (publicado
                ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="ocultarWebGrupo" data-arg0="${this._esc(g.grupo_id)}">${Icons.eye} Ocultar</button>`
                : `<button type="button" class="btn btn-outline-green btn-sm" data-action="publicarWebGrupo" data-arg0="${this._esc(g.grupo_id)}">${Icons.checkCircle} Publicar</button>`)
              : ''}
            ${g.publicacion_id ? `<button type="button" class="btn btn-outline-green btn-sm" data-action="previewWebGrupo" data-arg0="${this._esc(g.grupo_id)}">${Icons.fileText} Ver JSON</button>` : ''}
            ${publicado && g.slug ? `<a class="btn btn-outline-green btn-sm" href="https://gruponebak.net/publicaciones/${encodeURIComponent(g.slug)}.html" target="_blank" rel="noopener">${Icons.eye} Ver ficha</a>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="copiarEnlaceWeb" data-arg0="${this._esc(g.slug)}" data-arg1="${this._esc(g.nombre || '')}" title="Copiar el enlace de la página estática canónica">${Icons.clipboard} Copiar enlace</button>` : ''}
            ${g.publicacion_id && !publicado
              ? `<button type="button" class="btn btn-danger btn-sm" data-action="retirarWebGrupo" data-arg0="${this._esc(g.grupo_id)}" data-arg1="${this._esc(g.nombre || '')}" title="Retirar (410): el enlace pasa a lápida y el slug queda reservado">${Icons.trash} Retirar</button>` : ''}
            ${g.publicacion_id && !publicado && !retirado
              ? `<button type="button" class="btn btn-danger btn-sm" data-action="eliminarWebGrupo" data-arg0="${this._esc(g.grupo_id)}" data-arg1="${this._esc(g.nombre || '')}" title="Eliminar la publicación web del grupo (los animales y sus fichas no se modifican)">${Icons.trash} Eliminar borrador</button>`
              : ''}
          </div>
        </details>` : ''}`}
      </td>
    </tr>`;
  },

  /** Etiqueta legible de un campo que impide publicar. Acepta la clave
   *  (`'titulo'`) o el objeto que devuelve el backend (`{campo, mensaje}`). */
  _campoLabel(campo) {
    const clave = campo && typeof campo === 'object' ? String(campo.campo || '') : String(campo || '');
    const labels = {
      titulo: 'Título', slug: 'Slug', categoria: 'Categoría', estado_publico: 'Estado',
      estado_publicacion: 'Estado de publicación', contenido: 'Descripción', contenido_html: 'Descripción',
      imagen: 'Imagen', coverImage: 'Portada', seo: 'SEO', 'seo.metaDescription': 'Meta descripción',
      publicacion: 'Sin configurar', miembros: 'Miembros', especie: 'Tipo de animal'
    };
    return labels[clave] || clave;
  },

  /** Campos que impiden publicar una ficha (los calcula el backend). */
  _faltantesPublicacion(fila) {
    const faltan = (fila && fila.completitud && fila.completitud.faltan) || [];
    return faltan.map(f => this._campoLabel(f));
  },

  /** Campo del formulario que resuelve cada pendiente de publicación. */
  _campoDestino(campo, prefijo) {
    const clave = campo && typeof campo === 'object' ? String(campo.campo || '') : String(campo || '');
    const p = String(prefijo || 'web');
    if (clave === 'estado_publicacion') return p === 'web' ? 'web-estado-publicacion' : p + '-estado';
    const mapa = {
      titulo: p + '-titulo',
      slug: p + '-slug',
      categoria: p + '-categoria',
      estado_publico: p + '-estado-publico',
      contenido: p + '-contenido-visual',
      contenido_html: p + '-contenido-visual',
      imagen: p + '-cover-card',
      coverImage: p + '-cover-card',
      portada: p + '-cover-card',
      seo: p + '-seo-title',
      'seo.metaDescription': p + '-seo-desc',
      extracto: p + '-extracto',
      especie: p === 'we' ? 'we-ff-especie' : '',
      miembros: ''
    };
    return mapa[clave] || '';
  },

  /** Lista de lo que falta para publicar; cada campo lleva a su control. */
  /** Completa la lista del backend con lo básico que falta en el formulario. */
  _faltantesFormulario(faltan, d, opts) {
    const out = Array.isArray(faltan) ? faltan.slice() : [];
    const clave = (f) => String(f && typeof f === 'object' ? (f.campo || '') : (f || ''));
    const add = (k) => { if (!out.some(f => clave(f) === k)) out.push(k); };
    const o = opts || {};
    if (!String(d && d.titulo || o.titulo || '').trim()) add('titulo');
    if (!o.sinContenido && !String(d && (d.contenido_html || d.contenido) || o.contenido || '').trim()) add('contenido');
    if (o.portadaObligatoria && !String(o.portada || '').trim()) add('coverImage');
    return out;
  },

  _pendientesHtml(faltan, prefijo) {
    // Slug, categoría y estado público se calculan solos al guardar:
    // no tiene sentido pedirlos como tarea pendiente.
    const auto = new Set(['slug', 'categoria', 'estado_publico']);
    const clave = (f) => String(f && typeof f === 'object' ? (f.campo || '') : (f || ''));
    const lista = (Array.isArray(faltan) ? faltan : []).filter(f => !auto.has(clave(f)));
    if (!lista.length) return '';
    const chips = lista.map(f => {
      const label = this._campoLabel(f);
      const destino = this._campoDestino(f, prefijo);
      return destino
        ? `<button type="button" class="web-pendiente-chip" data-action="irCampoWeb" data-arg0="${this._esc(destino)}" title="Ir a ${this._esc(label)}">${this._esc(label)}</button>`
        : `<span class="web-pendiente-chip is-static">${this._esc(label)}</span>`;
    }).join('');
    return `<div class="web-pendientes" role="note"><span class="web-pendientes-titulo">Para publicar faltan:</span><div class="web-pendientes-chips">${chips}</div><span class="web-sub">Pulsa un campo para ir a rellenarlo.</span></div>`;
  },

  /** Abre el desplegable que lo contiene, desplaza y enfoca el campo. */
  irCampo(id) {
    if (!id || typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    let el = document.getElementById(id);
    // El editor HTML tiene un textarea oculto y una superficie visible.
    if (el && el.hidden) {
      const visual = document.getElementById(id + '-visual');
      if (visual) el = visual;
    }
    if (!el) return;
    let padre = el.parentElement;
    while (padre) {
      if (padre.tagName === 'DETAILS' && !padre.open) padre.open = true;
      padre = padre.parentElement;
    }
    const esSeccion = !!(el.classList && el.classList.contains('pub-section'));
    if (typeof el.scrollIntoView === 'function') {
      try { el.scrollIntoView({ behavior: 'smooth', block: esSeccion ? 'start' : 'center' }); } catch (e) { el.scrollIntoView(); }
    }
    if (typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
    }
    const form = el.closest ? el.closest('form') : null;
    if (form) {
      const seccion = el.closest ? el.closest('.pub-section') : null;
      const destino = seccion ? seccion.id : id.replace(/-visual$/, '');
      this._activarNavSeccion(form.querySelector('.web-form-nav'), destino);
      if (seccion) {
        // En «por secciones» se cierra el resto; en «todo» solo se abre.
        if (form.dataset.modoTodo === '1') this._alternarSeccion(seccion, true);
        else this._modoTodo(form, false);
      }
      this._guardarUltimaSeccion(this._claveUltimaSeccion(form), destino);
      // Evita que el scrollspy cambie de sección a mitad del desplazamiento suave.
      this._pubSpyNavUntil = Date.now() + 900;
    }
    if (el.classList) {
      el.classList.add('web-campo-destacado');
      setTimeout(() => { if (el.classList) el.classList.remove('web-campo-destacado'); }, 1600);
    }
  },

  _vacio(titulo, texto, accion, accionTexto) {
    return `<div class="empty-state empty-state-illustrated"><div class="empty-state-icon">${Icons.eye}</div><h3>${this._esc(titulo)}</h3><p>${this._esc(texto)}</p>${accion ? `<button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="${this._esc(accion)}">${Icons.plus} ${this._esc(accionTexto || 'Crear')}</button>` : ''}</div>`;
  },

  /** Listado de animales vacío: no hay publicaciones (las internas no se listan). */
  _sinPublicaciones() {
    const t = (this.resumen && this.resumen.totales) || {};
    const n = Number(t.sin_publicar) || 0;
    return `<div class="empty-state empty-state-illustrated">
      <div class="empty-state-icon">${Icons.eye}</div>
      <h3>Sin publicaciones de animales</h3>
      <p>${n ? `Hay ${n} animal${n === 1 ? '' : 'es'} sin publicación web. Elige cuál publicar.` : 'Cuando des de alta un animal podrás crear su publicación web desde aquí.'}</p>
      ${n ? `<button type="button" class="btn btn-primary btn-sm" style="margin-top:12px" data-action="nuevaPublicacionWeb">${Icons.plus} Publicar animal</button>` : ''}
    </div>`;
  },

  _esc(str) {
    if (typeof Dashboard !== 'undefined' && Dashboard._esc) return Dashboard._esc(str);
    if (str == null) return '';
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  },

  _snack(msg, tipo) {
    if (typeof Dashboard !== 'undefined' && Dashboard.showSnackbar) Dashboard.showSnackbar(msg, tipo || 'success');
  },

  _snackErr(err, msg) {
    if (typeof Dashboard !== 'undefined' && Dashboard._snackErr) Dashboard._snackErr(err, msg);
    else this._snack(msg, 'error');
  },

  // ==================== FILTROS / NAVEGACIÓN ====================

  /**
   * Copia una foto de la ficha del animal a la carpeta de la publicación.
   * Devuelve la URL nueva o '' si no se pudo copiar (enlace que no es de
   * Drive, error de red o fichero ilegible).
   */
  async _copiarFotoAPublicacion(pubId, src, nombre) {
    const original = String(src || '').trim();
    if (!pubId || !original) return '';
    if (!/(?:drive|docs)\.google\.com|googleusercontent\.com/i.test(original)) return '';
    try {
      const r = await API.leerMediaWeb({ url: original });
      const d = (r && r.data) || {};
      if (!d.base64) return '';
      const mime = d.mime || 'image/jpeg';
      const ext = mime === 'image/png' ? '.png' : (mime === 'image/webp' ? '.webp' : '.jpg');
      const res = await API.subirMediaWeb(pubId, 'galeria', d.base64, (nombre || 'foto') + ext, mime);
      const sub = (res && res.data) || {};
      return String(sub.url || '').trim();
    } catch (e) {
      return '';
    }
  },

  /** Id de la publicación abierta (vacío si aún no se ha guardado nunca). */
  _publicacionAbiertaId(prefijo) {
    const p = prefijo || 'web';
    const form = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('#form-body form') : null;
    const btn = form ? form.querySelector(`[data-action="aplicarAjustePortadaWeb"][data-arg0="${p}"]`) : null;
    return btn ? String(btn.getAttribute('data-arg1') || '') : '';
  },

  /**
   * Añade las fotos de la ficha del animal a la galería. Cada foto se copia
   * antes a la carpeta de la publicación: un recorte posterior cambia la
   * publicación y nunca la ficha del animal.
   */
  async usarFotosAnimalWeb() {
    if (this._copiandoFotos) return;
    const origen = this._webOrigen || {};
    const fotos = this._fotosFichaAnimal(origen);
    
    const portada = String(origen.portada_url || origen.foto || '').trim();
    if (!fotos.length) {
      this._snack('La ficha del animal no tiene ni portada ni fotos. Sube aquí las imágenes que quieras publicar.', 'warning');
      return;
    }
    const items = this._leerGaleriaItems('web');
    // Se deduplica por el origen (URL de la ficha del animal), no por la URL
    // de la copia en la publicación, que cambia en cada importación.
    const existentes = new Set(items.map(x => String(x.origen || '').trim()).filter(Boolean));
    const nuevas = fotos.filter(f => !existentes.has(String(f.src || '').trim()));
    if (!nuevas.length) { this._snack('Las fotos del animal ya están en la galería', 'info'); this.ocultarImportarFotosWeb(); return; }
    this._copiandoFotos = true;
    const total = nuevas.length;
    const hayProgreso = typeof Dashboard !== 'undefined'
      && typeof Dashboard.showLoading === 'function' && typeof Dashboard.loadingProgreso === 'function'
      && typeof Dashboard.hideLoading === 'function';
    const boton = (typeof document !== 'undefined' && document.querySelector)
      ? document.querySelector('[data-action="usarFotosAnimalWeb"]') : null;
    const textoBoton = boton ? boton.textContent : '';
    if (boton) { boton.disabled = true; boton.textContent = 'Copiando…'; }
    if (hayProgreso) {
      Dashboard.showLoading({
        titulo: 'Copiando las fotos de la ficha…',
        total: total,
        texto: '0 de ' + total + (total === 1 ? ' foto' : ' fotos'),
        aviso: 'No cierres esta pestaña. Cada foto se copia a la publicación.'
      });
    } else {
      this._snack('Copiando ' + total + (total === 1 ? ' foto' : ' fotos') + ' de la ficha…');
    }
    try {
      // La copia necesita una publicación con id: si es nueva, se guarda un
      // borrador igual que al subir cualquier archivo.
      let pubId = this._publicacionAbiertaId('web');
      if (!pubId) {
        if (hayProgreso) Dashboard.loadingProgreso(0, total, 'Preparando la publicación…');
        else this._snack('Preparando la publicación para copiar las fotos…');
        pubId = await this._guardarBorradorPortadaWeb('web');
      }
      let copiadas = 0;
      for (let i = 0; i < total; i++) {
        const f = nuevas[i];
        if (hayProgreso) Dashboard.loadingProgreso(i, total, 'Copiando la foto ' + (i + 1) + ' de ' + total + '…');
        const nueva = pubId ? await this._copiarFotoAPublicacion(pubId, f.src, 'ficha-' + (i + 1) + '-' + Date.now()) : '';
        if (nueva) copiadas += 1;
        items.push({ src: nueva || f.src, alt: f.alt || origen.nombre || '', caption: '', origen: String(f.src || '').trim() });
        if (hayProgreso) Dashboard.loadingProgreso(i + 1, total, (i + 1) + ' de ' + total + (total === 1 ? ' foto' : ' fotos'));
      }
      this._escribirGaleriaItems('web', items);
      this.ocultarImportarFotosWeb();
      const conPortada = !!portada && nuevas.some(f => f.src === portada);
      let texto;
      if (copiadas === total) {
        texto = (total === 1 ? 'Se copió 1 foto' : 'Se copiaron ' + total + ' fotos') + ' de la ficha a la publicación'
          + (conPortada ? (total === 1 ? ', la portada.' : ', con la portada.') : '.');
      } else {
        texto = 'Se copiaron ' + copiadas + ' de ' + total + ' fotos. '
          + (total - copiadas) + (total - copiadas === 1 ? ' se quedó' : ' se quedaron')
          + ' con la imagen de la ficha; recórtala o súbela a mano si quieres cambiarla.';
      }
      if (!nuevas.some(f => f.src !== portada)) texto += ' La ficha no tiene galería propia: solo se añadió la portada.';
      this._snack(texto + ' Ordena o recorta cada una.', copiadas === total ? 'success' : 'warning');
    } catch (err) {
      this._snackErr(err, 'No se pudieron copiar las fotos: ' + this._errTexto(err));
    } finally {
      this._copiandoFotos = false;
      if (hayProgreso) Dashboard.hideLoading();
      if (boton && boton.isConnected) { boton.disabled = false; boton.textContent = textoBoton; }
    }
  },

  /**
   * Copia la descripción corta en la meta description mientras nadie haya
   * escrito una a mano. Evita dos textos distintos para la misma ficha.
   */
  _prefijoFormulario(el, porDefecto) {
    const id = String((el && el.id) || '');
    const m = /^(web|we|wg)-/.exec(id);
    return m ? m[1] : (porDefecto || 'web');
  },

  sincronizarDescripcionSeo(el) {
    const prefijo = this._prefijoFormulario(el, 'web');
    const desc = document.getElementById(prefijo + '-seo-desc');
    if (!desc) return;
    const texto = String((el && el.value) || '').slice(0, 160);
    const previo = String(desc.dataset.autoTexto || '');
    const actual = String(desc.value || '');
    // Una descripción corta larga se guardó en la meta como su recorte de 160:
    // sigue en modo automático, no es una edición manual.
    if (actual && actual !== previo && actual !== previo.slice(0, 160) && actual !== previo.trim().slice(0, 160)) return;
    desc.value = texto;
    desc.dataset.autoTexto = texto;
  },

  /** Copia el título en la meta title mientras nadie haya escrito una a mano. */
  sincronizarTituloSeo(el) {
    const prefijo = this._prefijoFormulario(el, 'web');
    const meta = document.getElementById(prefijo + '-seo-title');
    if (meta) {
      const texto = String((el && el.value) || '').trim().slice(0, 70);
      const previo = String(meta.dataset.autoTexto || '');
      const actual = String(meta.value || '').trim();
      if (!actual || actual === previo) { // la escribió una persona: se respeta
        meta.value = texto;
        meta.dataset.autoTexto = texto;
      }
    }
    // Animales: el slug automático sigue al título mientras no se edite a mano.
    if (prefijo === 'web' && el && el.id === 'web-titulo') {
      const slugEl = document.getElementById('web-slug');
      if (slugEl) {
        const previoSlug = String(slugEl.dataset.autoTexto || '');
        const actualSlug = String(slugEl.value || '').trim();
        if (!actualSlug || actualSlug === previoSlug) {
          const origen = Object.assign({}, this._webOrigen || {}, { nombre: String(el.value || '').trim() });
          const sugerido = this.slugAnimalSugerido(origen, this._slugsExistentes || []);
          slugEl.value = sugerido;
          slugEl.dataset.autoTexto = sugerido;
        }
      }
    }
  },

  /**
   * Retira el bloque de CSS que guardaban versiones anteriores del botón
   * (marcado con MARCA_CSS_ADOPCION_*). Los estilos ya viajan inline en el
   * HTML; el CSS propio de la publicación se conserva.
   */
  _quitarCssGeneradoWeb() {
    const editor = (typeof Dashboard !== 'undefined' && typeof Dashboard._htmlEditor === 'function')
      ? Dashboard._htmlEditor('web-contenido') : null;
    const bloqueEditor = editor && editor.closest ? editor.closest('.html-editor-field') : null;
    const campo = bloqueEditor ? bloqueEditor.querySelector('[data-css-editor]') : null;
    if (!campo) return;
    const actual = String(campo.value || '');
    const ini = actual.indexOf(MARCA_CSS_ADOPCION_INI);
    const fin = actual.indexOf(MARCA_CSS_ADOPCION_FIN);
    if (ini === -1 || fin <= ini) return;
    const nuevo = (actual.slice(0, ini) + actual.slice(fin + MARCA_CSS_ADOPCION_FIN.length))
      .replace(/\n{3,}/g, '\n\n').trim();
    campo.value = nuevo;
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  },

  /** Normaliza la elección del modal de «Generar datos». */
  _opcionesGenerarDatosWeb(modo, extra) {
    const m = modo === 'extra' ? 'extra' : 'ficha';
    if (m === 'ficha') return { ok: true, modo: 'ficha', extra: '' };
    const texto = String(extra == null ? '' : extra).replace(/\s+/g, ' ').trim().slice(0, 600);
    if (!texto) {
      return { ok: false, error: 'Escribe la descripción extra o elige «Aplicar solo lo que hay en la ficha».' };
    }
    return { ok: true, modo: 'extra', extra: texto };
  },

  /** Abre el modal de «Generar datos» y resuelve con { modo, extra } o null. */
  _abrirModalGenerarDatosWeb() {
    return new Promise(resolve => {
      const modal = (typeof document !== 'undefined') ? document.getElementById('web-gen-datos-modal') : null;
      if (!modal) { resolve({ modo: 'ficha', extra: '' }); return; }
      const rFicha = document.getElementById('web-gen-datos-modo-ficha');
      const rExtra = document.getElementById('web-gen-datos-modo-extra');
      const grupo = document.getElementById('web-gen-datos-extra-grupo');
      const input = document.getElementById('web-gen-datos-extra');
      const error = document.getElementById('web-gen-datos-error');
      const aceptar = document.getElementById('web-gen-datos-aceptar');
      const cancelar = document.getElementById('web-gen-datos-cancelar');
      const cerrar = document.getElementById('web-gen-datos-cerrar');
      if (rFicha) rFicha.checked = true;
      if (rExtra) rExtra.checked = false;
      if (input) input.value = '';
      if (error) { error.hidden = true; error.textContent = ''; }
      if (grupo) grupo.hidden = true;
      const modo = () => (rExtra && rExtra.checked ? 'extra' : 'ficha');
      const sincronizar = (enfocar) => {
        const m = modo();
        if (grupo) grupo.hidden = m !== 'extra';
        if (error) { error.hidden = true; error.textContent = ''; }
        if (enfocar && m === 'extra' && input && typeof input.focus === 'function') {
          try { input.focus(); } catch (e) { /* sin foco */ }
        }
      };
      const cerrarModal = (valor) => this._cerrarModalGenerarDatosWeb(valor);
      if (input) input.oninput = () => { if (error) { error.hidden = true; error.textContent = ''; } };
      if (rFicha) rFicha.onchange = () => sincronizar(false);
      if (rExtra) rExtra.onchange = () => sincronizar(true);
      if (aceptar) aceptar.onclick = () => {
        const op = this._opcionesGenerarDatosWeb(modo(), input ? input.value : '');
        if (!op.ok) {
          if (error) { error.textContent = op.error; error.hidden = false; }
          if (input && typeof input.focus === 'function') { try { input.focus(); } catch (e) { /* sin foco */ } }
          return;
        }
        cerrarModal({ modo: op.modo, extra: op.extra });
      };
      if (cancelar) cancelar.onclick = () => cerrarModal(null);
      if (cerrar) cerrar.onclick = () => cerrarModal(null);
      modal._resolve = resolve;
      modal.onclick = (e) => { if (e.target === modal) cerrarModal(null); };
      modal.style.zIndex = '1150';
      const opening = modal.style.display !== 'flex';
      if (typeof Dashboard !== 'undefined' && typeof Dashboard._prepararModalParaAbrir === 'function') Dashboard._prepararModalParaAbrir(modal);
      modal.style.display = 'flex';
      if (this._genDatosEsc && typeof document !== 'undefined' && document.removeEventListener) {
        document.removeEventListener('keydown', this._genDatosEsc, true);
      }
      this._genDatosEsc = (ev) => {
        if (ev.key !== 'Escape') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
        this._cerrarModalGenerarDatosWeb(null);
      };
      if (typeof document !== 'undefined' && document.addEventListener) {
        document.addEventListener('keydown', this._genDatosEsc, true);
      }
      if (typeof Dashboard !== 'undefined') {
        if (typeof Dashboard._modalPush === 'function') Dashboard._modalPush('web-gen-datos-modal');
        if (opening) {
          if (typeof Dashboard._modalCaptureFocus === 'function') Dashboard._modalCaptureFocus('web-gen-datos-modal');
          if (typeof Dashboard._modalScrollLock === 'function') Dashboard._modalScrollLock(true);
        }
      }
      const foco = rFicha || aceptar;
      if (foco && typeof foco.focus === 'function') {
        try { foco.focus({ preventScroll: true }); } catch (e) { try { foco.focus(); } catch (e2) { /* sin foco */ } }
      }
    });
  },

  /** Cierra el modal de «Generar datos» y resuelve la promesa pendiente. */
  _cerrarModalGenerarDatosWeb(valor) {
    const modal = (typeof document !== 'undefined') ? document.getElementById('web-gen-datos-modal') : null;
    if (!modal || modal.style.display === 'none') return;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._cerrarModalConSalida === 'function') Dashboard._cerrarModalConSalida(modal);
    else modal.style.display = 'none';
    if (this._genDatosEsc && typeof document !== 'undefined' && document.removeEventListener) {
      document.removeEventListener('keydown', this._genDatosEsc, true);
    }
    this._genDatosEsc = null;
    if (typeof Dashboard !== 'undefined') {
      if (typeof Dashboard._modalScrollLock === 'function') Dashboard._modalScrollLock(false);
      if (typeof Dashboard._modalRemove === 'function') Dashboard._modalRemove('web-gen-datos-modal');
      if (typeof Dashboard._modalRestoreFocus === 'function') Dashboard._modalRestoreFocus('web-gen-datos-modal');
    }
    modal.onclick = null;
    const extraInput = document.getElementById('web-gen-datos-extra');
    if (extraInput) extraInput.oninput = null;
    ['web-gen-datos-modo-ficha', 'web-gen-datos-modo-extra'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.onchange = null;
    });
    ['web-gen-datos-aceptar', 'web-gen-datos-cancelar', 'web-gen-datos-cerrar'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.onclick = null;
    });
    const r = modal._resolve;
    modal._resolve = null;
    if (r) r(valor || null);
  },

  /**
   * Botón «Generar datos» de la publicación de animal: abre el modal para
   * elegir entre usar solo la ficha o añadir una descripción extra y pide a
   * Groq (vía backend) los textos. Rellena la descripción corta, la meta
   * description (a través de sincronizarDescripcionSeo) y la larga con
   * estilos inline para que se pinte igual en la web externa.
   */
  async generarDatosAnimalWeb(animalId) {
    const boton = document.getElementById('web-generar-datos-btn');
    const estado = document.getElementById('web-generar-datos-estado');
    const id = String(animalId || (this._webOrigen && this._webOrigen.id) || '').trim();
    const pintarEstado = (texto, tipo) => {
      if (!estado) return;
      estado.textContent = texto || '';
      estado.classList.toggle('is-error', tipo === 'error');
      estado.classList.toggle('is-ok', tipo === 'ok');
    };
    if (!id) {
      pintarEstado('No se encontró el animal de la publicación.', 'error');
      return;
    }
    const eleccion = await this._abrirModalGenerarDatosWeb();
    if (!eleccion) return;
    const extra = eleccion.modo === 'extra' ? eleccion.extra : '';
    if (boton) {
      boton.disabled = true;
      boton.setAttribute('aria-busy', 'true');
      boton.textContent = 'Generando…';
    }
    pintarEstado(extra
      ? 'Generando la descripción con la ficha y la descripción extra…'
      : 'Generando la descripción con los datos de la ficha…');
    try {
      const res = await API.generarDescripcionWebAnimal(id, extra);
      const d = (res && res.data) || {};
      const corta = String(d.corta || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      const html = this._htmlDescripcionAdopcion(d);
      if (!corta && !html) throw new Error('La respuesta no trajo texto para la descripción.');
      if (corta) {
        const ex = document.getElementById('web-extracto');
        if (ex) {
          ex.value = corta;
          ex.dispatchEvent(new Event('input', { bubbles: true }));
          this.sincronizarDescripcionSeo(ex);
        }
      }
      if (html) {
        const editor = (typeof Dashboard !== 'undefined' && typeof Dashboard._htmlEditor === 'function')
          ? Dashboard._htmlEditor('web-contenido') : null;
        const fuente = editor ? editor.querySelector('.html-editor-source') : null;
        const visual = editor ? editor.querySelector('.html-editor-surface') : null;
        if (fuente) fuente.value = html;
        if (visual) {
          visual.innerHTML = html;
          visual.dispatchEvent(new Event('input', { bubbles: true }));
        }
        this._quitarCssGeneradoWeb();
        if (fuente) fuente.dispatchEvent(new Event('input', { bubbles: true }));
      }
      pintarEstado(extra
        ? 'Textos generados con la ficha y la descripción extra. Revisa la descripción y guarda la publicación.'
        : 'Textos generados. Revisa la descripción y guarda la publicación.', 'ok');
      this._snack(extra
        ? 'Descripción generada con la ficha y la descripción extra. Revisa el texto y guarda la publicación.'
        : 'Descripción generada. Revisa el texto y guarda la publicación.', 'success');
    } catch (err) {
      const msg = this._errTexto(err) || 'No se pudo generar la descripción';
      pintarEstado(msg, 'error');
      this._snackErr(err, msg);
    } finally {
      if (boton) {
        boton.disabled = false;
        boton.removeAttribute('aria-busy');
        boton.textContent = 'Generar datos';
      }
    }
  },

  /**
   * Botón «Generar descripción» de una publicación de recuerdo/nota de prensa:
   * pide un texto de contexto, llama a Groq (vía backend) y rellena la
   * descripción corta y la larga. El contexto es obligatorio.
   */
  async generarDescripcionRecuerdoWeb() {
    const boton = document.getElementById('web-generar-recuerdo-btn');
    const estado = document.getElementById('web-generar-recuerdo-estado');
    const pintarEstado = (texto, tipo) => {
      if (!estado) return;
      estado.textContent = texto || '';
      estado.classList.toggle('is-error', tipo === 'error');
      estado.classList.toggle('is-ok', tipo === 'ok');
    };
    const titulo = String((document.getElementById('we-titulo') || {}).value || '').trim();
    if (!titulo) {
      pintarEstado('Escribe primero el título de la publicación.', 'error');
      return;
    }
    const contexto = window.prompt('Escribe un texto con el contexto del recuerdo (qué pasó, quién participó, fecha, lugar…). Es obligatorio para generar la descripción:', '');
    if (contexto === null) return;
    const ctx = String(contexto || '').replace(/\s+/g, ' ').trim();
    if (!ctx) {
      pintarEstado('Necesito un texto de contexto para generar la descripción.', 'error');
      return;
    }
    // Anti-doble-toque: una llamada a Groq en vuelo no se repite.
    if (this._webOcupado('desc-recuerdo-web')) return;
    if (boton) {
      boton.disabled = true;
      boton.setAttribute('aria-busy', 'true');
      boton.textContent = 'Generando…';
    }
    pintarEstado('Generando la descripción con el contexto aportado…');
    try {
      const res = await API.generarDescripcionRecuerdoWeb(titulo, ctx);
      const d = (res && res.data) || {};
      const corta = String(d.corta || '').replace(/\s+/g, ' ').trim().slice(0, 160);
      const html = String(d.html || '').trim();
      if (!corta && !html) throw new Error('La respuesta no trajo texto para la descripción.');
      if (corta) {
        const ex = document.getElementById('we-extracto');
        if (ex) {
          ex.value = corta;
          ex.dispatchEvent(new Event('input', { bubbles: true }));
          this.sincronizarDescripcionSeo(ex);
        }
      }
      if (html) {
        const editor = (typeof Dashboard !== 'undefined' && typeof Dashboard._htmlEditor === 'function')
          ? Dashboard._htmlEditor('we-contenido') : null;
        const fuente = editor ? editor.querySelector('.html-editor-source') : null;
        const visual = editor ? editor.querySelector('.html-editor-surface') : null;
        if (fuente) fuente.value = html;
        if (visual) {
          visual.innerHTML = html;
          visual.dispatchEvent(new Event('input', { bubbles: true }));
        }
        if (fuente) fuente.dispatchEvent(new Event('input', { bubbles: true }));
      }
      pintarEstado('Descripción generada. Revisa el texto y guarda la publicación.', 'ok');
      this._snack('Descripción generada. Revisa el texto y guarda la publicación.', 'success');
    } catch (err) {
      const msg = this._errTexto(err) || 'No se pudo generar la descripción';
      pintarEstado(msg, 'error');
      this._snackErr(err, msg);
    } finally {
      this._webLibre('desc-recuerdo-web');
      if (boton) {
        boton.disabled = false;
        boton.removeAttribute('aria-busy');
        boton.textContent = 'Generar descripción';
      }
    }
  },

  /** Marca o desmarca una foto de un miembro en la galería del grupo. */
  alternarFotoGrupoWeb(el) {
    if (!el) return;
    const src = String(el.getAttribute ? (el.getAttribute('data-src') || '') : (el.dataset && el.dataset.src) || '').trim();
    if (!src) return;
    const alt = String(el.getAttribute ? (el.getAttribute('data-alt') || '') : (el.dataset && el.dataset.alt) || '').trim();
    const items = this._leerGaleriaItems('wg');
    if (el.checked) {
      if (!items.some(g => g.src === src)) items.push({ src: src, alt: alt, caption: '' });
    } else {
      const filtrados = items.filter(g => g.src !== src);
      this._escribirGaleriaItems('wg', filtrados);
      return;
    }
    this._escribirGaleriaItems('wg', items);
  },

  _urlWebParams() {
    try {
      if (typeof location === 'undefined' || !location || !location.search) return new URLSearchParams();
      return new URLSearchParams(location.search);
    } catch (e) {
      return new URLSearchParams();
    }
  },

  _restaurarEstadoUrl() {
    const p = this._urlWebParams();
    const tab = p.get('web_tab');
    if (tab === 'animal' || tab === 'grupo' || tab === 'evento' || tab === 'recuerdo' || tab === 'prensa' || tab === 'final_feliz') this.tab = tab === 'grupo' ? 'animal' : tab;
    const q = p.get('web_q');
    if (q !== null) this._filtros.q = q;
    const estado = p.get('web_estado');
    if (estado !== null) this._filtros.estado = estado;
    const inc = p.get('web_incompletas');
    if (inc !== null) this._filtros.incompletas = (inc === '1' || inc === 'true');
    const orden = p.get('web_orden');
    if (orden === 'nombre' || orden === 'estado' || orden === 'actualizado') this._orden = orden;
  },

  _actualizarUrl() {
    try {
      if (typeof location === 'undefined' || !location || typeof history === 'undefined' || !history.replaceState) return;
      const url = new URL(location.href);
      const setOrDel = (key, val) => {
        if (val === '' || val === null || val === undefined || val === false) url.searchParams.delete(key);
        else url.searchParams.set(key, String(val));
      };
      setOrDel('web_tab', this.tab !== 'animal' ? this.tab : '');
      setOrDel('web_q', String(this._filtros.q || '').trim());
      setOrDel('web_estado', this._filtros.estado || '');
      setOrDel('web_incompletas', this._filtros.incompletas ? '1' : '');
      setOrDel('web_orden', this._orden !== 'nombre' ? this._orden : '');
      history.replaceState(null, '', url.toString());
    } catch (e) {}
  },

  cambiarTab(tab) {
    if (tab === 'grupo') tab = 'animal';
    const permitido = ['evento', 'recuerdo', 'prensa', 'final_feliz'].indexOf(tab) !== -1;
    this.tab = (!this._soloAnimalesWeb() && permitido) ? tab : 'animal';
    this._filtros.estado = '';
    this._filtros.incompletas = false;
    this._seleccion = [];
    this._cancelarBusqueda();
    this._actualizarUrl();
    const finish = () => {
      const el = document.getElementById('page-web-publicaciones');
      if (el) el.innerHTML = this._html();
      if (typeof Dashboard !== 'undefined' && Dashboard.injectIcons) Dashboard.injectIcons();
      this._actualizarResultadoStatus();
      const activo = document.getElementById('web-tab-' + this.tab);
      if (activo && typeof activo.focus === 'function') activo.focus();
    };
    if (!this._secundarioCargado && this.tab !== 'animal') {
      this.cargarSecundario().then(finish);
    } else {
      finish();
    }
  },

  _actualizarContadoresTabs() {
    if (this._cargando) return;
    const c = this._contadoresTab();
    const pendiente = !this._soloAnimalesWeb() && !!this._pendienteSecundario;
    const mapa = { animal: Number(c.animal.total) + (pendiente ? 0 : Number(c.grupo.total || 0)), evento: c.evento.total, recuerdo: c.recuerdo.total, prensa: c.prensa.total, final_feliz: c.final_feliz.total };
    Object.keys(mapa).forEach((k) => {
      const btn = document.getElementById('web-tab-' + k);
      if (!btn) return;
      const total = pendiente && k !== 'animal' ? '…' : mapa[k];
      const count = btn.querySelector('.web-tab-count');
      if (count) count.textContent = total;
      const sr = btn.querySelector('.sr-only');
      if (sr) sr.textContent = total === '…' ? ', sin cargar' : `, ${total} ${total === 1 ? 'publicación' : 'publicaciones'}`;
    });
  },

  /** Agrupa las pulsaciones: repintar cientos de filas por tecla se notaba. */
  buscar(q) {
    this._filtros.q = String(q || '');
    this._actualizarUrl();
    this._cancelarBusqueda();
    // Respuesta inmediata con lo ya cargado; la consulta al servidor (animales)
    // espera un retardo corto para no lanzar una petición por tecla.
    this._aplicarFiltros({ servidor: false });
    this._buscarTimer = setTimeout(() => {
      this._buscarTimer = null;
      this._aplicarFiltros();
    }, 250);
  },

  /**
   * Aplica los filtros: en animales van al servidor (q, estado e incompletas)
   * para que la búsqueda y el total cubran todo el listado, no la página
   * cargada. Grupos y eventos se filtran en cliente porque llegan completos.
   */
  _aplicarFiltros(opts) {
    this._cancelarBusqueda();
    const sel = document.getElementById('web-estado');
    if (sel) sel.value = this._filtros.estado;
    const pills = document.getElementById('web-resumen-pills');
    if (pills) pills.innerHTML = this._pillsHtml();
    const c = document.getElementById('web-lista');
    if (c) c.innerHTML = this._tabla();
    this._pintarFiltrosActivos();
    this._actualizarResultadoStatus();
    this._pintarBarraSel();
    this._actualizarUrl();
    if (this.tab === 'animal' && this._filtroServidor && (!opts || opts.servidor !== false)) return this._refrescarServidor();
  },

  /** Pide la página 1 con los filtros actuales y repinta con la respuesta. */
  async _refrescarServidor() {
    const pedido = ++this._reqFiltro;
    const c = document.getElementById('web-lista');
    if (c) c.setAttribute('aria-busy', 'true');
    try {
      const res = await API.getWebAnimales(this._paramsAnimales(1));
      if (pedido !== this._reqFiltro) return;
      this.animales = (res && res.data) || [];
      this.paginacionAnimales = (res && res.pagination) || { page: 1, pageSize: 500, total: this.animales.length, totalPages: 1 };
      if (res && res.filtro_con_publicacion === '1') this._filtroServidor = true;
      this._renderPantalla();
    } catch (err) {
      if (pedido !== this._reqFiltro) return;
      this._snackErr(err, 'No se pudo filtrar en el servidor; se muestra lo último cargado');
      if (c) c.setAttribute('aria-busy', 'false');
    }
  },

  /** Píldora del resumen: filtra por estado o por pendientes; repetir la quita. */
  filtrarResumen(clave) {
    if (clave === 'incompletas') {
      this._filtros.incompletas = !this._filtros.incompletas;
      if (this._filtros.incompletas) this._filtros.estado = '';
    } else {
      const estado = clave === 'publicado' || clave === 'borrador' || clave === 'privado' || clave === 'retirado' ? clave : '';
      this._filtros.estado = this._filtros.estado === estado ? '' : estado;
      if (this._filtros.estado) this._filtros.incompletas = false;
    }
    this._aplicarFiltros();
  },

  _cancelarBusqueda() {
    if (this._buscarTimer) {
      clearTimeout(this._buscarTimer);
      this._buscarTimer = null;
    }
  },

  filtrarEstado(estado) {
    this._filtros.estado = String(estado || '');
    if (this._filtros.estado) this._filtros.incompletas = false;
    this._aplicarFiltros();
  },

  /** ¿Hay búsqueda o estado aplicados? Distingue «sin datos» de «sin resultados». */
  _hayFiltros() {
    return !!(String(this._filtros.q || '').trim() || this._filtros.estado || this._filtros.incompletas);
  },

  _sinResultados(tipo) {
    const q = String(this._filtros.q || '').trim();
    const estado = this._filtros.estado ? this.estadoLabel(this._filtros.estado).toLowerCase() : '';
    let detalle;
    if (this._filtros.incompletas) detalle = q ? `No hay ${tipo} con pendientes que coincidan con «${q}».` : `No hay ${tipo} con pendientes.`;
    else if (q && estado) detalle = `No hay ${tipo} que coincidan con «${q}» en estado «${estado}».`;
    else if (q) detalle = `No hay ${tipo} que coincidan con «${q}».`;
    else detalle = `No hay ${tipo} en estado «${estado}».`;
    return `<div class="empty-state empty-state-illustrated">
      <div class="empty-state-icon">${Icons.search}</div>
      <h3>Sin resultados</h3>
      <p>${this._esc(detalle)} Prueba otra búsqueda o quita los filtros.</p>
      <button type="button" class="btn btn-outline-green btn-sm" style="margin-top:12px" data-action="limpiarFiltrosWeb">Limpiar filtros</button>
    </div>`;
  },

  /** Chips de los filtros activos, para no perder la orientación en el listado. */
  _filtrosActivosHtml() {
    const chips = [];
    const q = String(this._filtros.q || '').trim();
    if (q) chips.push({ clave: 'q', texto: 'Búsqueda: «' + q + '»' });
    if (this._filtros.estado) chips.push({ clave: 'estado', texto: 'Estado: ' + this.estadoLabel(this._filtros.estado) });
    if (this._filtros.incompletas) chips.push({ clave: 'incompletas', texto: 'Con pendientes' });
    if (!chips.length) return '';
    const botones = chips.map(c => `<span class="web-filtro-chip">${this._esc(c.texto)}<button type="button" class="web-filtro-quitar" data-action="quitarFiltroWeb" data-arg0="${c.clave}" aria-label="Quitar filtro: ${this._esc(c.texto)}" title="Quitar filtro">×</button></span>`).join('');
    const limpiar = chips.length > 1 ? '<button type="button" class="web-filtros-limpiar" data-action="limpiarFiltrosWeb">Limpiar todo</button>' : '';
    return `<span class="web-filtros-label">Filtros activos</span>${botones}${limpiar}`;
  },

  _pintarFiltrosActivos() {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const host = document.getElementById('web-filtros-activos');
    if (!host) return;
    const html = this._filtrosActivosHtml();
    host.innerHTML = html;
    host.hidden = !html;
  },

  /** Quita un filtro concreto y deja el foco en su control. */
  quitarFiltro(clave) {
    if (clave === 'q') {
      this._filtros.q = '';
      const input = document.getElementById('web-buscar');
      if (input) input.value = '';
    } else if (clave === 'estado') {
      this._filtros.estado = '';
    } else if (clave === 'incompletas') {
      this._filtros.incompletas = false;
    } else {
      return;
    }
    this._cancelarBusqueda();
    this._aplicarFiltros();
    const destino = document.getElementById(clave === 'q' ? 'web-buscar' : 'web-estado');
    if (destino && typeof destino.focus === 'function') destino.focus();
  },

  /** Quita búsqueda y estado y repinta la página con el buscador vacío. */
  limpiarFiltros() {
    this._filtros.q = '';
    this._filtros.estado = '';
    this._filtros.incompletas = false;
    this._cancelarBusqueda();
    const el = document.getElementById('page-web-publicaciones');
    if (!el) return;
    el.innerHTML = this._html();
    if (typeof Dashboard !== 'undefined' && Dashboard.injectIcons) Dashboard.injectIcons();
    this._pintarBarraSel();
    this._actualizarResultadoStatus();
    if (this.tab === 'animal' && this._filtroServidor) this._refrescarServidor();
    this._actualizarUrl();
    const input = document.getElementById('web-buscar');
    if (input && typeof input.focus === 'function') input.focus();
  },

  /** Abre la ficha desde el panel de salud. Las huérfanas no tienen origen. */
  abrirSalud(tipo, id) {
    if (this._soloAnimalesWeb() && tipo !== 'animal') return;
    if (tipo === 'animal') return this.abrirAnimal(id);
    if (tipo === 'grupo') return this.abrirGrupo(id);
    return this.abrirEvento(id);
  },

  // ==================== NUEVA PUBLICACIÓN (selector) ====================

  async nuevaPublicacion() {
    // El panel de la página se anima con transform: eso rompería position:fixed.
    // El selector vive en <body> (uno solo) para cubrir la pantalla completa.
    let host = document.getElementById('web-picker');
    if (!host) {
      host = document.createElement('div');
      host.id = 'web-picker';
      host.className = 'web-picker';
      document.body.appendChild(host);
    }
    this._pickerQ = '';
    // Los candidatos se piden al abrir: el listado del gestor ya no arrastra
    // cientos de animales sin publicación en la primera carga.
    host.innerHTML = this._pickerHtml({ cargando: !this._candidatosCargados });
    host.hidden = false;
    document.body.classList.add('web-picker-abierto');
    this._pickerEsc = this._pickerEsc || ((ev) => { if (ev.key === 'Escape') this.cerrarPicker(); });
    document.addEventListener('keydown', this._pickerEsc);
    const input = host.querySelector('input');
    if (input && typeof input.focus === 'function') input.focus();
    if (this._candidatosCargados && Array.isArray(this.candidatos)) return;
    try {
      const res = await API.getWebAnimales({ pageSize: 500, page: 1, con_publicacion: 0 });
      this.candidatos = (res && res.data) || [];
      this._candidatosServidor = !!(res && res.filtro_con_publicacion === '0');
      const total = Number(res && res.pagination && res.pagination.total);
      this._candidatosTotal = isFinite(total) && total >= this.candidatos.length ? total : this.candidatos.length;
      this._candidatosCargados = true;
    } catch (err) {
      this._invalidarCandidatos();
      const lista = document.getElementById('web-picker-lista');
      if (lista) {
        lista.setAttribute('aria-busy', 'false');
        lista.innerHTML = '<p class="web-picker-vacio">No se pudieron cargar los animales sin publicación. Cierra y vuelve a intentarlo.</p>';
      }
      this._snackErr(err, 'No se pudieron cargar los animales');
      return;
    }
    const actualizado = document.getElementById('web-picker');
    if (!actualizado) return;
    const q = (actualizado.querySelector('input') && actualizado.querySelector('input').value) || '';
    this._pickerQ = q;
    actualizado.innerHTML = this._pickerHtml();
    const input2 = actualizado.querySelector('input');
    if (input2) { input2.value = q; input2.focus(); }
  },

  /** Lista de candidatos: la del selector, o el listado si aún no se cargó. */
  _fuenteCandidatos() {
    return Array.isArray(this.candidatos) ? this.candidatos : (this.animales || []);
  },

  /** Vacía la lista en memoria de animales sin publicación; se pedirá al abrir el selector. */
  _invalidarCandidatos() {
    this.candidatos = null;
    this._candidatosCargados = false;
    this._candidatosServidor = false;
    this._candidatosTotal = 0;
  },

  /** Quita del selector un animal que ya se ha publicado, sin volver a pedir la lista. */
  _quitarCandidato(animalId) {
    if (!Array.isArray(this.candidatos)) return;
    const id = String(animalId || '');
    if (!id) return;
    const antes = this.candidatos.length;
    this.candidatos = this.candidatos.filter(a => !a || String(a.animal_id) !== id);
    if (this.candidatos.length < antes && Number(this._candidatosTotal) > 0) this._candidatosTotal -= 1;
  },

  /** Guarda en la caché de slugs de reserva un slug recién publicado. */
  _recordarSlugWeb(slug) {
    const s = this.normalizarSlug(slug || '');
    if (!s || !Array.isArray(this._slugsFallback)) return;
    if (this._slugsFallback.indexOf(s) === -1) this._slugsFallback.push(s);
  },

  /** El selector tiene todos los animales sin publicación (no se cortó por paginación). */
  _candidatosCompletos() {
    return this._candidatosCargados && Array.isArray(this.candidatos)
      && Number(this._candidatosTotal) <= this.candidatos.length;
  },

  /** El listado de animales con publicación está completo: sin filtros ni más páginas. */
  _animalesPublicadosCompletos() {
    if (!this._cargado || !this._filtroServidor || !Array.isArray(this.animales)) return false;
    const f = this._filtros || {};
    if (String(f.q || '').trim() || f.estado || f.incompletas) return false;
    const pg = this.paginacionAnimales || {};
    if (pg.page && Number(pg.page) !== 1) return false;
    return !(Number(pg.total) > this.animales.length);
  },

  /** Animales adoptados a partir de las listas ya cargadas, o `null` si faltan datos. */
  _adoptadosDeListasCargadas() {
    if (!this._candidatosCompletos() || !this._animalesPublicadosCompletos()) return null;
    const adoptados = (lista) => (lista || []).filter(a => a && String(a.estado_animal || '').toLowerCase() === 'adoptado');
    return adoptados(this.animales).concat(adoptados(this.candidatos));
  },

  _pickerCargando() {
    return `<div class="web-picker-cargando" role="status" aria-label="Cargando animales">
      ${Array.from({ length: 4 }, () => '<div class="skeleton-line" style="margin:10px 0"></div>').join('')}
    </div>`;
  },

  cerrarPicker() {
    const host = document.getElementById('web-picker');
    if (host) { host.hidden = true; host.innerHTML = ''; }
    document.body.classList.remove('web-picker-abierto');
    if (this._pickerEsc) {
      document.removeEventListener('keydown', this._pickerEsc);
      this._pickerEsc = null;
    }
  },

  filtrarPicker(q) {
    this._pickerQ = String(q || '');
    const lista = document.getElementById('web-picker-lista');
    if (lista) lista.innerHTML = this._pickerLista();
  },

  _pickerHtml(opciones) {
    const cargando = !!(opciones && opciones.cargando);
    const total = this.animalesSinPublicacion(this._fuenteCandidatos()).length;
    const cerrar = (typeof Icons !== 'undefined' && Icons.x) ? Icons.x : '✕';
    return `<div class="web-picker-overlay" data-action="cerrarPickerWeb" aria-hidden="true"></div>
      <div class="web-picker-dialog" role="dialog" aria-modal="true" aria-labelledby="web-picker-titulo">
        <div class="web-picker-head">
          <div>
            <h2 id="web-picker-titulo">Nueva publicación</h2>
            <p class="web-sub">${cargando ? 'Cargando los animales sin publicación web…' : (this._candidatosServidor ? `Solo animales sin publicación web (${total}). La ficha interna del animal no se expone.` : 'Animales sin publicación web. La ficha interna del animal no se expone.')}</p>
          </div>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="cerrarPickerWeb" aria-label="Cerrar">${cerrar}</button>
        </div>
        ${cargando ? '' : this._pickerAvisoGrupo()}
        <div class="search-box"><span class="search-icon" aria-hidden="true"></span><input type="search" aria-label="Buscar animal sin publicación" placeholder="Buscar por nombre o especie..." data-input="onPickerWebBuscar"></div>
        <div id="web-picker-lista" class="web-picker-lista" aria-busy="${cargando}">${cargando ? this._pickerCargando() : this._pickerLista()}</div>
      </div>`;
  },

  /** Aviso del selector: miembros de grupos ya publicados (exclusividad 1:1). */
  _pickerAvisoGrupo() {
    const bloqueados = this.animalesEnGrupoVigente(this._fuenteCandidatos());
    if (!bloqueados.length) return '';
    const grupos = [...new Set(bloqueados.map(a => a.grupo_publicado).filter(Boolean))];
    const nombres = grupos.slice(0, 3).map(g => `«${this._esc(g)}»`).join(', ');
    const resto = grupos.length > 3 ? ` y ${grupos.length - 3} más` : '';
    const n = bloqueados.length;
    const sujeto = n === 1 ? '1 animal no aparece' : `${n} animales no aparecen`;
    const poseedor = grupos.length === 1 ? 'su grupo' : 'sus grupos';
    const verbo = grupos.length === 1 ? 'ya tiene' : 'ya tienen';
    const pronombre = n === 1 ? 'publicarlo' : 'publicarlos';
    return `<p class="web-picker-aviso" role="status">${sujeto} aquí porque ${poseedor} ${nombres}${resto} ${verbo} publicación publicada. Oculta o retira la del grupo para ${pronombre} por separado.</p>`;
  },

  /** Lista de candidatos del selector (solo animales sin publicación). */
  _pickerLista() {
    const q = this._normalizarTexto(this._pickerQ || '');
    const libres = this.animalesSinPublicacion(this._fuenteCandidatos()).filter(a => {
      if (!q) return true;
      return this._normalizarTexto((a.nombre || '') + ' ' + (a.especie || '') + ' ' + (a.raza || '')).includes(q);
    });
    if (!libres.length) {
      if (q) return `<p class="web-picker-vacio">Ningún animal sin publicar coincide con la búsqueda.</p>`;
      const enGrupo = this.animalesEnGrupoVigente(this._fuenteCandidatos()).length;
      return `<p class="web-picker-vacio">${enGrupo ? 'No quedan animales sueltos: los que faltan pertenecen a grupos que ya tienen publicación.' : 'No quedan animales sin publicación web.'}</p>`;
    }
    return libres.map(a => `<div class="web-picker-item">
        <div class="web-picker-datos">
          <b>${this._esc(a.nombre || '—')}</b>
          <span class="web-sub">${this._esc([a.especie, a.estado].filter(Boolean).join(' · '))}</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="crearPublicacionWeb" data-arg0="${this._esc(a.animal_id)}" aria-label="Crear publicación de ${this._esc(a.nombre || 'este animal')}">${(typeof Icons !== 'undefined' && Icons.plus) ? Icons.plus : ''} Crear</button>
      </div>`).join('');
  },

  async crearPublicacion(animalId) {
    this.cerrarPicker();
    return this.abrirAnimal(animalId);
  },

  _conIndicadorRecarga(fn) {
    if (typeof IndicadorRecarga !== 'undefined' && IndicadorRecarga && typeof IndicadorRecarga.rastrear === 'function') {
      return IndicadorRecarga.rastrear(fn);
    }
    return fn();
  },

  /** Recarga los datos conservando scroll, filtros y foco (sin esqueleto). */
  async recargar() {
    return this._conIndicadorRecarga(() => this._recargarListas(null));
  },

  /**
   * Refresco tras guardar: pide el resumen y las listas de la pestaña afectada
   * (`animal`, `grupo` o `editorial`), no las cuatro fuentes del gestor.
   */
  async recargarTrasGuardado(tipos) {
    return this._conIndicadorRecarga(() => this._recargarListas(this._partesRecarga(tipos)));
  },

  /** Traduce lo guardado a las listas que hay que volver a pedir. */
  _partesRecarga(tipos) {
    const lista = (Array.isArray(tipos) ? tipos : [tipos])
      .map(t => String(t || '').toLowerCase()).filter(Boolean);
    if (!lista.length || lista.indexOf('todo') !== -1) return null;
    const partes = { resumen: true, animales: false, eventos: false, grupos: false };
    lista.forEach(t => {
      if (t === 'animal') partes.animales = true;
      else if (t === 'grupo') { partes.grupos = true; partes.animales = true; }
      else partes.eventos = true; // evento, recuerdo, prensa, final_feliz
    });
    return partes;
  },

  async _recargarListas(partes) {
    const el = document.getElementById('page-web-publicaciones');
    if (!el) return;
    const lista = el.querySelector('#web-lista');
    if (lista) lista.setAttribute('aria-busy', 'true');
    try {
      await this.cargar(partes);
      this._renderPantalla();
      this._cacheGuardar();
    } finally {
      if (lista) lista.removeAttribute('aria-busy');
    }
  },

  /**
   * Refresco automático entre usuarios. Devuelve `false` sin tocar la pantalla
   * si hay una edición, el selector de candidatos o una acción en curso: el
   * poll deja la versión sin confirmar y lo reintenta. Si pinta, conserva la
   * pestaña, los filtros y la selección múltiple.
   */
  async refrescarDesdeSync() {
    if (this._refrescoSyncBloqueado()) return false;
    return this._conIndicadorRecarga(async () => {
      const seleccion = (this._seleccion || []).slice();
      const tab = this.tab;
      const ok = await this.cargar();
      this.tab = tab;
      this._seleccion = this._seleccionViva(seleccion);
      if (!ok) return false;
      return this._renderPantalla();
    });
  },

  /** Un editor abierto, el selector o una escritura en curso mandan sobre el poll. */
  _refrescoSyncBloqueado() {
    if (this._aplicandoLote || Object.keys(this._guardando || {}).length) return true;
    if (typeof document === 'undefined') return false;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._modalVisible === 'function' && Dashboard._modalVisible()) return true;
    if (typeof document.querySelector === 'function' && (document.querySelector('.form-card') || document.querySelector('[data-guardando="1"]'))) return true;
    const picker = typeof document.getElementById === 'function' ? document.getElementById('web-picker') : null;
    return !!(picker && picker.hidden === false);
  },

  /** Deja en la selección solo las claves que siguen existiendo tras recargar. */
  _seleccionViva(claves) {
    const out = [];
    (claves || []).forEach(clave => {
      const s = String(clave);
      const i = s.indexOf(':');
      if (i === -1) return;
      const tipo = s.slice(0, i);
      const id = s.slice(i + 1);
      let existe = false;
      if (tipo === 'animal') existe = (this.animales || []).some(a => String(a.animal_id) === id);
      else if (tipo === 'grupo') existe = this._pendienteSecundario || (this.grupos || []).some(g => String(g.grupo_id) === id);
      else if (tipo === 'evento') existe = this._pendienteSecundario || (this.eventos || []).some(e => String(e.id) === id);
      if (existe) out.push(s);
    });
    return out;
  },

  // ==================== FORMULARIO: ANIMAL ====================

  /** Slugs ya conocidos en la pantalla, para no proponer uno repetido. */
  _slugsWebExistentes() {
    const out = [];
    const add = (lista) => (lista || []).forEach(x => {
      if (x && x.slug) out.push(x.slug);
      else if (typeof x === 'string') out.push(x);
    });
    add(this.animales);
    add(this.grupos);
    add(this.eventos);
    return out;
  },

  async _slugsWebExistentesAsync() {
    const conocidos = this._slugsWebExistentes();
    if (conocidos.length) return conocidos;
    // Sin listado en pantalla, se reutiliza la última consulta de slugs.
    if (Array.isArray(this._slugsFallback)) return this._slugsFallback.slice();
    try {
      const res = await API.getWebAnimales({ pageSize: 500, page: 1, con_publicacion: 1 });
      this._slugsFallback = ((res && res.data) || []).map(x => x && x.slug).filter(Boolean);
      return this._slugsFallback.slice();
    } catch (e) {
      return [];
    }
  },

  _modalCargando(titulo, texto) {
    if (typeof Dashboard !== 'undefined' && Dashboard.showFormModal) {
      Dashboard.showFormModal(titulo, `<div class="modal-loading" role="status" aria-label="Cargando"><div class="page-skeleton"></div><p class="web-sub" style="text-align:center;margin-top:12px">${this._esc(texto)}</p></div>`);
    }
  },

  async abrirAnimal(animalId) {
    this._modalCargando('Publicación web', 'Cargando la publicación…');
    try {
      const [res, existentes] = await Promise.all([
        API.getWebAnimal(animalId),
        this._slugsWebExistentesAsync()
      ]);
      const d = res.data || {};
      const base = res.origen || {};
      // La respuesta pública no trae referencia ni el check de Ayuntamiento:
      // se completan desde la ficha interna para el slug y la plantilla.
      const local = (typeof Dashboard !== 'undefined' && Dashboard._byId)
        ? Dashboard._byId(Dashboard.animales, animalId) : null;
      const origen = Object.assign({}, base);
      if (local) {
        ['raza', 'referencia', 'microchip', 'pasaporte', 'contrato_ayuntamiento', 'descripcion'].forEach(k => {
          if (local[k] !== undefined && local[k] !== null && local[k] !== '') origen[k] = local[k];
        });
        if (!origen.actualizado_en) origen.actualizado_en = String(local.actualizado_en || local.updated_at || local.fecha_modificacion || '');
      }
      if (origen.ficha_actualizado_en && !origen.actualizado_en) origen.actualizado_en = origen.ficha_actualizado_en;
      const faltan = (res.completitud && res.completitud.faltan) ? res.completitud.faltan.map(f => f.campo) : [];
      this._mostrarFormAnimal(d, origen, faltan, existentes);
    } catch (err) {
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._snackErr(err, 'No se pudo abrir la publicación web');
    }
  },

  /**
   * Valida el CSS de una publicación y devuelve una copia sin lo que el backend
   * elimina. No bloquea el guardado: solo genera avisos para el editor.
   */
  _validarCssPublicacion(css) {
    const original = String(css === undefined || css === null ? '' : css);
    const avisos = [];
    const avisar = texto => { if (avisos.indexOf(texto) === -1) avisos.push(texto); };
    if (!original.trim()) return { valido: true, vacio: true, avisos: [], css: '' };
    let s = original.replace(/\/\*[\s\S]*?\*\//g, '');
    if (s.length > 100000) { avisar('El CSS supera 100.000 caracteres; se recortará al guardar.'); s = s.slice(0, 100000); }
    if (/@import\b/i.test(s)) { avisar('Se quitará @import al guardar.'); s = s.replace(/@import[^;]*(?:;|$)/gi, ''); }
    if (/@font-face\s*\{/i.test(s)) { avisar('Se quitará @font-face al guardar.'); s = s.replace(/@font-face\s*\{[\s\S]*?\}/gi, ''); }
    if (/@keyframes\s+[\w-]+\s*\{/i.test(s)) { avisar('Se quitarán @keyframes al guardar.'); s = s.replace(/@keyframes\s+[\w-]+\s*\{[\s\S]*?\}\s*\}/gi, ''); }
    if (/expression\s*\(/i.test(s)) { avisar('Se quitará expression() al guardar.'); s = s.replace(/expression\s*\(/gi, ''); }
    if (/javascript\s*:/i.test(s)) { avisar('Se quitará javascript: al guardar.'); s = s.replace(/javascript\s*:/gi, ''); }
    if (/(?:behavior|-moz-binding)\s*:/i.test(s)) { avisar('Se quitará behavior/-moz-binding al guardar.'); s = s.replace(/(?:behavior|-moz-binding)\s*:[^;}]+/gi, ''); }
    if (/position\s*:\s*fixed/i.test(s)) { avisar('position: fixed se convertirá en static.'); s = s.replace(/position\s*:\s*fixed/gi, 'position: static'); }
    if (/url\s*\(\s*['"]?(?!https?:\/\/)[^)]*\)/i.test(s)) { avisar('Se quitarán las URL que no usen https.'); s = s.replace(/url\s*\(\s*['"]?(?!https?:\/\/)[^)]*\)/gi, 'none'); }
    if (/<\/style/i.test(s)) { avisar('Se quitará el cierre </style> del CSS.'); s = s.replace(/<\/style/gi, ''); }
    const abre = (s.match(/\{/g) || []).length;
    const cierra = (s.match(/\}/g) || []).length;
    const equilibrado = abre === cierra;
    if (!equilibrado) avisar('Hay llaves sin cerrar; revisa el CSS.');
    if (/@(?!media\b)[\w-]+/i.test(s)) avisar('Solo se aplican reglas y @media; otras @reglas se quitarán al guardar.');
    return { valido: equilibrado, vacio: !s.trim(), avisos, css: s.trim() };
  },

  /** Prefija los selectores del CSS con el ámbito de la publicación. */
  _cssConAmbito(css, ambito) {
    const scope = '.' + String(ambito || 'pub-preview')
      .replace(/^\./, '').replace(/[^a-z0-9_-]+/gi, '-');
    const texto = String(css || '').replace(/\/\*[\s\S]*?\*\//g, '').trim();
    if (!texto) return '';
    const prefijar = selector => String(selector || '').split(',').map(sel => {
      sel = String(sel || '').trim();
      if (!sel) return '';
      if (/^(html|body|:root)$/i.test(sel)) return scope;
      if (/^(html|body)\b/i.test(sel)) return scope + sel.replace(/^(html|body)/i, '');
      if (sel.indexOf(scope) === 0) return sel;
      return scope + ' ' + sel;
    }).filter(Boolean).join(',');
    const limpiar = bloque => {
      let salida = '';
      let i = 0;
      while (i < bloque.length) {
        const abre = bloque.indexOf('{', i);
        if (abre === -1) break;
        const selector = bloque.slice(i, abre).trim();
        let nivel = 1;
        let j = abre + 1;
        while (j < bloque.length && nivel > 0) {
          if (bloque.charAt(j) === '{') nivel += 1;
          else if (bloque.charAt(j) === '}') nivel -= 1;
          j += 1;
        }
        const cuerpo = bloque.slice(abre + 1, j - 1);
        if (/^@media\b/i.test(selector)) {
          const dentro = limpiar(cuerpo);
          if (dentro) salida += selector + '{' + dentro + '}';
        } else if (!/^@/.test(selector)) {
          const sellos = prefijar(selector);
          if (sellos) salida += sellos + '{' + cuerpo + '}';
        }
        i = j;
      }
      return salida;
    };
    return limpiar(texto);
  },

  /** Editor visual reutilizable para las descripciones HTML de Publicaciones. */
  _editorHtml(id, label, value, placeholder, css) {
    const contenido = String(value || '');
    const cssContenido = String(css || '');
    const visualId = id + '-visual';
    const labelId = id + '-label';
    return `<div class="form-group html-editor-field">
      <div class="html-editor-head">
        <label class="form-label" id="${labelId}" for="${visualId}">${label}</label>
      </div>
      <div class="html-editor" data-html-editor data-editor-id="${id}">
        <div class="html-editor-toolbar" role="toolbar" aria-label="Formato de la descripción">
          <button type="button" class="html-editor-btn" data-pass="el" data-action="htmlEditorCmd" data-arg0="bold" data-arg1="${id}" title="Negrita (Ctrl+B)" aria-label="Negrita"><strong>B</strong></button>
          <button type="button" class="html-editor-btn" data-pass="el" data-action="htmlEditorCmd" data-arg0="italic" data-arg1="${id}" title="Cursiva (Ctrl+I)" aria-label="Cursiva"><em>I</em></button>
          <span class="html-editor-sep" aria-hidden="true"></span>
          <button type="button" class="html-editor-btn" data-pass="el" data-action="htmlEditorCmd" data-arg0="insertUnorderedList" data-arg1="${id}" title="Lista con viñetas" aria-label="Lista con viñetas">• Lista</button>
          <button type="button" class="html-editor-btn" data-pass="el" data-action="htmlEditorCmd" data-arg0="createLink" data-arg1="${id}" title="Insertar enlace" aria-label="Insertar enlace">Enlace</button>
          <button type="button" class="html-editor-btn" data-pass="el" data-action="htmlEditorCmd" data-arg0="removeFormat" data-arg1="${id}" title="Quitar formato" aria-label="Quitar formato">Limpiar</button>
        </div>
        <div id="${visualId}" class="html-editor-surface" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="${labelId}" data-placeholder="${this._esc(placeholder || '')}" data-input="htmlEditorInput" data-arg0="${id}" spellcheck="true"></div>
        <textarea id="${id}" class="form-input html-editor-source" rows="8" hidden aria-label="${label} en HTML">${this._esc(contenido)}</textarea>
      </div>
      <p class="html-editor-help" data-html-editor-help>Escribe como en un documento. Selecciona texto para poner negrita o un enlace.</p>
              <details class="html-editor-avanzado">
        <summary>Opciones avanzadas de formato (HTML y CSS)</summary>
        <div class="html-editor-css">
          <select class="html-editor-select" data-change="htmlEditorBlock" data-cpass="value" data-carg0="${id}" aria-label="Formato del párrafo" title="Formato del párrafo"><option value="">Formato</option><option value="p">Texto normal</option><option value="h2">Título</option><option value="h3">Subtítulo</option></select>
          <button type="button" class="html-editor-btn html-editor-mode" data-pass="el" data-action="htmlEditorToggle" data-arg0="${id}" aria-pressed="false" aria-controls="${visualId}" title="Ver el código HTML">Ver HTML</button>
          <div class="form-group"><label for="${id}-css">CSS de la publicación</label><textarea id="${id}-css" class="form-input html-editor-css-input" rows="5" data-css-editor="1" data-input="validarCssPublicacion" aria-describedby="${id}-css-estado" placeholder="/* Opcional: estilos solo para esta publicación */">${this._esc(cssContenido)}</textarea></div>
          <p class="html-editor-help">Solo se aplica a esta publicación. La vista previa es aislada y no ejecuta scripts.</p>
          <div class="html-editor-css-acciones">
            <button type="button" class="btn btn-outline-green btn-sm" data-action="validarCssPublicacion" data-pass="el" data-arg0="${id}">Validar CSS</button>
            <button type="button" class="btn btn-primary btn-sm" data-action="previewHtmlPublicacion" data-pass="el" data-arg0="${id}" aria-controls="${id}-preview">Ver como en la web</button>
          </div>
          <p id="${id}-css-estado" class="html-editor-estado" data-css-estado aria-live="polite"></p>
          <div id="${id}-preview" class="html-editor-preview" data-html-preview hidden>
            <div class="html-editor-preview-head">
              <span><strong>Vista previa aislada</strong> · sin scripts</span>
              <button type="button" class="btn btn-outline-green btn-sm" data-action="cerrarPreviewHtmlPublicacion" data-pass="el">Cerrar</button>
            </div>
            <p class="html-editor-preview-nota" data-preview-nota hidden></p>
            <iframe class="html-editor-preview-frame" title="Vista previa aislada de la publicación" sandbox="" referrerpolicy="no-referrer"></iframe>
          </div>
        </div>
      </details>
    </div>`;
  },

  /** Sección de fotos: portada y galería con orden, alt automático y recorte. */
  _galeriaSeccionHtml(prefijo, galeria, id, fotosFicha, altBase, soloAnimal, etiqueta, videos) {
    const p = String(prefijo || 'web');
    const fotos = Array.isArray(fotosFicha) ? fotosFicha : [];
    const unificado = Array.isArray(videos);
    const importar = (soloAnimal && fotos.length && !this._fotosImportadasOcultas)
      ? `<div class="web-import-fotos" id="${p}-importar-fotos">
          <div><b>¿Quieres usar las fotos de la ficha?</b><p>Hay ${fotos.length} foto${fotos.length === 1 ? '' : 's'} del animal. Se añaden a esta galería y puedes ordenarlas y recortarlas.</p></div>
          <div class="web-import-fotos-acciones">
            <button type="button" class="btn btn-primary btn-sm" data-action="usarFotosAnimalWeb">Sí, usar estas fotos</button>
            <button type="button" class="btn btn-outline-green btn-sm" data-action="ocultarImportarFotosWeb">Ahora no</button>
          </div>
        </div>`
      : '';
    const icono = (typeof Icons !== 'undefined' && Icons.eye) || '';
    const texto = this._esc(this.mediaTextoGaleria(Array.isArray(galeria) ? galeria : []));
    const textoVideos = unificado ? this._esc(this._serializarVideos(videos)) : '';
    return `<details class="detail-collapse" id="${p}-galeria-seccion" data-pub-rol="galeria"${unificado ? ' data-media-unificado="1"' : ''}>
      <summary>${icono} ${this._esc(etiqueta || 'Imágenes')}</summary>
      <div class="detail-collapse-body">
        <p class="web-nota">La portada se cambia arriba. Arrastra las tarjetas o usa las flechas para cambiar el orden de fotos y vídeos, que comparten una sola lista. «Recortar» abre el encuadre y el zoom. Las fotos de la ficha se copian a la publicación: recortarlas no cambia la ficha del animal.</p>
        ${importar}
        <div id="${p}-galeria-cards" class="web-media-cards web-galeria-grid" aria-live="polite"></div>
        <textarea id="${p}-galeria" hidden>${texto}</textarea>
        ${unificado ? `<textarea id="${p}-videos" hidden>${textoVideos}</textarea>
        <input type="file" id="${p}-file-video" accept="video/mp4,video/webm,video/quicktime" hidden data-change="subirMediaWeb" data-cpass="el" data-carg0="video" data-carg1="${p}" data-carg2="${this._esc(id || '')}">` : ''}
        <input type="hidden" id="${p}-galeria-crop-src">
        <input type="hidden" id="${p}-galeria-crop-alt">
        <input type="file" id="${p}-file-galeria" accept="image/*" multiple hidden data-change="subirMediaWeb" data-cpass="el" data-carg0="galeria" data-carg1="${p}" data-carg2="${this._esc(id || '')}">
        ${this._portadaEditorHtml('webg', id || '', '', 'Aplicar recorte', { ratio: true })}
      </div>
    </details>`;
  },

  /** Contenido del bloque de vídeo, sin desplegable (se reutiliza). */
  _videosContenidoHtml(prefijo, videos, id) {
    const p = String(prefijo || 'web');
    const texto = this._serializarVideos(Array.isArray(videos) ? videos : []);
    return `<p class="web-nota">Pega un enlace de YouTube, TikTok o Instagram. Se incrusta solo y no hace falta subir el archivo. Para un vídeo propio, usa un archivo MP4 o WebM de 15 MB como máximo.</p>
        <div id="${p}-videos-cards" class="web-media-cards" aria-live="polite"></div>
        <textarea id="${p}-videos" hidden>${this._esc(texto)}</textarea>
        <input type="file" id="${p}-file-video" accept="video/mp4,video/webm,video/quicktime" hidden data-change="subirMediaWeb" data-cpass="el" data-carg0="video" data-carg1="${p}" data-carg2="${this._esc(id || '')}">`;
  },

  /** Sección de vídeo: enlaces de plataformas o un archivo propio. */
  _videosSeccionHtml(prefijo, videos, id) {
    const p = String(prefijo || 'web');
    const icono = (typeof Icons !== 'undefined' && Icons.activity) || '';
    return `<details class="detail-collapse" id="${p}-videos-seccion">
      <summary>${icono} Vídeo</summary>
      <div class="detail-collapse-body">
        ${this._videosContenidoHtml(p, videos, id)}
      </div>
    </details>`;
  },

  /** Contenido de documentos e iconos, sin desplegable (se reutiliza). */
  _extraMediaContenidoHtml(prefijo, documents, icons, carpeta, id) {
    const p = String(prefijo || 'web');
    const docsTexto = (Array.isArray(documents) ? documents : []).map(x => (x.name || '') + '|' + (x.url || '')).join('\n');
    const iconosTexto = (Array.isArray(icons) ? icons : []).map(i => (i.icon || '') + '|' + (i.label || '') + '|' + (i.value || '')).join('\n');
    return `<p class="web-nota">Documentos privados o iconos de la ficha. No son necesarios para publicar.</p>
        <div id="${p}-docs-cards" class="web-media-cards" aria-live="polite"></div>
        <textarea id="${p}-docs" hidden>${this._esc(docsTexto)}</textarea>
        <input type="file" id="${p}-file-doc" accept="application/pdf,image/*,video/*" hidden data-change="subirMediaWeb" data-cpass="el" data-carg0="documento" data-carg1="${p}" data-carg2="${this._esc(id || '')}">
        <div class="web-media-lista" id="${p}-media-lista" aria-live="polite"></div>
        <details class="web-media-tecnico">
          <summary>Iconos de la ficha</summary>
          <div class="form-group"><label for="${p}-iconos">Iconos (icono|etiqueta|valor por línea)</label><textarea id="${p}-iconos" class="form-input" rows="2" placeholder="vacuna|Vacunado|Sí">${this._esc(iconosTexto)}</textarea><p class="web-slug-hint">Claves: edad, ubicacion, caracter, salud, adopcion, acogida, contacto, urgente, hogar.</p></div>
        </details>
        <p class="web-slug-hint">Archivos en Drive · carpeta «${this._esc(carpeta || 'publicaciones')}».</p>`;
  },

  /** Sección plegable para documentos, iconos y enlaces de Drive. */
  _extraMediaSeccionHtml(prefijo, documents, icons, carpeta, id) {
    const p = String(prefijo || 'web');
    const icono = (typeof Icons !== 'undefined' && Icons.fileText) || '';
    return `<details class="detail-collapse" id="${p}-extra-seccion">
      <summary>${icono} Archivos y datos extra</summary>
      <div class="detail-collapse-body">
        ${this._extraMediaContenidoHtml(p, documents, icons, carpeta, id)}
      </div>
    </details>`;
  },

  /** Guarda una copia de la publicación abierta para comparar antes de publicar. */
  _guardarSnapshotPublicacionWeb(accion, id, d) {
    let copia = {};
    try { copia = JSON.parse(JSON.stringify(d || {})); } catch (e) { copia = {}; }
    this._webSnapshot = { accion: String(accion || ''), id: String(id || ''), datos: copia };
  },

  /** Descriptores de campos comparables entre dos versiones de una publicación. */
  _camposDiffPublicacionWeb() {
    const t = v => String(v == null ? '' : v).trim();
    const siNo = v => {
      if (v === true || v === 'true' || v === 'si' || v === 'Sí') return 'Sí';
      if (v === false || v === 'false' || v === 'no' || v === 'No') return 'No';
      return '';
    };
    const lista = v => (Array.isArray(v) ? v.map(t).filter(Boolean).join(', ') : t(v));
    const ruta = (obj, r) => String(r).split('.').reduce((o, k) => (o && typeof o === 'object') ? o[k] : undefined, obj);
    const txt = r => p => t(ruta(p || {}, r));
    const arr = r => p => {
      const v = ruta(p || {}, r);
      return (Array.isArray(v) ? v : []).map(x => (typeof x === 'string') ? t(x) : t(x && (x.src || x.url))).filter(Boolean);
    };
    const bool = r => p => siNo(ruta(p || {}, r));
    const num = r => p => {
      const v = ruta(p || {}, r);
      return (v === undefined || v === null || v === '') ? '' : String(v);
    };
    return [
      { grupo: 'Estado', clave: 'estado_publicacion', etiqueta: 'Visibilidad', tipo: 'estado', get: txt('estado_publicacion') },
      { grupo: 'Texto', clave: 'titulo', etiqueta: 'Título', get: txt('titulo') },
      { grupo: 'Texto', clave: 'slug', etiqueta: 'URL', get: txt('slug') },
      { grupo: 'Texto', clave: 'extracto', etiqueta: 'Descripción corta', get: txt('extracto') },
      { grupo: 'Texto', clave: 'contenido_html', etiqueta: 'Descripción larga', get: txt('contenido_html') },
      { grupo: 'Texto', clave: 'categoria', etiqueta: 'Categoría', get: txt('categoria') },
      { grupo: 'Texto', clave: 'tags', etiqueta: 'Etiquetas', get: p => lista((p || {}).tags) },
      { grupo: 'Visibilidad', clave: 'indexable', etiqueta: 'Indexable en Google', get: bool('indexable') },
      { grupo: 'Visibilidad', clave: 'listed', etiqueta: 'Visible en el listado', get: bool('listed') },
      { grupo: 'Visibilidad', clave: 'featured', etiqueta: 'Destacada', get: bool('featured') },
      { grupo: 'Visibilidad', clave: 'orden', etiqueta: 'Orden', get: num('orden') },
      { grupo: 'SEO', clave: 'seo_title', etiqueta: 'Título SEO', get: p => t(ruta(p || {}, 'seo.metaTitle') || ruta(p || {}, 'seo.meta_title')) },
      { grupo: 'SEO', clave: 'seo_desc', etiqueta: 'Descripción SEO', get: p => t(ruta(p || {}, 'seo.metaDescription') || ruta(p || {}, 'seo.meta_description')) },
      { grupo: 'Media', clave: 'portada', etiqueta: 'Portada', tipo: 'imagen', get: p => t(ruta(p || {}, 'media.coverImage.src') || ruta(p || {}, 'media.portada')) },
      { grupo: 'Media', clave: 'galeria', etiqueta: 'Galería', tipo: 'galeria', get: arr('media.gallery') },
      { grupo: 'Media', clave: 'videos', etiqueta: 'Vídeos', tipo: 'galeria', get: arr('media.videos') },
      { grupo: 'Botón', clave: 'cta_label', etiqueta: 'Texto del botón', get: txt('cta.label') },
      { grupo: 'Botón', clave: 'cta_url', etiqueta: 'URL del botón', get: txt('cta.url') },
      { grupo: 'Ficha del animal', clave: 'size', etiqueta: 'Tamaño', get: txt('animal.size') },
      { grupo: 'Ficha del animal', clave: 'color', etiqueta: 'Color', get: txt('animal.color') },
      { grupo: 'Ficha del animal', clave: 'temperament', etiqueta: 'Temperamento', get: p => lista(ruta(p || {}, 'animal.temperament')) },
      { grupo: 'Ficha del animal', clave: 'compat_dogs', etiqueta: 'Compatibilidad con perros', get: txt('animal.compatibility.dogs') },
      { grupo: 'Ficha del animal', clave: 'compat_cats', etiqueta: 'Compatibilidad con gatos', get: txt('animal.compatibility.cats') },
      { grupo: 'Ficha del animal', clave: 'compat_kids', etiqueta: 'Compatibilidad con niños', get: txt('animal.compatibility.kids') },
      { grupo: 'Ficha del animal', clave: 'adop_mode', etiqueta: 'Modalidad de adopción', get: txt('animal.adoption.mode') },
      { grupo: 'Ficha del animal', clave: 'adop_fee', etiqueta: 'Tasa de adopción', get: num('animal.adoption.feeEur') },
      { grupo: 'Ficha del animal', clave: 'adop_req', etiqueta: 'Requisitos de adopción', get: txt('animal.adoption.requirements') },
      { grupo: 'Ficha del animal', clave: 'sponsor_eur', etiqueta: 'Cuota de apadrinamiento', get: num('animal.sponsor.monthlyEur') },
      { grupo: 'Ficha del animal', clave: 'sponsor_notas', etiqueta: 'Notas de apadrinamiento', get: txt('animal.sponsor.notes') },
      { grupo: 'Ficha del animal', clave: 'foster_temp', etiqueta: 'Acogida temporal', get: bool('animal.foster.temporary') },
      { grupo: 'Ficha del animal', clave: 'foster_dur', etiqueta: 'Duración de la acogida', get: txt('animal.foster.durationLabel') },
      { grupo: 'Ficha del animal', clave: 'loc_city', etiqueta: 'Ciudad', get: txt('animal.location.city') },
      { grupo: 'Ficha del animal', clave: 'loc_prov', etiqueta: 'Provincia', get: txt('animal.location.province') },
      { grupo: 'Ficha del animal', clave: 'contact_email', etiqueta: 'Email de contacto', get: txt('animal.contact.email') },
      { grupo: 'Ficha del animal', clave: 'contact_phone', etiqueta: 'Teléfono de contacto', get: txt('animal.contact.phone') },
      { grupo: 'Ficha del animal', clave: 'health_vaccinated', etiqueta: 'Vacunado', get: bool('animal.health.vaccinated') },
      { grupo: 'Ficha del animal', clave: 'health_dewormed', etiqueta: 'Desparasitado', get: bool('animal.health.dewormed') },
      { grupo: 'Ficha del animal', clave: 'health_neutered', etiqueta: 'Esterilizado', get: bool('animal.health.neutered') },
      { grupo: 'Ficha del animal', clave: 'health_microchipped', etiqueta: 'Microchip', get: bool('animal.health.microchipped') },
      { grupo: 'Ficha del animal', clave: 'health_special', etiqueta: 'Necesidades especiales', get: bool('animal.health.specialNeeds') },
      { grupo: 'Evento', clave: 'ev_start', etiqueta: 'Fecha de inicio', get: txt('evento.startDate') },
      { grupo: 'Evento', clave: 'ev_end', etiqueta: 'Fecha de fin', get: txt('evento.endDate') },
      { grupo: 'Evento', clave: 'ev_start_time', etiqueta: 'Hora de inicio', get: txt('evento.startTime') },
      { grupo: 'Evento', clave: 'ev_end_time', etiqueta: 'Hora de fin', get: txt('evento.endTime') },
      { grupo: 'Evento', clave: 'ev_loc_name', etiqueta: 'Lugar', get: txt('evento.location.name') },
      { grupo: 'Evento', clave: 'ev_loc_addr', etiqueta: 'Dirección', get: txt('evento.location.address') },
      { grupo: 'Evento', clave: 'ev_loc_city', etiqueta: 'Ciudad del evento', get: txt('evento.location.city') },
      { grupo: 'Evento', clave: 'ev_loc_online', etiqueta: 'Enlace online', get: txt('evento.location.onlineUrl') },
      { grupo: 'Evento', clave: 'ev_org_name', etiqueta: 'Organiza', get: txt('evento.organizer.name') },
      { grupo: 'Evento', clave: 'ev_org_email', etiqueta: 'Email del organizador', get: txt('evento.organizer.contactEmail') },
      { grupo: 'Evento', clave: 'ev_org_phone', etiqueta: 'Teléfono del organizador', get: txt('evento.organizer.phone') },
      { grupo: 'Evento', clave: 'ev_audience', etiqueta: 'Público', get: p => lista(ruta(p || {}, 'evento.audience')) },
      { grupo: 'Evento', clave: 'ev_reg_req', etiqueta: 'Requiere inscripción', get: bool('evento.registration.required') },
      { grupo: 'Evento', clave: 'ev_reg_url', etiqueta: 'URL de inscripción', get: txt('evento.registration.url') },
      { grupo: 'Evento', clave: 'ev_reg_label', etiqueta: 'Texto del botón de inscripción', get: txt('evento.registration.label') }
    ];
  },

  /** Cambios entre la versión guardada y la que se va a publicar. */
  diffPublicacionWeb(antes, despues) {
    const a = antes || {};
    const b = despues || {};
    const salida = [];
    for (const c of this._camposDiffPublicacionWeb()) {
      const va = c.get(a);
      const vb = c.get(b);
      if (JSON.stringify(va) === JSON.stringify(vb)) continue;
      salida.push({ grupo: c.grupo, campo: c.clave, etiqueta: c.etiqueta, tipo: c.tipo || 'texto', antes: va, despues: vb });
    }
    return salida;
  },

  /** HTML de la vista previa de cambios (o resumen si la publicación es nueva). */
  _htmlPrevisualizacionWeb(cambios, datos, nueva) {
    const esc = v => this._esc(String(v == null ? '' : v));
    const recorta = (s, n) => {
      const x = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
      return x.length > n ? x.slice(0, n - 1) + '…' : x;
    };
    const vacio = '(vacío)';
    const fila = (etiqueta, antes, despues) => '<div class="web-diff-fila"><span class="web-diff-campo">' + esc(etiqueta)
      + '</span><span class="web-diff-valor"><span class="web-diff-antes">' + esc(antes)
      + '</span> → <span class="web-diff-despues">' + esc(despues) + '</span></span></div>';
    const partes = [];
    if (nueva) {
      const d = datos || {};
      const media = d.media || {};
      const seo = d.seo || {};
      const galeria = Array.isArray(media.gallery) ? media.gallery : [];
      const videos = Array.isArray(media.videos) ? media.videos : [];
      partes.push('<p class="web-nota">Vas a publicar una publicación nueva. Revisa estos datos antes de confirmar.</p>');
      partes.push('<div class="web-diff">');
      partes.push('<div class="web-diff-grupo">');
      partes.push(fila('Visibilidad', '', this.estadoLabel(d.estado_publicacion || 'borrador')));
      partes.push(fila('Título', '', recorta(d.titulo, 120) || vacio));
      partes.push(fila('URL', '', recorta(d.slug, 120) || vacio));
      partes.push(fila('Descripción corta', '', recorta(d.extracto, 160) || vacio));
      partes.push(fila('Descripción larga', '', String(d.contenido_html || '').replace(/<[^>]*>/g, '').trim() ? 'Sí' : vacio));
      partes.push(fila('Portada', '', (media.coverImage && media.coverImage.src) ? recorta(media.coverImage.src, 60) : vacio));
      partes.push(fila('Galería', '', galeria.length + (galeria.length === 1 ? ' foto' : ' fotos')));
      partes.push(fila('Vídeos', '', String(videos.length)));
      partes.push(fila('Título SEO', '', recorta(seo.metaTitle, 120) || vacio));
      partes.push(fila('Descripción SEO', '', recorta(seo.metaDescription, 160) || vacio));
      partes.push(fila('Etiquetas', '', recorta(Array.isArray(d.tags) ? d.tags.join(', ') : d.tags, 120) || vacio));
      partes.push('</div></div>');
      return partes.join('');
    }
    partes.push('<p class="web-nota">Estos son los cambios que se van a publicar. Si algo no es correcto, pulsa Cancelar y corrígelo.</p>');
    partes.push('<div class="web-diff">');
    const grupos = [];
    for (const c of (Array.isArray(cambios) ? cambios : [])) {
      let g = grupos.find(x => x.nombre === c.grupo);
      if (!g) { g = { nombre: c.grupo, filas: [] }; grupos.push(g); }
      let antes;
      let despues;
      if (c.tipo === 'galeria') {
        const a = Array.isArray(c.antes) ? c.antes : [];
        const b = Array.isArray(c.despues) ? c.despues : [];
        const puestas = b.filter(x => !a.includes(x)).length;
        const quitadas = a.filter(x => !b.includes(x)).length;
        antes = String(a.length);
        despues = String(b.length) + (puestas ? ' (+' + puestas + ')' : '') + (quitadas ? ' (−' + quitadas + ')' : '');
      } else if (c.tipo === 'estado') {
        antes = this.estadoLabel(c.antes);
        despues = this.estadoLabel(c.despues);
      } else {
        antes = recorta(c.antes, 120) || vacio;
        despues = recorta(c.despues, 120) || vacio;
      }
      g.filas.push(fila(c.etiqueta, antes, despues));
    }
    grupos.forEach(g => {
      partes.push('<div class="web-diff-grupo"><p class="web-diff-grupo-titulo">' + esc(g.nombre) + '</p>');
      partes.push(g.filas.join(''));
      partes.push('</div>');
    });
    partes.push('</div>');
    return partes.join('');
  },

  /** Antes de publicar, muestra los cambios pendientes y pide confirmación. */
  async _confirmarPrevisualizacionWeb(datos, accion) {
    const snap = this._webSnapshot;
    if (!snap || !snap.datos || (accion && snap.accion !== accion)) return true;
    const nueva = !snap.id;
    const cambios = nueva ? [] : this.diffPublicacionWeb(snap.datos, datos);
    if (!nueva && !cambios.length) return true;
    if (typeof Dashboard === 'undefined' || typeof Dashboard._confirmHtml !== 'function') return true;
    const html = this._htmlPrevisualizacionWeb(cambios, datos, nueva);
    const ok = await Dashboard._confirmHtml(
      html,
      nueva ? 'Vas a publicar una publicación nueva' : 'Cambios pendientes antes de publicar',
      'Publicar ahora'
    );
    return ok === true;
  },

  _mostrarFormAnimal(d, origen, faltan, slugsExistentes) {
    this._guardarSnapshotPublicacionWeb('saveWebAnimal', d && d.id, d);
    const media = d.media || {};
    const seo = d.seo || {};
    const animal = d.animal || {};
    const cover = media.coverImage || {};
    const gallery = Array.isArray(media.gallery) ? media.gallery : [];
    const videos = Array.isArray(media.videos) ? media.videos : [];
    const compat = animal.compatibility || {};
    const adop = animal.adoption || {};
    const sponsor = animal.sponsor || {};
    const foster = animal.foster || {};
    const loc = animal.location || {};
    const contacto = animal.contact || {};
    const health = animal.health || {};
    const fotosFicha = this._fotosFichaAnimal(origen);
    const altAuto = String(origen.nombre || d.titulo || '').trim();
    const fotoFicha = String(origen.portada_url || origen.foto || '').trim();
    const esAyto = this.esAyuntamientoAnimal(origen);
    const perfilDatos = [
      ['Especie', origen.especie],
      ['Edad', origen.edad],
      ['Sexo', origen.sexo],
      ['Raza', origen.raza],
      ['Origen', esAyto ? 'Ayuntamiento de Irun' : 'Propio de la asociación'],
      ['Estado web', this._estadoPublicoLabel(origen.estado_publico_derivado)]
    ];
    const perfilFaltan = perfilDatos.slice(0, 3).filter(([, v]) => !String(v || '').trim()).map(([k]) => k);
    const alertaPerfil = perfilFaltan.length
      ? `<div class="web-perfil-alerta"><p>Falta ${this._esc(perfilFaltan.join(' y ').toLowerCase())} en la ficha interna. La web usa estos datos en el perfil y en el filtro, así que el animal puede no aparecer donde toca.</p><button type="button" class="btn btn-outline-green btn-sm" data-action="irFichaAnimalDesdeWeb" data-arg0="${this._esc(d.origen_id || origen.id || '')}">Completar la ficha interna</button></div>`
      : '';
    const avisoAyto = esAyto
      ? `<p class="web-nota">Animal del Ayuntamiento de Irun${origen.referencia ? ' · referencia <b>' + this._esc(origen.referencia) + '</b>' : ''}. La dirección web, el cartel y el perfil usan su referencia.</p>`
      : '';
    const tamWeb = String(animal.size || origen.tamano || '').trim();
    const tamBase = ['Pequeño', 'Mediano', 'Grande'];
    const tamElegido = tamBase.filter(v => tamWeb.toLowerCase().indexOf(v.toLowerCase()) === 0)[0] || '';
    const opcionesTamano = (tamWeb ? '' : '<option value="">Sin dato</option>')
      + tamBase.map(v => `<option value="${v}" ${tamElegido === v ? 'selected' : ''}>${v}</option>`).join('')
      + ((tamWeb && !tamElegido) ? `<option value="${this._esc(tamWeb)}" selected>${this._esc(tamWeb)}</option>` : '');
    const categoriaAuto = this.categoriaSugerida(origen, 'animal');
    const categoriaActual = String(d.categoria || '').trim();
    const categoriaOpciones = this.categoriasPorTipo('animal', categoriaActual);
    const categoriaManual = (categoriaActual && categoriaActual !== categoriaAuto) ? categoriaActual : '';
    this._webFichaForm = d.ficha || d.ficha_json || null;
    this._webAnimalBase = d;
    this._webOrigen = origen || {};
    this._fotosImportadasOcultas = false;
    // Una publicación ya guardada conserva su slug. Una nueva usa la regla de
    // la ficha: nombre + referencia (Ayuntamiento) o nombre + raza (propio).
    const slugInicial = (d.id && d.slug) ? d.slug : this.slugAnimalSugerido(origen, slugsExistentes || []);
    const contenidoGuardado = String(d.contenido_html || '').trim();
    const contenidoInicial = contenidoGuardado || this._textoAHtmlParrafos(origen.descripcion || this.descripcionSugeridaAnimal(origen));
    const extractoInicial = String(d.extracto || '').trim() || this.descripcionSugeridaAnimal(origen).slice(0, 160);
    this._slugsExistentes = Array.isArray(slugsExistentes) ? slugsExistentes : [];
    const faltanForm = this._faltantesFormulario(faltan, d, { titulo: origen.nombre, contenido: contenidoInicial });
    const metaInicial = (String(seo.metaDescription || '').trim() || extractoInicial).slice(0, 160);
    const carpetaPublica = { animal: 'animales', evento: 'eventos', historia: 'historias' }[d.tipo || 'animal'] || 'animales';
    const fechaFichaAnimal = String(origen.actualizado_en || origen.ficha_actualizado_en || '').trim();
    const avisoFichaCambiada = (d.id && d.estado_publicacion === 'publicado')
      ? this._avisoFichaCambiadaHtml(fechaFichaAnimal, d.actualizado_en, d.origen_id || origen.id || '')
      : '';

    const html = `<form data-submit="saveWebAnimal" data-borrador="0" data-sarg0="${this._esc(d.origen_id || origen.id || '')}">
      <input type="hidden" id="web-version" value="${this._esc(d.version == null ? '' : d.version)}">
      ${this._webFormNavHtml([['pub-seccion-publicacion', 'Básico'], ['web-galeria-seccion', 'Galería'], ['web-seo-seccion', 'SEO'], ['web-mas-seccion', 'Avanzado']])}
      ${avisoFichaCambiada}
      ${this._pendientesHtml(faltanForm, 'web')}
      <div class="pub-visibilidad" data-pub-fuera="1">
        <div class="form-group"><label for="web-estado-publicacion">Visibilidad *</label>
          <select id="web-estado-publicacion" class="form-input">
            ${['borrador', 'privado', 'publicado', 'oculto'].map(e => `<option value="${e}" ${(d.estado_publicacion || 'borrador') === e ? 'selected' : ''}>${this.estadoLabel(e)}</option>`).join('')}
          </select>
          <p class="web-slug-hint">Elige si se publica antes de rellenar el resto. Borrador: solo lo ves tú. Publicado: aparece en la web.</p>
        </div>
      </div>
      <p class="web-form-nivel"><span>Básico</span> Lo esencial</p>
      <p class="web-intro">Nombre, título, descripciones, portada y etiquetas. Si vienes de la ficha del animal, se rellena solo desde ella.</p>
      <div class="form-group"><label for="web-nombre">Nombre del animal</label><input type="text" id="web-nombre" class="form-input" value="${this._esc(origen.nombre || '')}" readonly><p class="web-slug-hint">Sale de la ficha interna. Si empiezas una publicación nueva, escribe el nombre en el título.</p></div>
      <div class="form-group"><label for="web-titulo">Título público *</label><input type="text" id="web-titulo" class="form-input" value="${this._esc(d.titulo || origen.nombre || '')}" data-input="sincronizarTituloSeo" required><p class="web-slug-hint">El nombre que verá la gente. Por defecto, el del animal; el SEO se actualiza solo.</p></div>
      <div class="web-gen-datos">
        <div class="web-gen-datos-copy">
          <p class="web-gen-datos-titulo">Generar con IA</p>
          <p class="web-gen-datos-ayuda">Rellena las descripciones con los datos de la ficha del animal o añadiendo una descripción extra.</p>
        </div>
        <button type="button" class="btn btn-outline-green btn-sm" id="web-generar-datos-btn" data-action="generarDatosWebAnimal" data-arg0="${this._esc(d.origen_id || origen.id || '')}">Generar datos</button>
      </div>
      <p id="web-generar-datos-estado" class="web-gen-datos-estado" role="status" aria-live="polite"></p>
      <div class="form-group"><label for="web-extracto">Descripción corta *</label><textarea id="web-extracto" class="form-input" rows="2" data-max="160" data-input="sincronizarDescripcionSeo" placeholder="Una o dos frases: cómo es y qué familia busca.">${this._esc(extractoInicial)}</textarea><p class="web-slug-hint">Sale en las tarjetas de la web y en Google. Ideal: hasta 160 caracteres; si se pasa, Google lo corta.</p></div>
      ${this._editorHtml('web-contenido', 'Descripción larga', contenidoInicial, '<p>Cuenta cómo es el animal, su carácter y qué familia busca...</p>', d.css_publicacion)}
      ${this._portadaBasicaHtml('web', cover, d.id, 'si no subes otra, se usa la foto de la ficha del animal.', fotoFicha, 'la foto de la ficha del animal', { altAuto, rectangular: true, ratio: true })}
      <div class="form-group"><label for="web-tags">Etiquetas (separadas por comas)</label>
        <input type="text" id="web-tags" class="form-input" list="web-tags-sug-datalist" value="${this._esc((d.tags || []).join(', '))}" placeholder="casos externos, urgente">
        <datalist id="web-tags-sug-datalist">${['casos externos', 'necesidades especiales', 'urgente', 'acogida', 'cachorro', 'senior', 'joven', 'sociable', 'tímido', 'adoptado'].map(t => `<option value="${t}"></option>`).join('')}</datalist>
        ${this._tagsSugeridasHtml(origen, d.tags || [])}
        <p class="web-slug-hint">Sirven para filtrar y destacar casos. Pulsa una sugerencia para añadirla o escribe las tuyas.</p>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="web-categoria">Categoría pública</label>
          <select id="web-categoria" class="form-input">
            <option value="" ${categoriaManual ? '' : 'selected'}>Automática · ${this._esc(categoriaAuto)}</option>
            ${categoriaOpciones.map(c => `<option value="${this._esc(c)}" ${categoriaManual === c ? 'selected' : ''}>${this._esc(c)}</option>`).join('')}
          </select>
          <p class="web-slug-hint">Se elige sola según especie y estado. Cámbiala solo si quieres fijar otra.</p>
        </div>
        <div class="form-group"><label for="web-estado-publico">Estado público</label>
          <select id="web-estado-publico" class="form-input">
            <option value="auto" ${d.estado_publico_modo === 'manual' ? '' : 'selected'}>Automático · ${this._esc(this._estadoPublicoLabel((d.estado_publico_efectivo || d.estado_publico_derivado || origen.estado_publico_derivado || 'en_adopcion')))}</option>
            ${['en_adopcion', 'en_acogida', 'reservado', 'adoptado', 'cerrado'].map(e => `<option value="${e}" ${d.estado_publico_modo === 'manual' && (d.estado_publico_efectivo || d.estado_publico) === e ? 'selected' : ''}>${this._esc(this._estadoPublicoLabel(e))}</option>`).join('')}
          </select>
          <p class="web-slug-hint">Automático: cambia con la ficha. Manual: lo fijas tú.</p>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="web-listed"><input type="checkbox" id="web-listed" ${d.listed !== false ? 'checked' : ''}> Visible en listados</label><p class="web-slug-hint">Si se desmarca, no aparece en Animales ni en búsquedas.</p></div>
        <div class="form-group"><label for="web-featured"><input type="checkbox" id="web-featured" ${d.featured ? 'checked' : ''}> Destacado</label><p class="web-slug-hint">Sale primero o resaltado en la web.</p></div>
      </div>

      <div class="web-auto-datos">
        <p class="web-auto-titulo">Se rellena solo</p>
        <ul>
          <li><span>Dirección web</span><b>/${this._esc(carpetaPublica)}/${this._esc(slugInicial)}</b></li>
          <li><span>Origen</span><b>${esAyto ? 'Ayuntamiento de Irun' : 'Propio de la asociación'}</b></li>
          <li><span>Descripción para Google</span><b>la descripción corta</b></li>
          <li><span>Imagen al compartir</span><b>la portada</b></li>
        </ul>
      </div>
      ${this._avanzadoIntroHtml()}
      ${this._galeriaSeccionHtml('web', gallery, d.id, fotosFicha, altAuto, true, 'Fotos y vídeos', videos)}

      <details class="detail-collapse" id="web-seo-seccion">
        <summary>${Icons.search} SEO</summary>
        <div class="detail-collapse-body">
          <p class="web-nota">SEO básico: se rellena solo con el título, la descripción y la ficha. Puedes revisarlo y cambiarlo: si escribes a mano, se respeta.</p>
          <div class="form-group"><label for="web-seo-title">Título SEO (meta title)</label><input type="text" id="web-seo-title" class="form-input" value="${this._esc(this.seoTitle(d))}" maxlength="70" placeholder="${this._esc(d.titulo || 'Título público')}"><p class="web-slug-hint">Es el texto azul que sale en Google. Se copia del título público; ideal 50–60 caracteres.</p></div>
          <div class="form-group"><label for="web-slug">Dirección web (slug)</label>
            <input type="text" id="web-slug" class="form-input" value="${this._esc(slugInicial)}" placeholder="luna-en-adopcion" data-auto-texto="${this._esc(slugInicial)}" data-change="onWebSlugChange" data-cpass="el" data-carg0="${this._esc(d.id || '')}" data-carg1="animal">
            <p id="web-slug-hint" class="web-slug-hint" role="status" aria-live="polite" aria-atomic="true">Se genera sola a partir del título y la ficha. Si la cambias a mano, se respeta.</p>${this.historialSlugHtml(d.slug_historial)}</div>
          <div class="form-group"><label for="web-seo-desc">Descripción SEO (meta description)</label><textarea id="web-seo-desc" class="form-input" rows="2" maxlength="160" placeholder="Vacío = descripción corta." data-auto-texto="${this._esc(extractoInicial)}">${this._esc(metaInicial)}</textarea><p class="web-slug-hint">Es el texto que acompaña al enlace en Google. Se copia de la descripción corta; ideal 140–160 caracteres.</p></div>
          <div class="form-group"><label for="web-indexable"><input type="checkbox" id="web-indexable" ${d.indexable !== false ? 'checked' : ''}> Indexable</label><p class="web-slug-hint">Permite que Google muestre la ficha (sitemap).</p></div>
        </div>
      </details>

      <details class="detail-collapse" id="web-mas-seccion">
        <summary>Avanzado</summary>
        <div class="detail-collapse-body">
          <p class="web-nota">Opcional. La ficha interna ya rellena el perfil, la salud y el estado; aquí solo cambias lo que quieras mostrar distinto.</p>

          <div class="pub-extra-bloque">
            <h3 class="pub-extra-titulo">Perfil en la web</h3>
            <p class="web-nota">Esto es lo que usa la web para el perfil y los filtros. Se rellena desde la ficha interna del animal; aquí solo cambias el tamaño y la ciudad si hace falta.</p>
            <div class="web-perfil-web">
              <p class="web-perfil-titulo">Perfil público${esAyto ? ' · Ayuntamiento de Irun' : ''}</p>
              <ul class="web-perfil-lista">
                ${perfilDatos.map(([etic, valor]) => `<li class="${String(valor || '').trim() ? '' : 'sin-dato'}"><span>${this._esc(etic)}</span><b>${this._esc(String(valor || '').trim() || 'Sin dato')}</b></li>`).join('')}
              </ul>
            </div>
            ${alertaPerfil}
            ${avisoAyto}
            <div class="form-row web-perfil-campos">
              <div class="form-group"><label for="web-size">Tamaño</label>
                <select id="web-size" class="form-input">${opcionesTamano}</select>
                <p class="web-slug-hint">Salen en la ficha: pequeño, mediano o grande.</p></div>
              <div class="form-group"><label for="web-loc-city">Ciudad</label><input type="text" id="web-loc-city" class="form-input" value="${this._esc(loc.city || '')}" placeholder="Irun"></div>
            </div>
            <div class="form-group"><label for="web-orden">Orden editorial</label><input type="number" id="web-orden" class="form-input" value="${Number(d.orden) || 0}"><p class="web-slug-hint">Solo se usa si la web ordena por «Orden del panel». Número menor = sale antes.</p></div>
            <details class="detail-collapse detail-collapse-inner">
              <summary>Datos públicos opcionales (carácter, adopción, contacto y salud)</summary>
              <div class="detail-collapse-body">
                <p class="web-nota">Opcional. Si lo dejas vacío, la web usa lo de la ficha interna o no lo muestra. La salud se hereda de la ficha; cámbiala solo si hace falta.</p>
                <div class="form-row">
                  <div class="form-group"><label for="web-color">Color</label><input type="text" id="web-color" class="form-input" value="${this._esc(animal.color || origen.color || '')}"></div>
                  <div class="form-group"><label for="web-loc-prov">Provincia</label><input type="text" id="web-loc-prov" class="form-input" value="${this._esc(loc.province || '')}" placeholder="Gipuzkoa"></div>
                </div>
                <div class="form-group"><label for="web-temperamento">Temperamento (separado por comas)</label><input type="text" id="web-temperamento" class="form-input" value="${this._esc((animal.temperament || []).join(', '))}" placeholder="tranquilo, sociable"></div>
                <div class="form-row">
                  <div class="form-group"><label for="web-compat-perros">Compatibilidad con perros</label><input type="text" id="web-compat-perros" class="form-input" value="${this._esc(compat.dogs || '')}"></div>
                  <div class="form-group"><label for="web-compat-gatos">Compatibilidad con gatos</label><input type="text" id="web-compat-gatos" class="form-input" value="${this._esc(compat.cats || '')}"></div>
                  <div class="form-group"><label for="web-compat-ninos">Compatibilidad con niños</label><input type="text" id="web-compat-ninos" class="form-input" value="${this._esc(compat.kids || '')}"></div>
                </div>
                <div class="form-row">
                  <div class="form-group"><label for="web-adop-mode">Modalidad de adopción</label><input type="text" id="web-adop-mode" class="form-input" value="${this._esc(adop.mode || '')}" placeholder="presencial / a distancia"></div>
                  <div class="form-group"><label for="web-adop-fee">Tasa (€)</label><input type="number" id="web-adop-fee" class="form-input" value="${this._esc(adop.feeEur == null ? '' : adop.feeEur)}" step="0.01" min="0" inputmode="decimal"></div>
                </div>
                <div class="form-group"><label for="web-adop-req">Requisitos de adopción</label><textarea id="web-adop-req" class="form-input" rows="2">${this._esc(adop.requirements || '')}</textarea></div>
                <div class="form-row">
                  <div class="form-group"><label for="web-sponsor-eur">Apadrinamiento · cuota mensual (€)</label><input type="number" id="web-sponsor-eur" class="form-input" value="${this._esc(sponsor.monthlyEur == null ? '' : sponsor.monthlyEur)}" step="0.01" min="0" inputmode="decimal" placeholder="Ej: 15"></div>
                  <div class="form-group"><label for="web-sponsor-notas">Apadrinamiento · notas públicas</label><input type="text" id="web-sponsor-notas" class="form-input" value="${this._esc(sponsor.notes || '')}" placeholder="Apadrinas su alimentación y cuidados"></div>
                </div>
                <p class="web-nota">El apadrinamiento solo se publica si el animal tiene marcado «apadrinable» y está disponible o en acogida.</p>
                <div class="form-row">
                  <div class="form-group"><label for="web-foster-temp">Acogida temporal</label>
                    <input type="checkbox" id="web-foster-temp" ${foster.temporary ? 'checked' : ''}></div>
                  <div class="form-group"><label for="web-foster-dur">Duración de la acogida</label><input type="text" id="web-foster-dur" class="form-input" value="${this._esc(foster.durationLabel || '')}" placeholder="Ej: 3 meses"></div>
                </div>
                <div class="form-row">
                  <div class="form-group"><label for="web-contact-email">Email de contacto</label><input type="email" id="web-contact-email" class="form-input" value="${this._esc(contacto.email || '')}"></div>
                  <div class="form-group"><label for="web-contact-tel">Teléfono de contacto</label><input type="text" id="web-contact-tel" class="form-input" value="${this._esc(contacto.phone || '')}"></div>
                </div>
                <div class="form-row">
                  ${[['vaccinated', 'Vacunado', this._heredadoBool(origen.vacunas, 'Sí', 'No')], ['dewormed', 'Desparasitado', this._heredadoBool(origen.desparasitado, 'Sí', 'No')], ['neutered', 'Esterilizado', this._heredadoBool(origen.esterilizada, 'Sí', 'No')], ['microchipped', 'Microchip', this._heredadoBool(origen.microchip, 'Sí', 'No')], ['specialNeeds', 'Necesidades especiales', this._heredadoBool(origen.necesidades_especiales, 'Sí', 'No')]].map(([k, label, heredado]) => `<div class="form-group"><label for="web-health-${k}">${label}</label>
                    <select id="web-health-${k}" class="form-input">
                      <option value="" ${health[k] === undefined ? 'selected' : ''}>Heredar</option>
                      <option value="si" ${health[k] === true ? 'selected' : ''}>Sí</option>
                      <option value="no" ${health[k] === false ? 'selected' : ''}>No</option>
                    </select><p class="web-slug-hint">Heredado: ${this._esc(heredado)}</p></div>`).join('')}
                </div>
              </div>
            </details>
          </div>

        </div>
      </details>

      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="solicitarCerrarFormModal">Cancelar</button><button type="submit" class="btn btn-primary" title="Guardar (Ctrl+S)" aria-keyshortcuts="Control+S Meta+S">Guardar publicación</button></div>
    </form>`;
    if (typeof Dashboard !== 'undefined' && Dashboard.showFormModal) Dashboard.showFormModal('Publicación web · ' + (origen.nombre || 'Animal'), html);
    this._pintarMediaFormulario('web');
    this._initBorradorFormulario();
  },

  _leerFormAnimal() {
    const v = id => document.getElementById(id);
    const txt = id => (v(id) ? String(v(id).value || '').trim() : '');
    const checked = id => !!(v(id) && v(id).checked);
    const base = this._webAnimalBase || {};
    const baseMedia = base.media || {};
    const baseAnimal = base.animal || {};
    const alt = txt('web-cover-alt') || String((this._webOrigen && this._webOrigen.nombre) || '').trim() || txt('web-titulo');
    this._mediaIgnorados = 0;
    const norm = (valor, tipo) => {
      const url = this.normalizarMediaUrl(valor, tipo);
      if (!url && String(valor || '').trim()) this._mediaIgnorados += 1;
      return url;
    };
    const galeria = this.parseGaleria(v('web-galeria') ? v('web-galeria').value : '', alt)
      .map(g => Object.assign({}, g, { src: norm(g.src, 'galeria') })).filter(g => g.src);
    const videos = this.parseVideos(v('web-videos') ? v('web-videos').value : '')
      .map(vid => Object.assign({}, vid, { url: norm(vid.url, 'video') })).filter(vid => vid.url);
    const documentos = v('web-docs')
      ? this.parseDocumentos(v('web-docs').value).map(doc => Object.assign({}, doc, { url: norm(doc.url, 'documento') })).filter(doc => doc.url)
      : (Array.isArray(base.documents) ? base.documents : (Array.isArray(baseMedia.documents) ? baseMedia.documents : []));
    // Documentos privados (D8): van en `documents_json`, no dentro de `media_json`.
    const focoBase = (baseMedia.coverImage && baseMedia.coverImage.focus && typeof baseMedia.coverImage.focus === 'object') ? baseMedia.coverImage.focus : null;
    const focoX = v('web-cover-focus-x');
    const focoY = v('web-cover-focus-y');
    let foco = null;
    if (focoX && focoY) {
      const fx = Number(focoX.value); const fy = Number(focoY.value);
      if (isFinite(fx) && isFinite(fy)) foco = { x: Math.max(0, Math.min(100, Math.round(fx))), y: Math.max(0, Math.min(100, Math.round(fy))) };
    } else if (focoBase) {
      const fx = Number(focoBase.x); const fy = Number(focoBase.y);
      if (isFinite(fx) && isFinite(fy)) foco = { x: Math.max(0, Math.min(100, Math.round(fx))), y: Math.max(0, Math.min(100, Math.round(fy))) };
    }
    const coverOut = { src: norm(txt('web-cover'), 'portada'), alt };
    if (foco) coverOut.focus = foco;
    const mediaOut = {
      coverImage: coverOut,
      gallery: galeria,
      videos: videos,
      icons: v('web-iconos') ? this.parseIconos(v('web-iconos').value) : (Array.isArray(baseMedia.icons) ? baseMedia.icons : [])
    };
    const data = {
      version: txt('web-version'),
      estado_publicacion: txt('web-estado-publicacion') || txt('web-estado') || 'borrador',
      slug: this.normalizarSlug(txt('web-slug') || txt('web-titulo')),
      titulo: txt('web-titulo'),
      categoria: txt('web-categoria'),
      // `auto` = derivar de la ficha; el resto es override manual.
      estado_publico: txt('web-estado-publico') === 'auto' ? '' : txt('web-estado-publico'),
      estado_publico_modo: txt('web-estado-publico') === 'auto' ? 'auto' : 'manual',
      extracto: txt('web-extracto'),
      contenido_html: v('web-contenido') ? v('web-contenido').value : '',
      css_publicacion: v('web-contenido-css') ? String(v('web-contenido-css').value || '') : '',
      indexable: checked('web-indexable'),
      listed: checked('web-listed'),
      featured: checked('web-featured'),
      orden: v('web-orden') ? (Number(txt('web-orden')) || 0) : (Number(base.orden) || 0),
      media: mediaOut,
      documents: documentos,
      tags: this.parseLista(txt('web-tags')),
      cta: v('web-cta-label')
        ? (txt('web-cta-label') && txt('web-cta-url')
          ? Object.assign({ label: txt('web-cta-label'), url: txt('web-cta-url') }, txt('web-cta-kind') ? { kind: txt('web-cta-kind') } : {})
          : null)
        : (base.cta || null),
      // Solo lo editable: canonical, OG y robots los deriva el backend.
      seo: {
        metaTitle: txt('web-seo-title'),
        metaDescription: (txt('web-seo-desc') || txt('web-extracto')).slice(0, 160)
      },
      animal: {
        size: txt('web-size'),
        color: txt('web-color'),
        temperament: this.parseLista(txt('web-temperamento')),
        compatibility: { dogs: txt('web-compat-perros'), cats: txt('web-compat-gatos'), kids: txt('web-compat-ninos') },
        adoption: { mode: txt('web-adop-mode'), feeEur: txt('web-adop-fee'), requirements: txt('web-adop-req') },
        sponsor: this.sponsorDeFormulario(txt('web-sponsor-eur'), txt('web-sponsor-notas')),
        foster: { temporary: checked('web-foster-temp'), durationLabel: txt('web-foster-dur') },
        location: { city: txt('web-loc-city'), province: txt('web-loc-prov') },
        contact: { email: txt('web-contact-email'), phone: txt('web-contact-tel') },
        health: (() => {
          if (!v('web-health-vaccinated')) return baseAnimal.health || {};
          const salud = {};
          [['vaccinated', 'web-health-vaccinated'], ['dewormed', 'web-health-dewormed'],
            ['neutered', 'web-health-neutered'], ['microchipped', 'web-health-microchipped'],
            ['specialNeeds', 'web-health-specialNeeds']].forEach(([k, id]) => {
            const val = txt(id);
            if (val === 'si') salud[k] = true;
            else if (val === 'no') salud[k] = false;
          });
          return salud;
        })()
      }
    };
    if (v('web-ficha-plantilla')) {
      const ficha = this._leerFichaPresentacion('web-');
      if (ficha) data.ficha = ficha;
    }
    return data;
  },

  /**
   * Ficha configurable (C3) desde los controles: conserva los extras del JSON
   * avanzado y no envía nada si no había ficha y todo sigue por defecto.
   */
  _fichaPresentacion(previa, cfg) {
    const FC = typeof FichaConfig !== 'undefined' ? FichaConfig : null;
    const norm = FC && typeof FC.normalizarFicha === 'function' ? FC.normalizarFicha(cfg) : cfg;
    if (!norm) return undefined;
    const base = FC && typeof FC.normalizarFicha === 'function' ? FC.normalizarFicha(previa) : previa;
    const out = {
      plantilla: norm.plantilla,
      bloques: norm.bloques,
      orden: norm.orden,
      videoModo: norm.videoModo === 'enlace' ? 'enlace' : 'embed',
      mostrarLectura: norm.mostrarLectura
    };
    ['icons', 'gallery', 'videos', 'cta'].forEach(k => { if (base && base[k]) out[k] = base[k]; });
    // Etiquetas propias: vacío = heredar las de la publicación (no se envía).
    if (Array.isArray(norm.tags) && norm.tags.length) out.tags = norm.tags;
    const ordenDef = (FC && FC.ORDEN_DEF ? FC.ORDEN_DEF : ['datos', 'etiquetas', 'contenido', 'galeria', 'videos', 'fichaAnimal', 'cta']).join(',');
    const porDefecto = out.plantilla === 'ficha' && out.mostrarLectura && out.videoModo === 'embed' &&
      Object.keys(out.bloques || {}).every(k => out.bloques[k] === true) &&
      out.orden.join(',') === ordenDef && !out.tags;
    if (!base && porDefecto) return undefined;
    return out;
  },

  _leerFichaPresentacion(prefijo) {
    const el = id => document.getElementById(prefijo + id);
    const bloques = {};
    [['datos', 'bloque-datos'], ['etiquetas', 'bloque-etiquetas'], ['contenido', 'bloque-contenido'],
      ['galeria', 'bloque-galeria'], ['videos', 'bloque-videos'], ['fichaAnimal', 'bloque-animal'],
      ['cta', 'bloque-cta']]
      .forEach(([clave, id]) => { const c = el(id); bloques[clave] = c ? !!c.checked : true; });
    const sel = el('ficha-plantilla');
    const lectura = el('ficha-lectura');
    const modo = el('ficha-video-modo');
    const tagsInput = el('ficha-tags');
    const ordenInput = el('ficha-orden');
    let orden;
    if (ordenInput && ordenInput.value) {
      try { orden = JSON.parse(ordenInput.value); } catch (e) { orden = undefined; }
    }
    return this._fichaPresentacion(this._webFichaForm, {
      plantilla: sel && sel.value === 'historia' ? 'historia' : 'ficha',
      bloques: bloques,
      orden: orden,
      videoModo: modo && modo.value === 'enlace' ? 'enlace' : 'embed',
      mostrarLectura: lectura ? !!lectura.checked : true,
      tags: tagsInput ? this.parseLista(tagsInput.value) : []
    });
  },

  /** Sube/baja un bloque en el orden de la ficha (botones ↑/↓ del gestor). */
  moverFichaBloque(el, dir) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web-';
    const lista = document.getElementById(prefijo + 'ficha-orden-lista');
    const input = document.getElementById(prefijo + 'ficha-orden');
    if (!lista || !input) return;
    const filas = Array.from(lista.querySelectorAll('[data-bloque]'));
    const fila = el && el.closest ? el.closest('[data-bloque]') : null;
    const idx = filas.indexOf(fila);
    const nuevo = idx + Number(dir || 0);
    if (idx < 0 || nuevo < 0 || nuevo >= filas.length) return;
    if (nuevo > idx) filas[nuevo].after(fila); else filas[nuevo].before(fila);
    const orden = Array.from(lista.querySelectorAll('[data-bloque]')).map(f => f.getAttribute('data-bloque'));
    input.value = JSON.stringify(orden);
    Array.from(lista.querySelectorAll('[data-bloque]')).forEach((f, i) => {
      const arriba = f.querySelector('[data-mover="-1"]');
      const abajo = f.querySelector('[data-mover="1"]');
      if (arriba) arriba.disabled = i === 0;
      if (abajo) abajo.disabled = i === lista.querySelectorAll('[data-bloque]').length - 1;
    });
  },

  /** Controles de presentación de la ficha (plantilla, bloques, orden, vídeo y lectura). */
  _fichaPresentacionHtml(prefijo, ficha, incluirAnimal) {
    const FC = typeof FichaConfig !== 'undefined' ? FichaConfig : null;
    const cfg = (FC && typeof FC.normalizarFicha === 'function' ? FC.normalizarFicha(ficha) : ficha) || {};
    const def = (FC && FC.BLOQUES_DEF) || { datos: true, etiquetas: true, contenido: true, galeria: true, videos: true, fichaAnimal: true, cta: true };
    const b = Object.assign({}, def, cfg.bloques || {});
    const orden = (FC && typeof FC.normalizarOrden === 'function' ? FC.normalizarOrden(cfg.orden) : (FC && FC.ORDEN_DEF) || Object.keys(def));
    const labels = {
      datos: 'Datos destacados',
      etiquetas: 'Etiquetas',
      contenido: 'Sobre este caso',
      galeria: 'Galería',
      videos: 'Vídeos',
      fichaAnimal: 'Ficha del animal',
      cta: 'Botones CTA'
    };
    const ids = { datos: 'datos', etiquetas: 'etiquetas', contenido: 'contenido', galeria: 'galeria', videos: 'videos', fichaAnimal: 'animal', cta: 'cta' };
    const bloques = orden.filter(k => incluirAnimal !== false || k !== 'fichaAnimal');
    const videoModo = cfg.videoModo === 'enlace' ? 'enlace' : 'embed';
    const tags = Array.isArray(cfg.tags) ? cfg.tags.join(', ') : '';
    return `<div class="form-group"><label for="${prefijo}ficha-plantilla">Plantilla de la ficha</label>
        <select id="${prefijo}ficha-plantilla" class="form-input">
          <option value="ficha" ${cfg.plantilla !== 'historia' ? 'selected' : ''}>Ficha (datos y animal)</option>
          <option value="historia" ${cfg.plantilla === 'historia' ? 'selected' : ''}>Historia (sin ficha de animal)</option>
        </select></div>
      <div class="form-group"><label>Bloques y orden</label>
        <div class="web-bloques-orden" id="${prefijo}ficha-orden-lista">
          ${bloques.map((k, i) => `<div class="web-bloque-fila" data-bloque="${this._esc(k)}">
            <label class="web-bloque-check"><input type="checkbox" id="${prefijo}bloque-${ids[k] || k}" ${b[k] !== false ? 'checked' : ''}> ${labels[k] || k}</label>
            <span class="web-bloque-controles">
              <button type="button" class="btn btn-outline-green btn-sm" data-action="moverFichaBloque" data-pass="el" data-arg0="-1" data-prefijo="${this._esc(prefijo)}" data-mover="-1" aria-label="Subir ${labels[k] || k}" ${i === 0 ? 'disabled' : ''}>↑</button>
              <button type="button" class="btn btn-outline-green btn-sm" data-action="moverFichaBloque" data-pass="el" data-arg0="1" data-prefijo="${this._esc(prefijo)}" data-mover="1" aria-label="Bajar ${labels[k] || k}" ${i === bloques.length - 1 ? 'disabled' : ''}>↓</button>
            </span>
          </div>`).join('')}
        </div>
        <input type="hidden" id="${prefijo}ficha-orden" value="${this._esc(JSON.stringify(orden))}">
      </div>
      <div class="form-row">
        <div class="form-group"><label for="${prefijo}ficha-video-modo">Vídeos</label>
          <select id="${prefijo}ficha-video-modo" class="form-input">
            <option value="enlace" ${videoModo !== 'embed' ? 'selected' : ''}>Enlace externo (sin cookies)</option>
            <option value="embed" ${videoModo === 'embed' ? 'selected' : ''}>Reproductor integrado (click-to-load)</option>
          </select></div>
        <div class="form-group"><label for="${prefijo}ficha-tags">Etiquetas de la ficha (vacío = heredar)</label>
          <input type="text" id="${prefijo}ficha-tags" class="form-input" value="${this._esc(tags)}" placeholder="adopción, urgente"></div>
      </div>
      <div class="form-group"><label><input type="checkbox" id="${prefijo}ficha-lectura" ${cfg.mostrarLectura !== false ? 'checked' : ''}> Mostrar tiempo de lectura</label></div>
      <p class="web-slug-hint">El orden manda en la ficha y en el prerender; los listados no cargan la ficha. Si no tocas nada se mantiene el comportamiento actual.</p>`;
  },

  _leerArchivoBase64(file) {
    return new Promise((resolve, reject) => {
      const lector = new FileReader();
      lector.onload = () => resolve(String(lector.result || ''));
      lector.onerror = () => reject(new Error('No se pudo leer el archivo'));
      lector.readAsDataURL(file);
    });
  },

  /** Identificador de un archivo de Drive a partir de su enlace. */
  driveFileId(url) {
    const s = String(url || '');
    let m = s.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
    if (m) return m[1];
    m = s.match(/\/d\/([A-Za-z0-9_-]{10,})/);
    return m ? m[1] : '';
  },

  /**
   * Archivos de Drive enlazados en el formulario, para poder borrarlos.
   * `campos`: {cover, galeria, videos, docs} con el texto tal cual está.
   */
  extraerMediaFormulario(campos) {
    const c = campos || {};
    const salida = [];
    const vistos = {};
    const push = (url, tipo, etiqueta) => {
      const fileId = this.driveFileId(url);
      if (!fileId || vistos[fileId]) return;
      vistos[fileId] = true;
      salida.push({ fileId, url: String(url || ''), tipo, etiqueta: etiqueta || tipo });
    };
    push(c.cover, 'portada', 'Portada');
    String(c.galeria || '').split('\n').forEach(l => push(String(l).split('|')[0], 'galeria', 'Galería'));
    String(c.videos || '').split('\n').forEach(l => push(String(l).split('|')[1], 'video', 'Vídeo'));
    String(c.docs || '').split('\n').forEach(l => {
      const p = String(l).split('|');
      push(p[1] || p[0], 'documento', (p[0] || 'Documento').trim());
    });
    return salida;
  },

  /** Quita de un texto multilínea las líneas que apuntan a un archivo. */
  quitarMediaDeTexto(texto, fileId) {
    return String(texto || '').split('\n')
      .filter(l => this.driveFileId(l) !== fileId)
      .join('\n');
  },

  _campoMedia(tipo, prefijo) {
    const campos = { portada: prefijo + '-cover', galeria: prefijo + '-galeria', video: prefijo + '-videos', documento: prefijo + '-docs' };
    return campos[tipo] || '';
  },

  _valorCampo(id) {
    const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
    return el ? String(el.value || '').trim() : '';
  },

  /** Texto alt por defecto: el nombre del animal o el título de la publicación. */
  _altBasePublicacion(prefijo) {
    const p = String(prefijo || 'web');
    if (p === 'web') {
      const origen = this._webOrigen || {};
      return String(origen.nombre || '').trim() || this._valorCampo('web-titulo');
    }
    return this._valorCampo(p + '-titulo');
  },

  /** Añade el resultado de una subida al campo de texto correspondiente. */
  _anadirMedia(campo, tipo, d, nombreOriginal, prefijo) {
    if (!campo) return;
    if (tipo === 'portada') {
      campo.value = d.url || '';
      const alt = document.getElementById(prefijo + '-cover-alt');
      if (alt && !String(alt.value || '').trim()) alt.value = this._altBasePublicacion(prefijo) || String(nombreOriginal || '').replace(/\.[^.]+$/, '');
      const actual = document.getElementById(prefijo + '-portada-actual');
      if (actual && d.url) { actual.src = this.normalizarMediaUrl(d.url, 'portada') || d.url; actual.hidden = false; }
      return;
    }
    if (tipo === 'galeria') {
      const alt = this._altBasePublicacion(prefijo);
      const linea = d.url + (alt ? '|' + alt : '');
      const existentes = String(campo.value || '').split('\n').map(l => l.split('|')[0].trim());
      if (d.url && existentes.includes(d.url)) return;
      campo.value = [campo.value, linea].filter(Boolean).join('\n');
      return;
    }
    if (tipo === 'video') {
      const titulo = String(nombreOriginal || d.nombre || 'Vídeo').replace(/\.[^.]+$/, '');
      campo.value = [campo.value, titulo + '|' + (d.url || '')].filter(Boolean).join('\n');
      return;
    }
    campo.value = [campo.value, (d.nombre || nombreOriginal || 'Documento') + '|' + (d.url || '')].filter(Boolean).join('\n');
  },

  /** Quita archivos repetidos de una misma selección (nombre, tamaño y fecha). */
  archivosUnicosMedia(files) {
    const vistos = new Set();
    const unicos = [];
    const duplicados = [];
    (Array.isArray(files) ? files : []).forEach(f => {
      if (!f) return;
      const clave = [String(f.name || ''), Number(f.size || 0), Number(f.lastModified || 0)].join('|');
      if (vistos.has(clave)) { duplicados.push(String(f.name || 'archivo')); return; }
      vistos.add(clave);
      unicos.push(f);
    });
    return { unicos, duplicados };
  },

  /** Sube los archivos elegidos a la carpeta de la ficha y rellena el campo. */
  async subirMediaWeb(el, tipo, prefijo, publicacionId) {
    const crudos = Array.from((el && el.files) || []);
    if (!crudos.length) return;
    const { unicos: files, duplicados } = this.archivosUnicosMedia(crudos);
    if (!files.length) return;
    const campo = document.getElementById(this._campoMedia(tipo, prefijo));
    if (el) el.value = '';
    let pubId = publicacionId;
    if (!pubId && (prefijo === 'web' || prefijo === 'we')) {
      try {
        this._snack('Guardando un borrador para subir el archivo…');
        pubId = await this._guardarBorradorPortadaWeb(prefijo);
      } catch (err) {
        this._snackErr(err, 'No se pudo preparar la publicación para subir el archivo: ' + this._errTexto(err));
        return;
      }
    }
    if (!pubId) { this._snack('Guarda la publicación antes de subir archivos', 'warning'); return; }
    if (!campo) { this._snack('No se encontró el campo de destino', 'error'); return; }
    // Toda la media web (portada, galería, vídeo y documentos) usa subida
    // directa a Drive con progreso por bytes y cancelación; si el backend la
    // tiene apagada, cae al flujo base64.
    const directo = typeof SubidasDrive !== 'undefined' && !!SubidasDrive
      && typeof SubidasDrive.disponible === 'function' && SubidasDrive.disponible();
    const puedeOverlay = typeof Dashboard !== 'undefined'
      && typeof Dashboard.showLoading === 'function' && typeof Dashboard.loadingProgreso === 'function'
      && typeof Dashboard.hideLoading === 'function';
    const conProgreso = files.length > 1 && puedeOverlay;
    const totalBytes = files.reduce((s, f) => s + Number((f && f.size) || 0), 0) || 1;
    const ctrl = directo && puedeOverlay && typeof AbortController !== 'undefined' ? new AbortController() : null;
    if (directo && puedeOverlay) {
      Dashboard.showLoading({
        titulo: 'Subiendo los archivos…',
        total: totalBytes,
        hechos: 0,
        texto: '0 %',
        aviso: 'No cierres esta pestaña hasta que termine la subida.',
        onCancelar: ctrl ? () => ctrl.abort() : null
      });
    } else if (conProgreso) {
      Dashboard.showLoading({
        titulo: 'Subiendo los archivos…',
        total: files.length,
        texto: '0 de ' + files.length + ' archivos',
        aviso: 'No cierres esta pestaña hasta que termine la subida.'
      });
    } else {
      this._snack('Subiendo ' + files.length + ' archivo(s)…');
    }
    try {
      let subidos = 0;
      let cancelado = false;
      let bytesHechos = 0;
      let usarDirecto = directo;
      const avisos = duplicados.map(n => '«' + n + '» está repetido en esta selección y se sube una sola vez.');
      // Topes del flujo base64 (respaldo): imagen 10 MB, vídeo 15 MB y documento 5 MB.
      const maxMB = tipo === 'video' ? 15 : (tipo === 'documento' ? 0 : 10);
      const capLegadoMB = tipo === 'video' ? 15 : (tipo === 'documento' ? 5 : 10);
      for (let i = 0; i < files.length; i++) {
        if (ctrl && ctrl.signal.aborted) { cancelado = true; break; }
        const file = files[i];
        if (conProgreso && !(directo && puedeOverlay)) Dashboard.loadingProgreso(i, files.length, i
          ? (i + ' de ' + files.length + ' completados · subiendo ' + file.name)
          : ('Subiendo ' + file.name));
        const mimeType = (typeof SubidasDrive !== 'undefined' && typeof SubidasDrive.mimeDeArchivo === 'function')
          ? SubidasDrive.mimeDeArchivo(file)
          : (file.type || ({
            jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
            gif: 'image/gif', avif: 'image/avif', pdf: 'application/pdf',
            mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime'
          }[String(file.name || '').toLowerCase().split('.').pop()] || 'application/octet-stream'));
        const cat = mimeType === 'application/pdf' ? 'pdf'
          : (mimeType.indexOf('image/') === 0 ? 'imagen' : (mimeType.indexOf('video/') === 0 ? 'video' : ''));
        const tipoOk = tipo === 'video' ? cat === 'video'
          : (tipo === 'portada' || tipo === 'galeria') ? cat === 'imagen'
          : (cat === 'imagen' || cat === 'video' || cat === 'pdf');
        if (!tipoOk) {
          const aviso = '«' + file.name + '» no es un tipo de archivo válido para este campo.';
          avisos.push(aviso);
          this._snack(aviso, 'warning');
          bytesHechos += Number(file.size || 0);
          continue;
        }
        let maxBytes = 0;
        if (usarDirecto && typeof SubidasDrive.limitePara === 'function') {
          maxBytes = Number(SubidasDrive.limitePara('web-documento', mimeType, tipo) || 0);
        } else if (maxMB > 0) {
          maxBytes = maxMB * 1024 * 1024;
        }
        if (maxBytes && file.size > maxBytes) {
          const aviso = '«' + file.name + '» supera el máximo de ' + Math.round(maxBytes / (1024 * 1024)) + ' MB. Elige un archivo más pequeño.';
          avisos.push(aviso);
          this._snack(aviso, 'warning');
          bytesHechos += Number(file.size || 0);
          continue;
        }
        let d = null;
        if (usarDirecto) {
          try {
            const res = await SubidasDrive.subir(file, {
              destino: 'web-documento',
              publicacion_id: pubId,
              tipo,
              nombre: file.name || 'documento',
              mime_type: mimeType
            }, {
              signal: ctrl ? ctrl.signal : undefined,
              onProgreso: (p) => {
                const extra = (typeof SubidasDrive !== 'undefined' && SubidasDrive.textoProgreso) ? SubidasDrive.textoProgreso(p) : '';
                if (puedeOverlay) Dashboard.loadingProgreso(bytesHechos + Number(p.subido || 0), totalBytes, file.name + ' · ' + p.porcentaje + ' %' + (extra ? ' · ' + extra : ''));
              }
            });
            const dd = (res && res.data) || {};
            if (!dd.url) throw new Error((res && res.error) || 'El backend no devolvió la URL');
            d = dd;
          } catch (err) {
            if (err && err.code === 'CANCELADO') { cancelado = true; break; }
            if (!(typeof SubidasDrive !== 'undefined' && SubidasDrive.esFallback && SubidasDrive.esFallback(err))) throw err;
            usarDirecto = false;
            if (Number(file.size || 0) > capLegadoMB * 1024 * 1024) {
              throw new Error('La subida directa no está disponible y «' + file.name + '» supera el máximo de ' + capLegadoMB + ' MB del modo básico.');
            }
          }
        }
        if (!d) {
          const base64 = await this._leerArchivoBase64(file);
          const res = await API.subirMediaWeb(pubId, tipo, base64, file.name, mimeType);
          const dl = (res && res.data) || {};
          if (!dl.url) throw new Error((res && res.error) || 'El backend no devolvió la URL');
          d = dl;
        }
        this._anadirMedia(campo, tipo, d, file.name, prefijo);
        subidos += 1;
        bytesHechos += Number(file.size || 0);
        if (conProgreso && !(directo && puedeOverlay)) Dashboard.loadingProgreso(i + 1, files.length, (i + 1) + ' de ' + files.length + ' archivos subidos');
        if (directo && puedeOverlay) Dashboard.loadingProgreso(bytesHechos, totalBytes, (subidos) + ' de ' + files.length + ' archivos subidos');
      }
      if (cancelado) {
        if (subidos) {
          this._pintarMediaFormulario(prefijo);
          if (typeof document !== 'undefined' && document.querySelector('form[data-submit="saveWebFinalFeliz"]')) this.actualizarPreviewFinalFeliz();
        }
        this._snack(subidos ? 'Subida cancelada · ' + subidos + ' archivo(s) subido(s)' : 'Subida cancelada', 'warning');
        return;
      }
      if (!subidos) {
        this._snack(avisos.length ? avisos.join(' · ') : 'No se subió ningún archivo. Revisa el tamaño o el formato.', 'warning');
        return;
      }
      this._pintarMediaFormulario(prefijo);
      if (typeof document !== 'undefined' && document.querySelector('form[data-submit="saveWebFinalFeliz"]')) this.actualizarPreviewFinalFeliz();
      if (avisos.length) this._snack((subidos === 1 ? 'Archivo subido' : subidos + ' archivos subidos') + ' · ' + avisos.join(' · '), 'warning');
      else this._snack(subidos === 1 ? 'Archivo subido' : subidos + ' archivos subidos');
    } catch (err) {
      if (err && err.code === 'CANCELADO') this._snack('Subida cancelada', 'warning');
      else this._snackErr(err, 'No se pudo subir: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      if (conProgreso || (directo && puedeOverlay)) Dashboard.hideLoading();
    }
  },

  /** Chips con los archivos de Drive enlazados en el formulario. */
  _mediaFormularioHtml(prefijo) {
    const v = sufijo => { const el = document.getElementById(prefijo + sufijo); return el ? String(el.value || '') : ''; };
    const lista = this.extraerMediaFormulario({ cover: v('-cover'), galeria: v('-galeria'), videos: v('-videos'), docs: v('-docs') });
    if (!lista.length) return '';
    return '<p class="web-media-titulo">Archivos en Drive de esta ficha</p>' + lista.map(m =>
      `<span class="web-media-chip">${this._esc(m.etiqueta)}<button type="button" class="web-media-chip-x" data-action="borrarMediaWeb" data-pass="el" data-file-id="${this._esc(m.fileId)}" data-prefijo="${this._esc(prefijo)}" aria-label="Borrar ${this._esc(m.etiqueta)} de Drive">×</button></span>`
    ).join('');
  },

  _pintarMediaFormulario(prefijo) {
    const cont = document.getElementById(prefijo + '-media-lista');
    if (cont) cont.innerHTML = this._mediaFormularioHtml(prefijo);
    this._renderGaleriaCards(prefijo);
    this._renderVideosCards(prefijo);
    this._renderDocsCards(prefijo);
    this._refrescarEstadoFormulario();
  },

  /** Borra el archivo de Drive y lo quita de los campos del formulario. */
  async borrarMediaWeb(el) {
    const fileId = el && el.getAttribute('data-file-id');
    const prefijo = (el && el.getAttribute('data-prefijo')) || 'web';
    if (!fileId) return;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._confirm === 'function') {
      const ok = await Dashboard._confirm('¿Borrar este archivo de Drive? No se puede deshacer.', 'Borrar archivo', 'Borrar');
      if (!ok) return;
    }
    const clave = 'media-web:' + String(fileId);
    if (this._webOcupado(clave)) return;
    try {
      await API.eliminarMediaWeb(fileId);
      ['-cover', '-galeria', '-videos', '-docs'].forEach(sufijo => {
        const campo = document.getElementById(prefijo + sufijo);
        if (!campo) return;
        campo.value = sufijo === '-cover'
          ? (this.driveFileId(campo.value) === fileId ? '' : campo.value)
          : this.quitarMediaDeTexto(campo.value, fileId);
      });
      this._pintarMediaFormulario(prefijo);
      if (typeof document !== 'undefined' && document.querySelector('form[data-submit="saveWebFinalFeliz"]')) this.actualizarPreviewFinalFeliz();
      this._snack('Archivo borrado de Drive. Guarda la publicación para quitar el enlace.');
    } catch (err) {
      this._snackErr(err, 'No se pudo borrar el archivo: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  /** Lista única de piezas (fotos y vídeos) ordenada para pintar y reordenar. */
  _leerPiezasGaleria(prefijo) {
    const fotos = this._leerGaleriaItems(prefijo);
    const videos = this._leerVideosItems(prefijo);
    const piezas = [];
    fotos.forEach((g, i) => piezas.push({ tipo: 'foto', idx: i, order: i, item: g }));
    videos.forEach((v, i) => {
      const o = Number(v.order);
      const tiene = v.order !== undefined && v.order !== null && v.order !== '' && isFinite(o);
      piezas.push({ tipo: 'video', idx: i, order: tiene ? o : 1e6 + i, item: v });
    });
    piezas.sort((a, b) => a.order - b.order || (a.tipo === b.tipo ? a.idx - b.idx : (a.tipo === 'foto' ? -1 : 1)));
    return piezas;
  },

  /** Escribe la lista mezclada en los dos campos: fotos (url|alt|pie) y
   *  vídeos (título|url|orden). El orden del vídeo es `fotos_antes - 0.5`,
   *  así queda entre las fotos que tiene delante y las que tiene detrás. */
  _escribirPiezasGaleria(prefijo, piezas) {
    const fotos = [];
    const videos = [];
    let fotosAntes = 0;
    (piezas || []).forEach(pz => {
      if (!pz) return;
      if (pz.tipo === 'foto') { fotos.push(pz.item); fotosAntes += 1; }
      else videos.push(Object.assign({}, pz.item, { order: fotosAntes - 0.5 }));
    });
    const tg = document.getElementById(prefijo + '-galeria');
    if (tg) tg.value = this._serializarGaleria(fotos);
    const tv = document.getElementById(prefijo + '-videos');
    if (tv) tv.value = this._serializarVideos(videos);
    this._renderGaleriaCards(prefijo);
    this._refrescarEstadoFormulario();
  },

  /** Pinta fotos y vídeos en una sola lista de tarjetas, con su orden mezclado. */
  _renderGaleriaUnificada(prefijo, cont) {
    const piezas = this._leerPiezasGaleria(prefijo);
    const altBase = this._altBasePublicacion(prefijo);
    const p = this._esc(prefijo);
    const cards = piezas.map((pz, gi) => {
      const i = pz.idx;
      if (pz.tipo === 'foto') {
        const g = pz.item;
        return `
      <div class="web-media-card web-galeria-card" draggable="true" data-drag-idx="${gi}" aria-label="Foto ${gi + 1}">
        <span class="web-galeria-num" aria-hidden="true">${gi + 1}</span>
        <img class="web-media-card-thumb" src="${this._esc(this._miniaturaMedia(g.src, 480) || g.src)}" alt="${this._esc(g.alt || altBase)}" loading="lazy" decoding="async">
        <div class="web-media-card-body">
          <label class="web-galeria-alt-label" for="${p}-galeria-alt-${i}">Texto para Google</label>
          <input type="text" id="${p}-galeria-alt-${i}" class="form-input web-media-card-alt" placeholder="${this._esc(altBase || 'Describe la foto')}" value="${this._esc(g.alt)}" data-input="editarAltGaleriaWeb" data-arg0="${i}" data-prefijo="${p}">
        </div>
        <div class="web-media-card-actions">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverPiezaGaleriaWeb" data-pass="el" data-arg0="${gi}" data-arg1="-1" data-prefijo="${p}" ${gi === 0 ? 'disabled' : ''} aria-label="Subir foto">↑</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverPiezaGaleriaWeb" data-pass="el" data-arg0="${gi}" data-arg1="1" data-prefijo="${p}" ${gi === piezas.length - 1 ? 'disabled' : ''} aria-label="Bajar foto">↓</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="recortarGaleriaWeb" data-pass="el" data-arg0="${i}" data-prefijo="${p}" aria-label="Recortar foto ${gi + 1}">Recortar</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="ponerPortadaGaleriaWeb" data-pass="el" data-arg0="${i}" data-prefijo="${p}" aria-label="Usar la foto ${gi + 1} como portada">Portada</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="borrarGaleriaWeb" data-pass="el" data-arg0="${i}" data-prefijo="${p}" aria-label="Borrar foto ${gi + 1}">${(typeof Icons !== 'undefined' && Icons.trash) ? Icons.trash : '×'}</button>
        </div>
      </div>`;
      }
      const v = pz.item;
      const plataforma = this._plataformaVideo(v.url) || 'Vídeo';
      return `
      <div class="web-media-card web-galeria-card" draggable="true" data-drag-idx="${gi}" aria-label="Vídeo ${gi + 1}">
        <span class="web-galeria-num" aria-hidden="true">${gi + 1}</span>
        <div class="web-media-card-thumb web-media-card-icon web-video-thumb" aria-hidden="true"><span>${this._esc(plataforma)}</span></div>
        <div class="web-media-card-body">
          <label class="web-galeria-alt-label" for="${p}-video-title-${i}">Título</label>
          <input type="text" id="${p}-video-title-${i}" class="form-input web-media-card-title" placeholder="Título" value="${this._esc(v.title || '')}" data-input="editarTituloVideosWeb" data-arg0="${i}" data-prefijo="${p}" aria-label="Título del vídeo ${gi + 1}">
          <label class="web-galeria-alt-label" for="${p}-video-url-${i}">Enlace</label>
          <input type="text" id="${p}-video-url-${i}" class="form-input web-media-card-url" placeholder="Enlace de YouTube, TikTok o Instagram" value="${this._esc(v.url)}" data-input="editarUrlVideosWeb" data-arg0="${i}" data-prefijo="${p}" aria-label="Enlace del vídeo ${gi + 1}">
        </div>
        <div class="web-media-card-actions">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverPiezaGaleriaWeb" data-pass="el" data-arg0="${gi}" data-arg1="-1" data-prefijo="${p}" ${gi === 0 ? 'disabled' : ''} aria-label="Subir vídeo">↑</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverPiezaGaleriaWeb" data-pass="el" data-arg0="${gi}" data-arg1="1" data-prefijo="${p}" ${gi === piezas.length - 1 ? 'disabled' : ''} aria-label="Bajar vídeo">↓</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="borrarVideosWeb" data-pass="el" data-arg0="${i}" data-prefijo="${p}" aria-label="Borrar vídeo ${gi + 1}">${(typeof Icons !== 'undefined' && Icons.trash) ? Icons.trash : '×'}</button>
        </div>
      </div>`;
    }).join('');
    const addFotos = `
      <div class="web-media-card web-media-card-add">
        <div class="web-media-card-thumb web-media-card-add-thumb" aria-hidden="true">+</div>
        <div class="web-media-card-body">
          <button type="button" class="btn btn-primary btn-sm" data-action="subirGaleriaWeb" data-pass="el" data-prefijo="${p}">Subir imágenes</button>
          <p class="web-media-add-help">Puedes elegir varias a la vez. Máximo 10 MB por foto.</p>
          <div class="web-media-add-url">
            <input type="text" class="form-input web-media-card-url" id="${p}-galeria-url-add" placeholder="O pega una URL de imagen" aria-label="URL de una imagen nueva">
            <button type="button" class="btn btn-outline-green btn-sm" data-action="confirmarUrlGaleriaWeb" data-pass="el" data-prefijo="${p}">Añadir</button>
          </div>
        </div>
      </div>`;
    const addVideo = `
      <div class="web-media-card web-media-card-add">
        <div class="web-media-card-thumb web-media-card-add-thumb" aria-hidden="true">▶</div>
        <div class="web-media-card-body">
          <div class="web-media-add-url">
            <input type="text" class="form-input web-media-card-url" id="${p}-videos-url-add" placeholder="Pega un enlace de YouTube, TikTok o Instagram" aria-label="URL del vídeo nuevo">
            <button type="button" class="btn btn-primary btn-sm" data-action="confirmarUrlVideosWeb" data-pass="el" data-prefijo="${p}">Añadir enlace</button>
          </div>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="subirVideosWeb" data-pass="el" data-prefijo="${p}">O subir un vídeo propio</button>
          <p class="web-media-add-help">MP4 o WebM · máximo 15 MB. Los audios de la ficha van aparte.</p>
        </div>
      </div>`;
    if (!piezas.length) {
      cont.innerHTML = '<p class="web-media-empty">Sin fotos ni vídeos todavía. Sube una foto, pega una URL o añade un vídeo. El orden de esta lista es el que sale en la web.</p>' + addFotos + addVideo;
      return;
    }
    cont.innerHTML = cards + addFotos + addVideo;
    this._bindMediaDrag(cont, prefijo, 'pieza');
  },

  /** Renderiza la galería como tarjetas visuales. Sincroniza con el textarea. */
  _renderGaleriaCards(prefijo = 'web') {
    const cont = document.getElementById(prefijo + '-galeria-cards');
    if (!cont) return;
    if (typeof cont.closest === 'function' && cont.closest('[data-media-unificado]')) { this._renderGaleriaUnificada(prefijo, cont); return; }
    const ta = document.getElementById(prefijo + '-galeria');
    const items = this._parseGaleriaTexto(ta ? ta.value : '');
    const altBase = this._altBasePublicacion(prefijo);
    const cards = items.map((g, i) => `
      <div class="web-media-card web-galeria-card" draggable="true" data-drag-idx="${i}" aria-label="Foto ${i + 1}">
        <span class="web-galeria-num" aria-hidden="true">${i + 1}</span>
        <img class="web-media-card-thumb" src="${this._esc(this._miniaturaMedia(g.src, 480) || g.src)}" alt="${this._esc(g.alt || altBase)}" loading="lazy" decoding="async">
        <div class="web-media-card-body">
          <label class="web-galeria-alt-label" for="${this._esc(prefijo)}-galeria-alt-${i}">Texto para Google</label>
          <input type="text" id="${this._esc(prefijo)}-galeria-alt-${i}" class="form-input web-media-card-alt" placeholder="${this._esc(altBase || 'Describe la foto')}" value="${this._esc(g.alt)}" data-input="editarAltGaleriaWeb" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}">
        </div>
        <div class="web-media-card-actions">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverGaleriaWeb" data-pass="el" data-arg0="${i}" data-arg1="-1" data-prefijo="${this._esc(prefijo)}" ${i === 0 ? 'disabled' : ''} aria-label="Subir foto">↑</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverGaleriaWeb" data-pass="el" data-arg0="${i}" data-arg1="1" data-prefijo="${this._esc(prefijo)}" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Bajar foto">↓</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="recortarGaleriaWeb" data-pass="el" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}" aria-label="Recortar foto ${i + 1}">Recortar</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="ponerPortadaGaleriaWeb" data-pass="el" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}" aria-label="Usar la foto ${i + 1} como portada">Portada</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="borrarGaleriaWeb" data-pass="el" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}" aria-label="Borrar foto ${i + 1}">${(typeof Icons !== 'undefined' && Icons.trash) ? Icons.trash : '×'}</button>
        </div>
      </div>`).join('');
    const addCard = `
      <div class="web-media-card web-media-card-add">
        <div class="web-media-card-thumb web-media-card-add-thumb" aria-hidden="true">+</div>
        <div class="web-media-card-body">
          <button type="button" class="btn btn-primary btn-sm" data-action="subirGaleriaWeb" data-pass="el" data-prefijo="${this._esc(prefijo)}">Subir imágenes</button>
          <p class="web-media-add-help">Puedes elegir varias a la vez. Máximo 10 MB por foto.</p>
          <div class="web-media-add-url">
            <input type="text" class="form-input web-media-card-url" id="${this._esc(prefijo)}-galeria-url-add" placeholder="O pega una URL de imagen">
            <button type="button" class="btn btn-outline-green btn-sm" data-action="confirmarUrlGaleriaWeb" data-pass="el" data-prefijo="${this._esc(prefijo)}">Añadir</button>
          </div>
        </div>
      </div>`;
    if (!items.length) {
      cont.innerHTML = '<p class="web-media-empty">Sin fotos todavía. Sube una o varias, o pega una URL.</p>' + addCard;
      return;
    }
    cont.innerHTML = cards + addCard;
    this._bindMediaDrag(cont, prefijo, 'galeria');
  },

  /** Abre el recorte de una foto concreta de la galería. */
  recortarGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerGaleriaItems(prefijo);
    const item = items[idx];
    if (!item) return;
    this._galeriaCrop = { prefijo, idx };
    const src = document.getElementById(prefijo + '-galeria-crop-src');
    if (src) src.value = item.src || '';
    const alt = document.getElementById(prefijo + '-galeria-crop-alt');
    if (alt) alt.value = item.alt || '';
    this.abrirAjustePortadaWeb('webg', item.src, 1.3333333);
  },

  /** Oculta la propuesta de importar las fotos de la ficha. */
  ocultarImportarFotosWeb() {
    this._fotosImportadasOcultas = true;
    const caja = typeof document !== 'undefined' && document.querySelector ? document.querySelector('.web-import-fotos') : null;
    if (caja) caja.remove();
  },

  /* ---------- Vídeos como tarjetas ---------- */
  _parseVideosTexto(texto) {
    return this.parseVideos(texto);
  },
  _serializarVideos(items) {
    return (items || []).filter(v => v && v.url).map(v => {
      const base = String(v.title || '').trim() + '|' + String(v.url || '').trim();
      const o = Number(v.order);
      const tiene = v.order !== undefined && v.order !== null && v.order !== '' && isFinite(o);
      return tiene ? base + '|' + o : base;
    }).join('\n');
  },
  _leerVideosItems(prefijo) {
    const ta = document.getElementById(prefijo + '-videos');
    return this._parseVideosTexto(ta ? ta.value : '');
  },
  _escribirVideosItems(prefijo, items) {
    const ta = document.getElementById(prefijo + '-videos');
    if (ta) ta.value = this._serializarVideos(items);
    const seccion = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('[data-media-unificado]') : null;
    if (seccion) { this._escribirPiezasGaleria(prefijo, this._leerPiezasGaleria(prefijo)); return; }
    this._renderVideosCards(prefijo);
    this._refrescarEstadoFormulario();
  },
  _renderVideosCards(prefijo = 'web') {
    const cont = document.getElementById(prefijo + '-videos-cards');
    if (!cont) return;
    const ta = document.getElementById(prefijo + '-videos');
    const items = this._parseVideosTexto(ta ? ta.value : '');
    const cards = items.map((v, i) => {
      const plataforma = this._plataformaVideo(v.url) || 'Vídeo';
      return `
      <div class="web-media-card" draggable="true" data-drag-idx="${i}">
        <div class="web-media-card-thumb web-media-card-icon web-video-thumb" aria-hidden="true"><span>${this._esc(plataforma)}</span></div>
        <div class="web-media-card-body">
          <input type="text" class="form-input web-media-card-title" placeholder="Título" value="${this._esc(v.title || '')}" data-input="editarTituloVideosWeb" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}">
          <input type="text" class="form-input web-media-card-url" placeholder="Enlace de YouTube, TikTok o Instagram" value="${this._esc(v.url)}" data-input="editarUrlVideosWeb" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}">
        </div>
        <div class="web-media-card-actions">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverVideosWeb" data-pass="el" data-arg0="${i}" data-arg1="-1" data-prefijo="${this._esc(prefijo)}" ${i === 0 ? 'disabled' : ''} aria-label="Subir vídeo">↑</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverVideosWeb" data-pass="el" data-arg0="${i}" data-arg1="1" data-prefijo="${this._esc(prefijo)}" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Bajar vídeo">↓</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="borrarVideosWeb" data-pass="el" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}" aria-label="Borrar vídeo">${(typeof Icons !== 'undefined' && Icons.trash) ? Icons.trash : '×'}</button>
        </div>
      </div>`;
    }).join('');
    const addCard = `
      <div class="web-media-card web-media-card-add">
        <div class="web-media-card-thumb web-media-card-add-thumb" aria-hidden="true">+</div>
        <div class="web-media-card-body">
          <div class="web-media-add-url">
            <input type="text" class="form-input web-media-card-url" id="${this._esc(prefijo)}-videos-url-add" placeholder="Pega un enlace de YouTube, TikTok o Instagram">
            <button type="button" class="btn btn-primary btn-sm" data-action="confirmarUrlVideosWeb" data-pass="el" data-prefijo="${this._esc(prefijo)}">Añadir enlace</button>
          </div>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="subirVideosWeb" data-pass="el" data-prefijo="${this._esc(prefijo)}">O subir un vídeo propio</button>
          <p class="web-media-add-help">MP4 o WebM · máximo 15 MB.</p>
        </div>
      </div>`;
    if (!items.length) { cont.innerHTML = '<p class="web-media-empty">Sin vídeos todavía. Pega un enlace o sube un archivo.</p>' + addCard; return; }
    cont.innerHTML = cards + addCard;
    this._bindMediaDrag(cont, prefijo, 'video');
  },
  /* ---------- Documentos como tarjetas ---------- */
  _parseDocsTexto(texto) {
    return this.parseDocumentos(texto);
  },
  _serializarDocs(items) {
    return (items || []).filter(d => d && d.url).map(d => String(d.name || 'Documento').trim() + '|' + String(d.url || '').trim()).join('\n');
  },
  _leerDocsItems(prefijo) {
    const ta = document.getElementById(prefijo + '-docs');
    return this._parseDocsTexto(ta ? ta.value : '');
  },
  _escribirDocsItems(prefijo, items) {
    const ta = document.getElementById(prefijo + '-docs');
    if (ta) ta.value = this._serializarDocs(items);
    this._renderDocsCards(prefijo);
    this._refrescarEstadoFormulario();
  },
  _renderDocsCards(prefijo = 'web') {
    const cont = document.getElementById(prefijo + '-docs-cards');
    if (!cont) return;
    const ta = document.getElementById(prefijo + '-docs');
    const items = this._parseDocsTexto(ta ? ta.value : '');
    const cards = items.map((d, i) => `
      <div class="web-media-card" draggable="true" data-drag-idx="${i}">
        <div class="web-media-card-thumb web-media-card-icon" aria-hidden="true">📄</div>
        <div class="web-media-card-body">
          <input type="text" class="form-input web-media-card-title" placeholder="Nombre" value="${this._esc(d.name)}" data-input="editarNombreDocsWeb" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}">
          <input type="text" class="form-input web-media-card-url" placeholder="URL" value="${this._esc(d.url)}" data-input="editarUrlDocsWeb" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}">
        </div>
        <div class="web-media-card-actions">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverDocsWeb" data-pass="el" data-arg0="${i}" data-arg1="-1" data-prefijo="${this._esc(prefijo)}" ${i === 0 ? 'disabled' : ''} aria-label="Subir">↑</button>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="moverDocsWeb" data-pass="el" data-arg0="${i}" data-arg1="1" data-prefijo="${this._esc(prefijo)}" ${i === items.length - 1 ? 'disabled' : ''} aria-label="Bajar">↓</button>
          <button type="button" class="btn btn-danger btn-sm" data-action="borrarDocsWeb" data-pass="el" data-arg0="${i}" data-prefijo="${this._esc(prefijo)}" aria-label="Borrar">${(typeof Icons !== 'undefined' && Icons.trash) ? Icons.trash : '×'}</button>
        </div>
      </div>`).join('');
    const lim = (typeof CONFIG !== 'undefined' && CONFIG && CONFIG.limitesSubida) || {};
    const mbLim = (v, d) => Math.round((Number(v) || d) / (1024 * 1024));
    const ayudaDoc = 'PDF hasta ' + mbLim(lim.webDocumentoBytes, 100 * 1024 * 1024) + ' MB · imagen hasta ' + mbLim(lim.webImagenBytes, 10 * 1024 * 1024) + ' MB · vídeo hasta ' + mbLim(lim.webVideoBytes, 15 * 1024 * 1024) + ' MB.';
    const addCard = `
      <div class="web-media-card web-media-card-add">
        <div class="web-media-card-thumb web-media-card-add-thumb" aria-hidden="true">+</div>
        <div class="web-media-card-body">
          <button type="button" class="btn btn-outline-green btn-sm" data-action="subirDocsWeb" data-pass="el" data-prefijo="${this._esc(prefijo)}">Subir documento</button>
          <p class="web-media-add-help">${ayudaDoc}</p>
          <div class="web-media-add-url">
            <input type="text" class="form-input web-media-card-url" id="${this._esc(prefijo)}-docs-url-add" placeholder="Pegar URL de documento">
            <button type="button" class="btn btn-outline-green btn-sm" data-action="confirmarUrlDocsWeb" data-pass="el" data-prefijo="${this._esc(prefijo)}">Añadir</button>
          </div>
        </div>
      </div>`;
    if (!items.length) { cont.innerHTML = '<p class="web-media-empty">Sin documentos todavía. Usa «Subir documento» o pega una URL.</p>' + addCard; return; }
    cont.innerHTML = cards + addCard;
    this._bindMediaDrag(cont, prefijo, 'doc');
  },

  _bindMediaDrag(cont, prefijo, tipo) {
    if (!cont) return;
    const cards = cont.querySelectorAll('.web-media-card:not(.web-media-card-add)');
    if (!cards.length) return;
    const io = {
      pieza: [this._leerPiezasGaleria.bind(this), this._escribirPiezasGaleria.bind(this)],
      galeria: [this._leerGaleriaItems.bind(this), this._escribirGaleriaItems.bind(this)],
      video: [this._leerVideosItems.bind(this), this._escribirVideosItems.bind(this)],
      doc: [this._leerDocsItems.bind(this), this._escribirDocsItems.bind(this)]
    }[tipo || 'galeria'];
    if (!io) return;
    const leer = io[0];
    const escribir = io[1];
    let srcIdx = null;
    cards.forEach(card => {
      card.addEventListener('dragstart', (e) => {
        srcIdx = Number(card.getAttribute('data-drag-idx'));
        card.classList.add('dragging');
        if (e && e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', String(srcIdx)); } catch (err) {} }
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
        cards.forEach(c => c.classList.remove('drag-over'));
        srcIdx = null;
      });
      card.addEventListener('dragover', (e) => {
        if (!e) return;
        e.preventDefault();
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
        const idx = Number(card.getAttribute('data-drag-idx'));
        if (srcIdx !== null && srcIdx !== idx) card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
      card.addEventListener('drop', (e) => {
        if (e) e.preventDefault();
        card.classList.remove('drag-over');
        const targetIdx = Number(card.getAttribute('data-drag-idx'));
        if (srcIdx === null || srcIdx === targetIdx) return;
        const items = leer(prefijo);
        if (srcIdx < 0 || srcIdx >= items.length || targetIdx < 0 || targetIdx >= items.length) return;
        const moved = items.splice(srcIdx, 1)[0];
        items.splice(targetIdx, 0, moved);
        escribir(prefijo, items);
      });
    });
  },

  _parseGaleriaTexto(texto) {
    return String(texto || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
      const p = l.split('|').map(x => String(x || '').trim());
      const src = p[0] || '';
      const alt = p[1] || '';
      let resto = p.slice(2);
      let origen = '';
      if (resto.length && resto[resto.length - 1].charAt(0) === '@') {
        origen = resto[resto.length - 1].slice(1).trim();
        resto = resto.slice(0, -1);
      }
      return { src: src.trim(), alt: alt.trim(), caption: resto.join(' | ').trim(), origen };
    }).filter(g => g.src);
  },

  _serializarGaleria(items) {
    return this.mediaTextoGaleria(items);
  },

  _leerGaleriaItems(prefijo) {
    const ta = document.getElementById(prefijo + '-galeria');
    return this._parseGaleriaTexto(ta ? ta.value : '');
  },

  _escribirGaleriaItems(prefijo, items) {
    const ta = document.getElementById(prefijo + '-galeria');
    if (ta) ta.value = this._serializarGaleria(items);
    const seccion = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('[data-media-unificado]') : null;
    if (seccion) { this._escribirPiezasGaleria(prefijo, this._leerPiezasGaleria(prefijo)); return; }
    this._renderGaleriaCards(prefijo);
    this._refrescarEstadoFormulario();
  },

  /** Recalcula los estados de las secciones tras cambiar la galería. */
  _refrescarEstadoFormulario() {
    if (typeof document === 'undefined' || !document.querySelector) return;
    const form = document.querySelector('#form-body form');
    if (!form) return;
    try { this._actualizarEstadosSecciones(form); } catch (e) {}
  },

  moverGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute('data-arg0'));
    const dir = Number(el && el.getAttribute('data-arg1'));
    const items = this._leerGaleriaItems(prefijo);
    const ni = idx + dir;
    if (ni < 0 || ni >= items.length) return;
    const tmp = items[idx]; items[idx] = items[ni]; items[ni] = tmp;
    this._escribirGaleriaItems(prefijo, items);
  },

  /** Mueve una pieza (foto o vídeo) una posición en la lista mezclada. */
  moverPiezaGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute('data-arg0'));
    const dir = Number(el && el.getAttribute('data-arg1'));
    const piezas = this._leerPiezasGaleria(prefijo);
    const ni = idx + dir;
    if (idx < 0 || idx >= piezas.length || ni < 0 || ni >= piezas.length) return;
    const tmp = piezas[idx]; piezas[idx] = piezas[ni]; piezas[ni] = tmp;
    this._escribirPiezasGaleria(prefijo, piezas);
    // Mantener el foco en la pieza movida (el repintado lo pierde si no).
    const cont = document.getElementById(prefijo + '-galeria-cards');
    const card = cont && cont.querySelectorAll ? cont.querySelectorAll('.web-galeria-card')[ni] : null;
    const btn = card && card.querySelector ? (card.querySelector('[data-action="moverPiezaGaleriaWeb"]:not([disabled])') || card.querySelector('button:not([disabled])')) : null;
    if (btn) { try { btn.focus(); } catch (e) {} }
  },

  borrarGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute('data-arg0'));
    const items = this._leerGaleriaItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items.splice(idx, 1);
    this._escribirGaleriaItems(prefijo, items);
  },

  editarAltGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute('data-arg0'));
    const items = this._leerGaleriaItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items[idx].alt = (el.value || '').trim();
    // sync without re-render to keep focus
    const ta = document.getElementById(prefijo + '-galeria');
    if (ta) ta.value = this._serializarGaleria(items);
    this._refrescarEstadoFormulario();
  },

  editarCaptionGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute('data-arg0'));
    const items = this._leerGaleriaItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items[idx].caption = (el.value || '').trim();
    const ta = document.getElementById(prefijo + '-galeria');
    if (ta) ta.value = this._serializarGaleria(items);
  },

  /** Abre el selector de archivos para cambiar la portada. Acepta el elemento
   *  pulsado (data-arg0/data-prefijo) o el prefijo como texto (`we`, `web`, `wg`). */
  subirPortadaWeb(el) {
    const texto = typeof el === 'string' ? el.trim() : '';
    const prefijo = texto
      || (el && el.getAttribute && (el.getAttribute('data-arg0') || el.getAttribute('data-prefijo')))
      || 'web';
    const input = document.getElementById(prefijo + '-file-portada');
    if (input) input.click();
  },

  /** Abre el selector de archivos del sistema para añadir imágenes a la galería desde la tarjeta visual. */
  subirGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const input = document.getElementById(prefijo + '-file-galeria');
    if (input) input.click();
  },

  /** Añade a la galería una imagen pegando su URL. */
  confirmarUrlGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const input = document.getElementById(prefijo + '-galeria-url-add');
    const url = input ? String(input.value || '').trim() : '';
    if (!url) return;
    const items = this._leerGaleriaItems(prefijo);
    items.push({ src: url, alt: '', caption: '' });
    this._escribirGaleriaItems(prefijo, items);
    if (input) input.value = '';
  },

  /** Pone `src`/`alt` como portada y actualiza la vista previa. */
  _ponerPortadaDesdeMedia(prefijo, src, alt, el, mensaje) {
    const url = String(src || '').trim();
    if (!url) return;
    const urlVista = this.normalizarMediaUrl(url, 'portada') || url;
    const textoAlt = String(alt || '').trim();
    const cover = document.getElementById(prefijo + '-cover');
    if (cover) cover.value = url;
    const coverAlt = document.getElementById(prefijo + '-cover-alt');
    if (coverAlt && textoAlt && !String(coverAlt.value || '').trim()) coverAlt.value = textoAlt;
    const actual = document.getElementById(prefijo + '-portada-actual');
    if (actual) {
      actual.src = urlVista;
      actual.hidden = false;
    } else {
      const form = el && typeof el.closest === 'function' ? el.closest('form') : null;
      const ajuste = form ? form.querySelector('.web-portada-ajuste') : null;
      if (ajuste) {
        const div = document.createElement('div');
        div.className = 'web-portada-actual';
        const img = document.createElement('img');
        img.id = prefijo + '-portada-actual';
        img.src = urlVista;
        img.alt = 'Portada actual';
        div.appendChild(img);
        ajuste.insertBefore(div, ajuste.firstChild);
      }
    }
    this._snack(mensaje || 'Portada actualizada. Guarda la publicación para aplicarla.');
  },

  ponerPortadaGaleriaWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerGaleriaItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    const src = String(items[idx].src || '').trim();
    if (!src) return;
    this._ponerPortadaDesdeMedia(prefijo, src, items[idx].alt, el, 'Portada actualizada desde la galería. Guarda la publicación para aplicarla.');
  },

  /** Pone como portada de la publicación la URL de una tarjeta de vídeo. */
  ponerPortadaVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerVideosItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    const src = String(items[idx].url || '').trim();
    if (!src) return;
    this._ponerPortadaDesdeMedia(prefijo, src, items[idx].title, el, 'Portada actualizada desde el vídeo. Guarda la publicación para aplicarla.');
  },

  /* ---- Vídeos: handlers de tarjeta ---- */
  moverVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const dir = Number(el && el.getAttribute && el.getAttribute('data-arg1'));
    const items = this._leerVideosItems(prefijo);
    const ni = idx + dir;
    if (ni < 0 || ni >= items.length) return;
    const tmp = items[idx]; items[idx] = items[ni]; items[ni] = tmp;
    this._escribirVideosItems(prefijo, items);
  },
  borrarVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerVideosItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items.splice(idx, 1);
    this._escribirVideosItems(prefijo, items);
  },
  editarTituloVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerVideosItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items[idx].title = String(el.value || '').trim();
    const ta = document.getElementById(prefijo + '-videos');
    if (ta) ta.value = this._serializarVideos(items);
  },
  editarUrlVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerVideosItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items[idx].url = String(el.value || '').trim();
    const ta = document.getElementById(prefijo + '-videos');
    if (ta) ta.value = this._serializarVideos(items);
  },
  subirVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const input = document.getElementById(prefijo + '-file-video');
    if (input) input.click();
  },
  confirmarUrlVideosWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const input = document.getElementById(prefijo + '-videos-url-add');
    const url = input ? String(input.value || '').trim() : '';
    if (!url) return;
    if (!/^(https?:\/\/|\/)/i.test(url) && !this.driveFileId(url)) {
      this._snack('Pega un enlace completo (https://...) de YouTube, TikTok o Instagram', 'warning');
      return;
    }
    const items = this._leerVideosItems(prefijo);
    const plataforma = this._plataformaVideo(url);
    const titulo = plataforma && plataforma !== 'Archivo' ? this._tituloVideoUrl(url) : 'Vídeo ' + (items.length + 1);
    items.push({ title: titulo, url });
    this._escribirVideosItems(prefijo, items);
    if (input) input.value = '';
    this._snack('Vídeo añadido. Se incrusta al guardar la publicación.', 'success');
  },

  /* ---- Documentos: handlers de tarjeta ---- */
  moverDocsWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const dir = Number(el && el.getAttribute && el.getAttribute('data-arg1'));
    const items = this._leerDocsItems(prefijo);
    const ni = idx + dir;
    if (ni < 0 || ni >= items.length) return;
    const tmp = items[idx]; items[idx] = items[ni]; items[ni] = tmp;
    this._escribirDocsItems(prefijo, items);
  },
  borrarDocsWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerDocsItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items.splice(idx, 1);
    this._escribirDocsItems(prefijo, items);
  },
  editarNombreDocsWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerDocsItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items[idx].name = String(el.value || '').trim();
    const ta = document.getElementById(prefijo + '-docs');
    if (ta) ta.value = this._serializarDocs(items);
  },
  editarUrlDocsWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const idx = Number(el && el.getAttribute && el.getAttribute('data-arg0'));
    const items = this._leerDocsItems(prefijo);
    if (idx < 0 || idx >= items.length) return;
    items[idx].url = String(el.value || '').trim();
    const ta = document.getElementById(prefijo + '-docs');
    if (ta) ta.value = this._serializarDocs(items);
  },
  subirDocsWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const input = document.getElementById(prefijo + '-file-doc');
    if (input) input.click();
  },
  confirmarUrlDocsWeb(el) {
    const prefijo = (el && el.getAttribute && el.getAttribute('data-prefijo')) || 'web';
    const input = document.getElementById(prefijo + '-docs-url-add');
    const url = input ? String(input.value || '').trim() : '';
    if (!url) return;
    const items = this._leerDocsItems(prefijo);
    items.push({ name: 'Documento ' + (items.length + 1), url });
    this._escribirDocsItems(prefijo, items);
    if (input) input.value = '';
  },

  /** Conflicto de versión: ofrece recargar la ficha con los datos actuales. */
  async _resolverConflictoVersion(err, reabrir) {
    if (!err || err.code !== 'VERSION_CONFLICT') return false;
    const msg = String(err.message || 'Otra persona guardó cambios en esta publicación.');
    let recargar = true;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._confirm === 'function') {
      recargar = await Dashboard._confirm(msg + ' ¿Recargar la ficha con la versión actual?', 'Recargar', 'Seguir editando');
    }
    if (recargar) {
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) {
        try { Dashboard.closeFormModal(); } catch (e) {}
      }
      try { await reabrir(); }
      catch (e) { this._snack('No se pudo recargar la ficha. Ciérrala y vuelve a abrirla.', 'warning'); }
    } else {
      this._snack('No se guardó: la publicación cambió. Recarga la ficha para guardar tu versión.', 'warning');
    }
    return true;
  },

  async guardarAnimal(e, animalId) {
    if (e && e.preventDefault) e.preventDefault();
    const fin = (typeof Dashboard !== 'undefined' && Dashboard._guardando) ? Dashboard._guardando(e && e.target) : () => {};
    if (!fin) return;
    const form = e && e.target && typeof e.target.closest === 'function'
      ? e.target.closest('form')
      : (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('#form-body form') : null);
    if (!(await this._aplicarRecortePendienteAntesDeGuardar(form))) { fin(); return; }
    const datos = this._leerFormAnimal();
    const propagar = false; // La ficha interna ya no se copia desde el gestor web.
    const ignorados = this._mediaIgnorados;
    if (!datos.titulo) { this._snack('Falta el título público', 'warning'); fin(); return; }
    // Si se guarda como borrador, se pregunta si publicar ahora. El borrador
    // sigue siendo el valor por defecto si se cierra el aviso.
    if (datos.estado_publicacion === 'borrador' && typeof Dashboard !== 'undefined' && typeof Dashboard._confirm === 'function') {
      const publicar = await Dashboard._confirm(
        'La publicación está en borrador. ¿Quieres publicarla ahora o mantenerla como borrador?',
        'Guardar publicación',
        'Publicar ahora',
        'Mantener borrador'
      );
      if (publicar) datos.estado_publicacion = 'publicado';
    }
    if (datos.estado_publicacion === 'publicado') {
      if (!(await this._confirmarPrevisualizacionWeb(datos, 'saveWebAnimal'))) { fin(); return; }
    }
    try {
      const res = await API.saveWebAnimal({ animal_id: animalId, ...datos });
      if (propagar) {
        try { await this._propagarMediaAFicha(animalId, datos, res); }
        catch (errProp) { this._snack('Publicación guardada, pero no se pudo actualizar la ficha interna: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(errProp) : ''), 'warning'); }
      }
      fin();
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._limpiarBorrador();
      this._avisarGuardado();
      this._quitarCandidato(animalId);
      this._recordarSlugWeb(datos.slug);
      const aviso = this.avisoDeploy(res, ignorados
        ? 'Publicación guardada; se ignoraron ' + ignorados + ' enlace(s) de carpeta de Drive'
        : (propagar ? 'Publicación guardada y ficha interna actualizada' : 'Publicación guardada'));
      this._snack(aviso.texto, aviso.tipo || (ignorados ? 'warning' : undefined));
      // Actualizar web-version con la nueva versión del servidor
      const nuevaVersion = res && res.data ? res.data.version : undefined;
      if (nuevaVersion !== undefined && nuevaVersion !== null && nuevaVersion !== '') {
        const oculto = form ? form.querySelector('input[type="hidden"][id$="-version"]') : null;
        if (oculto) oculto.value = nuevaVersion;
      }
      await this.recargarTrasGuardado('animal');
    } catch (err) {
      fin();
      if (await this._resolverConflictoVersion(err, () => this.abrirAnimal(animalId))) return;
      this._snackErr(err, 'No se pudo guardar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    }
  },

  // ==================== FORMULARIO: EVENTO / RECUERDO ====================

  async abrirEvento(id) {
    if (!id) {
      this._mostrarFormEvento({ tipo: 'evento', categoria: 'Eventos' });
      return;
    }
    this._modalCargando('Publicación web', 'Cargando la publicación…');
    try {
      const res = await API.getWebEvento(id);
      const d = res.data || {};
      if (d.tipo === 'final_feliz') {
        this._mostrarFormFinalFeliz(d, (res.completitud && res.completitud.faltan) ? res.completitud.faltan.map(f => f.campo) : []);
        return;
      }
      if (d.tipo === 'voluntario_evento') {
        this._mostrarFormEventoVoluntariado(d);
        return;
      }
      this._mostrarFormEvento(d, (res.completitud && res.completitud.faltan) ? res.completitud.faltan.map(f => f.campo) : []);
    } catch (err) {
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._snackErr(err, 'No se pudo abrir la publicación');
    }
  },

  async nuevaPublicacionRecuerdo() {
    this._mostrarFormEvento({ tipo: 'recuerdo', categoria: 'Recuerdos' });
  },

  async nuevaPublicacionPrensa() {
    this._mostrarFormEvento({ tipo: 'recuerdo', categoria: 'Prensa' });
  },

  async nuevaPublicacionFinalFeliz() {
    this._mostrarFormFinalFeliz({ tipo: 'final_feliz' });
  },

  async abrirFinalFeliz(id) {
    if (!id) { this._mostrarFormFinalFeliz({ tipo: 'final_feliz' }); return; }
    this._modalCargando('Final feliz', 'Cargando el final feliz…');
    try {
      const res = await API.getWebEvento(id);
      this._mostrarFormFinalFeliz(res.data || {}, (res.completitud && res.completitud.faltan) ? res.completitud.faltan.map(f => f.campo) : []);
    } catch (err) {
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._snackErr(err, 'No se pudo abrir el final feliz');
    }
  },

  // Alta/edición de una convocatoria interna desde Voluntarios · Eventos.
  // Al editar se conservan las sesiones y los campos internos que no se
  // muestran en este formulario.
  async abrirEventoVoluntariado(id) {
    if (!id) { this._mostrarFormEventoVoluntariado(null); return; }
    // Si el evento ya está en memoria (listado o ficha abierta), el formulario
    // abre al instante. La versión y los datos frescos se piden en segundo
    // plano para no mostrar espera ni provocar conflictos de versión.
    let cache = null;
    if (typeof Dashboard !== 'undefined' && typeof Dashboard._voluntarioEventoPorId === 'function') {
      cache = Dashboard._voluntarioEventoPorId(id);
    }
    if (cache && (cache.evento || cache.event) && cache.titulo !== undefined &&
        cache.version !== undefined && cache.version !== null && cache.version !== '') {
      this._mostrarFormEventoVoluntariado(cache);
      API.getVoluntarioEvento(id).then((res) => {
        const d = res && res.data;
        if (!d) return;
        const form = document.querySelector('form[data-submit="saveEventoVoluntariado"]');
        if (!form) return;
        this._eventoVoluntariadoBase = Object.assign({}, this._eventoVoluntariadoBase || {}, d);
        const ver = document.getElementById('wev-version');
        if (ver && d.version !== undefined) ver.value = d.version;
        if (typeof Dashboard !== 'undefined' && Dashboard._voluntarioEventoActual &&
            typeof Dashboard._voluntarioEventoId === 'function' &&
            Dashboard._voluntarioEventoId(Dashboard._voluntarioEventoActual) === String(id)) {
          Dashboard._voluntarioEventoActual = Object.assign({}, Dashboard._voluntarioEventoActual, d);
        }
      }).catch(() => {});
      return;
    }
    this._modalCargando('Evento de voluntariado', 'Cargando el evento…');
    try {
      const res = await API.getVoluntarioEvento(id);
      this._mostrarFormEventoVoluntariado(res.data || null);
    } catch (err) {
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._snackErr(err, 'No se pudo abrir el evento');
    }
  },

  _mostrarFormEventoVoluntariado(d) {
    const pub = d && d.id ? d : null;
    this._eventoVoluntariadoBase = pub;
    const ev = (pub && (pub.evento || pub.event)) || {};
    const loc = ev.location || {};
    const timezone = ev.timezone || 'Europe/Madrid';
    const hoy = this._hoyEnZonaEvento(timezone);
    const inicio = String(ev.startDate || hoy).slice(0, 10);
    const fin = String(ev.endDate || '').slice(0, 10);
    const allDay = this._eventoAllDay(ev);
    const startTime = this._horaEvento(ev.startTime);
    const endTime = this._horaEvento(ev.endTime);
    const plazas = pub && pub.plazas_voluntarios !== '' && pub.plazas_voluntarios !== undefined && pub.plazas_voluntarios !== null
      ? this._esc(pub.plazas_voluntarios)
      : '';
    const estadoVol = String((pub && pub.estado_voluntariado) || 'abierto');
    const sesiones = this.sesionesEventoConId(pub || {});
    const sesionesHtml = sesiones.map((s, i) => this._sessionRowHtml(s, i)).join('');
    const html = `<form data-submit="saveEventoVoluntariado" data-borrador="0" data-sarg0="${this._esc(pub && pub.id || '')}">
      <input type="hidden" id="wev-version" value="${this._esc(pub && pub.version != null ? pub.version : '')}">
      <p class="web-form-nivel"><span>Evento interno</span> ${pub ? 'Editar convocatoria' : 'Nueva convocatoria'}</p>
      <div class="web-evento-pasos" data-evento-pasos>
        <span class="web-evento-paso is-active" data-paso-indicador="1">1. Cuándo</span>
        <span class="web-evento-paso" data-paso-indicador="2">2. Dónde y plazas</span>
        <span class="web-evento-paso" data-paso-indicador="3">3. Convocatoria</span>
      </div>
      <div data-evento-paso="1">
      <div class="form-group"><label for="wev-titulo">Título *</label><input type="text" id="wev-titulo" class="form-input" value="${this._esc(pub && pub.titulo || '')}" required autocomplete="off"></div>
      <div class="form-row">
        <div class="form-group"><label for="wev-inicio">Fecha de inicio *</label><input type="date" id="wev-inicio" class="form-input" data-evento-campo="startDate" value="${this._esc(inicio)}" required></div>
        <div class="form-group"><label for="wev-fin">Fecha de fin</label><input type="date" id="wev-fin" class="form-input" data-evento-campo="endDate" value="${this._esc(fin)}"></div>
      </div>
      <div class="web-evento-presets">
        <span class="web-evento-presets-label">Fechas rápidas:</span>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="aplicarPresetEvento" data-arg0="hoy">Hoy</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="aplicarPresetEvento" data-arg0="manana">Mañana</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="aplicarPresetEvento" data-arg0="sabado">Este sábado</button>
        <button type="button" class="btn btn-outline-green btn-sm" data-action="aplicarPresetEvento" data-arg0="mes">Próximo mes</button>
      </div>
      <div class="web-evento-tiempo">
        <div class="form-group">
          <label class="web-evento-check"><input type="checkbox" id="wev-allday" data-evento-campo="allDay" ${allDay ? 'checked' : ''}> Todo el día</label>
          <p class="web-slug-hint">Marca «Todo el día» para ocultar las horas. El fin del rango es inclusivo.</p>
        </div>
        <div class="form-row web-evento-horas" data-evento-horas ${allDay ? 'hidden' : ''}>
          <div class="form-group"><label for="wev-start-time">Hora de inicio</label><input type="time" id="wev-start-time" class="form-input" data-evento-campo="startTime" value="${this._esc(startTime)}"></div>
          <div class="form-group"><label for="wev-end-time">Hora de fin</label><input type="time" id="wev-end-time" class="form-input" data-evento-campo="endTime" value="${this._esc(endTime)}"></div>
        </div>
        <p class="web-evento-resumen" data-evento-resumen aria-live="polite"></p>
        <p class="web-evento-aviso" data-evento-aviso aria-live="polite" hidden></p>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="wev-timezone">Zona horaria</label><input type="text" id="wev-timezone" class="form-input" data-evento-campo="timezone" list="wev-timezones" value="${this._esc(timezone)}" placeholder="Europe/Madrid"><datalist id="wev-timezones"><option value="Europe/Madrid"><option value="Atlantic/Canary"><option value="Europe/London"><option value="UTC"></datalist></div>
      </div>
      <details class="detail-collapse" id="wev-sesiones">
        <summary>Sesiones (opcional)</summary>
        <div class="detail-collapse-body">
          <p class="web-slug-hint">Añade sesiones si el evento tiene varios turnos o días. El lector QR y el registro de asistencia usan la sesión elegida.</p>
          <div id="we-sessions-list" data-sessions-list>${sesionesHtml}</div>
          <button type="button" class="btn btn-outline-green btn-sm" data-action="addEventSession">Añadir sesión</button>
        </div>
      </details>
        <div class="form-actions"><button type="button" class="btn btn-primary" data-action="siguientePasoEvento" data-arg0="2">Siguiente</button></div>
      </div>
      <div data-evento-paso="2" hidden>
      <div class="form-row">
        <div class="form-group"><label for="wev-lugar">Lugar</label><input type="text" id="wev-lugar" class="form-input" value="${this._esc(loc.name || '')}" placeholder="Ej: Parque de la Amistad"></div>
        <div class="form-group"><label for="wev-plazas">Plazas de voluntariado</label><input type="number" id="wev-plazas" min="0" step="1" class="form-input" inputmode="numeric" value="${plazas}" placeholder="Sin límite"></div>
      </div>
      <div class="form-group"><label for="wev-estado-vol">Convocatoria</label><select id="wev-estado-vol" class="form-input">
        ${[['abierto', 'Abierta'], ['completo', 'Completa (avisa, no bloquea)'], ['cerrado', 'Cerrada']].map(([v, t]) => `<option value="${v}" ${estadoVol === v ? 'selected' : ''}>${t}</option>`).join('')}
      </select></div>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="anteriorPasoEvento" data-arg0="1">Atrás</button><button type="button" class="btn btn-primary" data-action="siguientePasoEvento" data-arg0="3">Siguiente</button></div>
      </div>
      <div data-evento-paso="3" hidden>
      <div class="form-group"><label for="wev-notas">Notas internas</label><textarea id="wev-notas" class="form-input" rows="3" placeholder="Ej: llevar mesas, punto de encuentro…">${this._esc((pub && pub.notas_voluntariado) || '')}</textarea></div>
      <p class="web-nota">Evento interno: se guarda en su propia hoja de voluntariado.</p>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="anteriorPasoEvento" data-arg0="2">Atrás</button><button type="button" class="btn btn-outline-green" data-action="solicitarCerrarFormModal">Cancelar</button><button type="submit" class="btn btn-primary">${pub ? 'Guardar cambios' : 'Crear evento'}</button></div>
    </form>`;
    if (typeof Dashboard !== 'undefined' && Dashboard.showFormModal) {
      Dashboard.showFormModal(pub ? 'Editar evento de voluntariado' : 'Nuevo evento de voluntariado', html);
      this._initBorradorFormulario();
      this._initResumenEvento(document.querySelector('form[data-submit="saveEventoVoluntariado"]'));
      this._mostrarPasoEvento(1);
    }
  },

  _aplicarPresetEvento(preset) {
    const fecha = this._fechaPresetEvento(preset);
    const inicio = document.getElementById('wev-inicio');
    if (!fecha || !inicio) return;
    inicio.value = fecha;
    const fin = document.getElementById('wev-fin');
    if (fin) fin.value = fecha;
    this._actualizarResumenEvento(document.querySelector('form[data-submit="saveEventoVoluntariado"]'));
  },

  _fechaPresetEvento(preset) {
    const hoy = new Date();
    const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (preset === 'hoy') return iso(hoy);
    if (preset === 'manana') { const d = new Date(hoy); d.setDate(d.getDate() + 1); return iso(d); }
    if (preset === 'sabado') {
      const d = new Date(hoy);
      const dia = d.getDay();
      const delta = (6 - dia + 7) % 7;
      d.setDate(d.getDate() + delta);
      return iso(d);
    }
    if (preset === 'mes') {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
      return iso(d);
    }
    return '';
  },

  async duplicarEventoWeb(id) {
    try {
      const res = await API.getWebEvento(id);
      const d = res && res.data ? res.data : {};
      const copia = Object.assign({}, d, {
        id: '', version: '', slug: '', titulo: (d.titulo || 'Evento') + ' (copia)'
      });
      if (d.tipo === 'voluntario_evento') {
        this._mostrarFormEventoVoluntariado(copia);
        return;
      }
      this._mostrarFormEvento(copia, []);
    } catch (err) {
      this._snackErr(err, 'No se pudo duplicar el evento');
    }
  },

  async duplicarEventoVoluntariado(id) {
    try {
      const res = await API.getVoluntarioEvento(id);
      const d = res && res.data ? res.data : {};
      this._mostrarFormEventoVoluntariado(Object.assign({}, d, {
        id: '', version: '', titulo: (d.titulo || 'Evento') + ' (copia)'
      }));
    } catch (err) {
      this._snackErr(err, 'No se pudo duplicar el evento');
    }
  },

  _mostrarPasoEvento(n) {
    const form = document.querySelector('form[data-submit="saveEventoVoluntariado"]');
    if (!form) return;
    const paso = Number(n) || 1;
    form.querySelectorAll('[data-evento-paso]').forEach((el) => {
      el.hidden = Number(el.getAttribute('data-evento-paso')) !== paso;
    });
    form.querySelectorAll('[data-paso-indicador]').forEach((el) => {
      el.classList.toggle('is-active', Number(el.getAttribute('data-paso-indicador')) === paso);
    });
  },

  _siguientePasoEvento(n) { this._mostrarPasoEvento(n); },
  _anteriorPasoEvento(n) { this._mostrarPasoEvento(n); },

  async guardarEventoVoluntariado(e, id) {
    if (e && e.preventDefault) e.preventDefault();
    const fin = (typeof Dashboard !== 'undefined' && Dashboard._guardando) ? Dashboard._guardando(e && e.target) : () => {};
    if (!fin) return;
    const txt = campoId => { const el = document.getElementById(campoId); return el ? String(el.value || '').trim() : ''; };
    const titulo = txt('wev-titulo');
    const inicio = txt('wev-inicio');
    if (!titulo) { this._snack('Falta el título', 'warning'); fin(); return; }
    if (!inicio) { this._snack('Falta la fecha de inicio', 'warning'); fin(); return; }
    const base = this._eventoVoluntariadoBase || {};
    const eventoSepa = base.evento || base.event || {};
    const allDay = !!(document.getElementById('wev-allday') || {}).checked;
    const startTime = allDay ? '' : txt('wev-start-time');
    const endTime = allDay ? '' : txt('wev-end-time');
    const timezone = txt('wev-timezone') || 'Europe/Madrid';
    const finEvento = txt('wev-fin');
    const check = this._validarEvento({ allDay, startDate: inicio, endDate: finEvento, startTime, endTime, timezone });
    if (!check.ok) {
      this._actualizarResumenEvento(document.querySelector('form[data-submit="saveEventoVoluntariado"]'));
      this._snack(check.errores[0], 'warning');
      fin();
      return;
    }
    const evento = Object.assign({}, eventoSepa, {
      allDay: allDay,
      startDate: inicio,
      endDate: finEvento,
      startTime: startTime,
      endTime: endTime,
      timezone: timezone,
      location: Object.assign({}, eventoSepa.location || {}, { name: txt('wev-lugar') }),
      sessions: this._leerSesionesEvento()
    });
    // El backend conserva el resto de la ficha (cierre, metadatos y campos
    // antiguos); aquí solo se envían los campos que edita este formulario.
    const datos = {
      id: base.id || undefined,
      version: base.version == null ? '' : base.version,
      tipo: 'voluntario_evento',
      titulo,
      event: evento,
      plazas_voluntarios: txt('wev-plazas') === '' ? '' : Number(txt('wev-plazas')),
      estado_voluntariado: txt('wev-estado-vol') || 'abierto',
      notas_voluntariado: txt('wev-notas')
    };
    try {
      const res = await API.saveVoluntarioEvento(datos);
      fin();
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._limpiarBorrador();
      this._avisarGuardado();
      const aviso = this.avisoDeploy(res, base.id ? 'Evento actualizado' : 'Evento creado');
      this._snack(aviso.texto, aviso.tipo);
      // Actualizar wev-version con la nueva versión del servidor
      const nuevaVersion = res && res.data ? res.data.version : undefined;
      if (nuevaVersion !== undefined && nuevaVersion !== null && nuevaVersion !== '') {
        const oculto = document.getElementById('wev-version');
        if (oculto) oculto.value = nuevaVersion;
      }
      if (typeof Dashboard !== 'undefined') {
        Dashboard._voluntarioEventosListaObsoleta = true;
        const hash = String((typeof location !== 'undefined' && location.hash) || '');
        if (hash.indexOf('#voluntarios') === 0) {
          const enFicha = base.id && typeof Dashboard._voluntarioEventoDetailEl === 'function' &&
            !!Dashboard._voluntarioEventoDetailEl(Dashboard._voluntarioEventoPagina, base.id);
          if (enFicha && typeof Dashboard._trasCambioEvento === 'function') await Dashboard._trasCambioEvento(base.id);
          else if (typeof Dashboard.renderVoluntarios === 'function') await Dashboard.renderVoluntarios(Dashboard._voluntariosEl(), Dashboard._voluntariosGrupo || '');
          else if (base.id && typeof Dashboard.viewVoluntarioEvento === 'function') await Dashboard.viewVoluntarioEvento(base.id);
        }
      }
    } catch (err) {
      fin();
      if (await this._resolverConflictoVersion(err, () => this.abrirEventoVoluntariado(base.id))) return;
      this._snackErr(err, 'No se pudo guardar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    }
  },

  /** Navegación por secciones dentro del formulario de publicación. */
  _webFormNavHtml(items) {
    return `<nav class="web-form-nav" aria-label="Secciones de la publicación">${(items || []).map(([id, label]) =>
      `<button type="button" class="web-form-nav-item" data-action="irCampoWeb" data-arg0="${this._esc(id)}">${this._esc(label)}</button>`).join('')}</nav>`;
  },

  /** Preferencia «Todo» por tipo de formulario de publicación. */
  _claveModoTodo(form) {
    return 'web-modo-todo:' + String((form && form.dataset && form.dataset.submit) || 'web');
  },

  /** Por defecto, una sección a la vez: el editor abre solo lo básico. */
  _leerModoTodo(form) {
    try {
      const v = (typeof localStorage !== 'undefined') ? localStorage.getItem(this._claveModoTodo(form)) : null;
      return v === null ? false : v === '1';
    } catch (e) { return false; }
  },

  /** Abre o cierra una sección. Sin `forzar`, alterna su estado actual. */
  _alternarSeccion(seccion, forzar) {
    if (!seccion) return;
    const abrir = forzar === undefined ? seccion.dataset.colapsada === '1' : !!forzar;
    if (abrir) seccion.removeAttribute('data-colapsada');
    else seccion.dataset.colapsada = '1';
    const toggle = seccion.querySelector('.pub-section-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      toggle.setAttribute('aria-label', abrir ? 'Contraer sección' : 'Expandir sección');
    }
  },

  /**
   * «Todo» abre todas las secciones; «por secciones» deja solo la activa.
   * Sin `on`, alterna y guarda la preferencia.
   */
  _modoTodo(form, on) {
    if (!form) return;
    const abrirTodo = on === undefined ? form.dataset.modoTodo !== '1' : !!on;
    form.dataset.modoTodo = abrirTodo ? '1' : '0';
    const btn = form.querySelector('[data-modo-todo-btn]');
    if (btn) {
      btn.textContent = abrirTodo ? 'Ver por secciones' : 'Ver todo';
      btn.setAttribute('aria-pressed', abrirTodo ? 'true' : 'false');
    }
    const activo = form.querySelector('.web-form-nav-item[aria-current="true"]');
    const activoId = activo && activo.dataset.arg0;
    form.querySelectorAll('.pub-section').forEach((s, i) => {
      this._alternarSeccion(s, abrirTodo || (activoId ? s.id === activoId : i === 0));
    });
    if (on === undefined) {
      try { localStorage.setItem(this._claveModoTodo(form), abrirTodo ? '1' : '0'); } catch (e) {}
    }
  },

  _claveUltimaSeccion(form) {
    if (!form || !form.dataset) return '';
    const tipo = String(form.dataset.submit || '');
    if (!tipo) return '';
    // La publicación concreta evita que el último campo de una ficha se
    // aplique a otra distinta al abrir el editor.
    const id = String(form.dataset.sarg0 || form.dataset.id || '');
    return 'web-ultima-seccion:' + tipo + (id ? ':' + id : '');
  },

  _leerUltimaSeccion(clave) {
    if (!clave) return '';
    try { return (typeof localStorage !== 'undefined' && localStorage.getItem(clave)) || ''; } catch (e) { return ''; }
  },

  _guardarUltimaSeccion(clave, id) {
    if (!clave || !id) return;
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(clave, id); } catch (e) {}
  },

  /** Marca el chip activo y lo deja visible si la barra desborda en móvil. */
  _activarNavSeccion(nav, id) {
    if (!nav || !nav.querySelectorAll) return null;
    let activo = null;
    Array.from(nav.querySelectorAll('.web-form-nav-item')).forEach(item => {
      if (item.dataset.arg0 === id) {
        item.setAttribute('aria-current', 'true');
        activo = item;
      } else {
        item.removeAttribute('aria-current');
      }
    });
    if (activo && nav.scrollWidth > nav.clientWidth && typeof activo.getBoundingClientRect === 'function') {
      const a = activo.getBoundingClientRect();
      const n = nav.getBoundingClientRect();
      if (a.left < n.left || a.right > n.right) nav.scrollLeft += a.left - n.left - 12;
    }
    // Resalta también la sección, no solo el chip de la barra.
    if (typeof document !== 'undefined' && document.getElementById) {
      const seccion = document.getElementById(id);
      if (seccion && seccion.classList && seccion.classList.contains('pub-section')) {
        const form = seccion.closest ? seccion.closest('form') : null;
        if (form && form.querySelectorAll) {
          Array.from(form.querySelectorAll('.pub-section')).forEach(s => {
            if (s !== seccion) s.removeAttribute('data-visible');
          });
        }
        seccion.dataset.visible = 'true';
      }
    }
    return activo;
  },

  /** URL de portada válida para la vista previa: http(s) o relativa. */
  _urlPortadaSegura(url) {
    const u = String(url || '').trim();
    return /^(https?:\/\/|\/|\.{1,2}\/)/i.test(u) ? u : '';
  },

  /** Cabecera de la vista previa: portada, título y extracto. */
  _cabeceraPreviewPublicacion(datos) {
    const d = datos || {};
    const titulo = String(d.titulo || '');
    const extracto = String(d.extracto || '');
    const alt = String(d.alt || titulo || 'Portada');
    // Igual que en el formulario: un enlace de archivo de Drive se pinta con
    // su thumbnail para que la vista previa no muestre una imagen rota.
    const portadaVisible = this.normalizarMediaUrl(d.portada, 'portada') || d.portada;
    const portada = this._urlPortadaSegura(portadaVisible);
    const partes = [];
    if (portada) partes.push(`<img src="${this._esc(portada)}" alt="${this._esc(alt)}" decoding="async" style="display:block;width:100%;max-height:340px;object-fit:cover;border-radius:12px;margin:0 0 18px">`);
    if (titulo) partes.push(`<h1 style="margin:0 0 10px;font-size:1.8rem;line-height:1.25;letter-spacing:-.01em">${this._esc(titulo)}</h1>`);
    if (extracto) partes.push(`<p style="margin:0 0 18px;color:#4b5563;font-size:1.05rem">${this._esc(extracto).replace(/\n/g, '<br>')}</p>`);
    return partes.length ? `<header style="margin:0 0 20px">${partes.join('')}</header>` : '';
  },

  /** Vista previa de la publicación completa en un iframe aislado, sin scripts. */
  previewPublicacion(form) {
    if (!form || typeof Dashboard === 'undefined') return;
    const editor = form.querySelector('[data-html-editor]');
    const modal = document.getElementById('pub-preview-modal');
    const iframe = document.getElementById('pub-preview-frame');
    if (!editor || !modal || !iframe) return;
    const txt = (selector) => {
      const el = form.querySelector(selector);
      return el ? String(el.value || '').trim() : '';
    };
    const seguro = Dashboard._htmlPublicacionSeguro(editor);
    const cssField = editor.querySelector('[data-css-editor]');
    const css = this._cssConAmbito(Dashboard.validarCssPublicacion(cssField || editor)?.css, 'pub-preview-html');
    const titulo = txt('input[id$="-titulo"]');
    const extracto = txt('textarea[id$="-extracto"]');
    const alt = txt('input[id$="-cover-alt"]');
    const portadaInput = txt('input[id$="-cover"]');
    const portadaImg = form.querySelector('img[id$="-portada-actual"]');
    const portada = portadaInput || (portadaImg ? portadaImg.getAttribute('src') : '') || '';
    const cuerpo = this._cabeceraPreviewPublicacion({ portada, titulo, extracto, alt }) +
      (seguro.html || '<p>Sin contenido para previsualizar.</p>');
    iframe.srcdoc = Dashboard._documentoPreviewHtml(cuerpo, css);
    const opening = modal.style.display !== 'flex';
    Dashboard._prepararModalParaAbrir(modal);
    modal.style.display = 'flex';
    Dashboard._modalPush('pub-preview-modal');
    if (opening) Dashboard._modalCaptureFocus('pub-preview-modal');
    if (opening) Dashboard._modalScrollLock(true);
    const cerrar = document.getElementById('pub-preview-close');
    if (cerrar && cerrar.focus) { try { cerrar.focus({ preventScroll: true }); } catch (e) { cerrar.focus(); } }
  },

  /** Nombre corto que se muestra en la barra de secciones. */
  _etiquetaNavSeccion(seccion) {
    if (!seccion) return 'Sección';
    if (seccion.dataset && seccion.dataset.navLabel) return seccion.dataset.navLabel;
    const titulo = seccion.querySelector ? seccion.querySelector('.pub-section-title') : null;
    let texto = String(titulo ? titulo.textContent : 'Sección').replace(/\s+/g, ' ').trim();
    texto = texto.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const reglas = [
      [/^Media extra/i, 'Media'],
      [/^Datos del evento/i, 'Evento'],
      [/^Voluntariado/i, 'Voluntariado'],
      [/^Presentación de la ficha/i, 'Presentación'],
      [/^Presentación conjunta/i, 'Conjunta'],
      [/^Ficha/i, 'Ficha'],
      [/^Miembros/i, 'Miembros'],
      [/^CTA/i, 'CTA'],
      [/^SEO/i, 'SEO']
    ];
    for (let i = 0; i < reglas.length; i++) {
      if (reglas[i][0].test(texto)) return reglas[i][1];
    }
    return texto || 'Sección';
  },

  _decorarSeccionPublicacion(seccion) {
    if (!seccion) return seccion;
    seccion.tabIndex = -1;
    if (!seccion.dataset.navLabel) seccion.dataset.navLabel = this._etiquetaNavSeccion(seccion);
    const head = seccion.querySelector('.pub-section-head');
    if (head) {
      if (!head.querySelector('.pub-section-estado')) {
        const estado = document.createElement('span');
        estado.className = 'pub-section-estado';
        estado.dataset.estado = 'opcional';
        estado.innerHTML = this._estadoHtml('opcional');
        estado.title = 'Sección opcional';
        head.appendChild(estado);
      }
      if (!head.querySelector('.pub-section-toggle')) {
        const body = seccion.querySelector('.pub-section-body');
        if (body && !body.id) body.id = seccion.id + '-cuerpo';
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'pub-section-toggle';
        toggle.setAttribute('aria-expanded', 'true');
        toggle.setAttribute('aria-label', 'Contraer sección');
        if (body && body.id) toggle.setAttribute('aria-controls', body.id);
        toggle.addEventListener('click', () => this._alternarSeccion(seccion));
        head.appendChild(toggle);
      }
    }
    return seccion;
  },

  /** Armazón común de una sección: cabecera, título, estado y cuerpo. */
  _nuevaSeccionPublicacion(id, tituloHtml, navLabel, requerido) {
    const section = document.createElement('section');
    section.className = 'pub-section';
    section.id = id;
    if (navLabel) section.dataset.navLabel = navLabel;
    if (requerido) section.dataset.required = '1';

    const head = document.createElement('div');
    head.className = 'pub-section-head';
    const h3 = document.createElement('h3');
    h3.className = 'pub-section-title';
    h3.id = id + '-titulo';
    h3.innerHTML = tituloHtml || 'Más datos';
    head.appendChild(h3);
    section.setAttribute('aria-labelledby', h3.id);
    section.appendChild(head);

    const body = document.createElement('div');
    body.className = 'pub-section-body';
    section.appendChild(body);
    this._decorarSeccionPublicacion(section);
    return section;
  },

  _crearSeccionPublicacion(nodos, id, titulo, icono, navLabel, requerido) {
    if (!nodos || !nodos.length) return null;
    const ancla = nodos[0];
    if (!ancla || !ancla.parentNode) return null;
    const section = this._nuevaSeccionPublicacion(
      id,
      (icono ? icono + ' ' : '') + this._esc(titulo),
      navLabel || titulo,
      requerido
    );
    ancla.parentNode.insertBefore(section, ancla);
    const body = section.querySelector('.pub-section-body');
    nodos.forEach(n => body.appendChild(n));
    return section;
  },

  _destinosPendientes(form) {
    const out = new Set();
    if (!form || !form.querySelectorAll) return out;
    Array.from(form.querySelectorAll('.web-pendiente-chip[data-arg0]')).forEach(el => {
      const id = String(el.dataset.arg0 || '');
      if (!id) return;
      out.add(id);
      out.add(id.replace(/-visual$/, ''));
    });
    return out;
  },

  _valorCampoPublicacion(el) {
    if (!el) return '';
    if (el.classList && el.classList.contains('web-cover-card')) {
      const input = el.querySelector('input[id$="-cover"]');
      const img = el.querySelector('img[id$="-portada-actual"]');
      return (input && String(input.value || '').trim()) || (img && img.src && !img.hidden ? img.src : '');
    }
    if (el.tagName && String(el.tagName).toUpperCase() === 'IMG') return el.src && !el.hidden ? el.src : '';
    if (el.type === 'checkbox' || el.type === 'radio') return el.checked ? '1' : '';
    if (el.isContentEditable) return String(el.textContent || '').trim();
    return String(el.value || '').trim();
  },

  _resolverCampoPendiente(id) {
    if (!id || typeof document === 'undefined' || typeof document.getElementById !== 'function') return null;
    // La portada heredada de la ficha también cuenta: si hay vista previa,
    // no se pide subir otra.
    if (/-cover$/.test(id)) {
      const img = document.getElementById(id.replace(/-cover$/, '-portada-actual'));
      if (img && img.src && !img.hidden) return img;
    }
    let el = document.getElementById(id);
    if (!el) return null;
    if (el.hidden && /-visual$/.test(id)) {
      const fuente = document.getElementById(id.slice(0, -7));
      if (fuente) return fuente;
    }
    if (el.hidden && !el.isContentEditable) {
      const visual = document.getElementById(id + '-visual');
      if (visual) return visual;
    }
    return el;
  },

  _actualizarPendientesFormulario(form) {
    if (!form || typeof form.querySelector !== 'function') return;
    const caja = form.querySelector('.web-pendientes');
    if (!caja) return;
    let faltan = 0;
    Array.from(caja.querySelectorAll('.web-pendiente-chip')).forEach(chip => {
      const el = this._resolverCampoPendiente(chip.dataset.arg0);
      const resuelto = !!this._valorCampoPublicacion(el);
      chip.hidden = resuelto;
      if (!resuelto) faltan += 1;
    });
    caja.hidden = faltan === 0;
  },

  _estadoSeccion(seccion, pendientes) {
    if (!seccion) return 'opcional';
    let requerido = seccion.dataset.required === '1';
    let tiene = false;
    let falta = false;
    const obligatorio = el => {
      if (!el) return false;
      if (el.required) return true;
      if (!el.id) return false;
      const label = seccion.querySelector('label[for="' + String(el.id).replace(/"/g, '\\"') + '"]');
      return !!(label && /\*/.test(String(label.textContent || '')));
    };
    Array.from(seccion.querySelectorAll('input,select,textarea')).forEach(el => {
      const tipo = String(el.type || '').toLowerCase();
      if (tipo === 'hidden' || tipo === 'file' || tipo === 'range' || el.hidden || el.disabled) return;
      if (tipo === 'checkbox' || tipo === 'radio') {
        if (el.checked) tiene = true;
        if (obligatorio(el) && !el.checked) falta = true;
        return;
      }
      const valor = String(el.value || '').trim();
      const requeridoCampo = obligatorio(el);
      // Un select suele ser configuración con valor por defecto: solo cuenta
      // como contenido si el campo es obligatorio.
      if (String(el.tagName || '').toUpperCase() === 'SELECT' && !requeridoCampo) return;
      if (valor) tiene = true;
      if (requeridoCampo && !valor) falta = true;
    });
    Array.from(seccion.querySelectorAll('[contenteditable="true"]')).forEach(el => {
      if (el.hidden) return;
      const valor = String(el.textContent || '').trim();
      if (valor) tiene = true;
      const label = el.id ? seccion.querySelector('label[for="' + String(el.id).replace(/"/g, '\\"') + '"]') : null;
      if (label && /\*/.test(String(label.textContent || '')) && !valor) falta = true;
    });
    Array.from(pendientes || []).forEach(id => {
      const el = this._resolverCampoPendiente(id);
      if (!el || !seccion.contains || !seccion.contains(el)) return;
      const valor = this._valorCampoPublicacion(el);
      if (valor) tiene = true;
      else falta = true;
    });
    // La portada obligatoria (eventos) no es un input required para no abrir
    // el diálogo nativo del navegador: se cuenta aquí.
    const portada = seccion.querySelector('.web-cover-card[data-required="1"]');
    if (portada && typeof portada.querySelector === 'function') {
      const input = portada.querySelector('input[id$="-cover"]');
      const img = portada.querySelector('img[id$="-portada-actual"]');
      const hay = !!(input && String(input.value || '').trim()) || !!(img && img.src && !img.hidden);
      if (hay) tiene = true;
      else falta = true;
    }
    // Una sección requerida sin ningún dato no está «pendiente»: está vacía.
    // «Pendiente» queda para una sección empezada a la que le falta algo.
    if (falta) return tiene ? 'pendiente' : 'vacia';
    if (requerido && !tiene) return 'vacia';
    if (tiene) return 'completa';
    return 'opcional';
  },

  _estadoInfo(estado) {
    const estados = {
      completa: { texto: 'Completa', icono: 'checkCircle', titulo: 'Sección completa' },
      pendiente: { texto: 'Pendiente', icono: 'alertTriangle', titulo: 'Falta un dato para publicar' },
      vacia: { texto: 'Vacía', icono: 'box', titulo: 'Sin datos todavía' },
      opcional: { texto: 'Opcional', icono: 'info', titulo: 'Sección opcional' }
    };
    return estados[estado] || estados.opcional;
  },

  _estadoHtml(estado) {
    const info = this._estadoInfo(estado);
    const icono = (typeof Icons !== 'undefined' && Icons[info.icono]) || '';
    return `<span class="pub-estado-ico" aria-hidden="true">${icono}</span>${this._esc(info.texto)}`;
  },

  _pintarEstadoSeccion(seccion, estado) {
    if (!seccion) return;
    const info = this._estadoInfo(estado);
    seccion.dataset.estado = estado;
    const badge = seccion.querySelector('.pub-section-estado');
    if (badge) {
      badge.innerHTML = this._estadoHtml(estado);
      badge.dataset.estado = estado;
      badge.title = info.titulo;
    }
    const form = seccion.closest ? seccion.closest('form') : null;
    const nav = form && form.querySelector ? form.querySelector('.web-form-nav') : null;
    if (!nav) return;
    const item = Array.from(nav.querySelectorAll('.web-form-nav-item')).find(b => b.dataset.arg0 === seccion.id);
    if (!item) return;
    item.dataset.estado = estado;
    const chipEstado = item.querySelector('.pub-nav-estado');
    if (chipEstado) {
      chipEstado.innerHTML = this._estadoHtml(estado);
      chipEstado.dataset.estado = estado;
      chipEstado.title = info.titulo;
    }
    const label = item.querySelector('.web-form-nav-label');
    const nombre = label ? label.textContent : (item.dataset.arg0 || 'Sección');
    item.title = info.titulo;
    const sufijo = estado === 'pendiente' ? ' (falta un dato)' : estado === 'vacia' ? ' (sin datos)' : '';
    item.setAttribute('aria-label', nombre + ': ' + info.texto + sufijo);
  },

  _actualizarEstadosSecciones(form) {
    if (!form || typeof form.querySelectorAll !== 'function') return;
    const pendientes = this._destinosPendientes(form);
    Array.from(form.querySelectorAll('.pub-section')).forEach(seccion => {
      this._pintarEstadoSeccion(seccion, this._estadoSeccion(seccion, pendientes));
    });
    this._actualizarPendientesFormulario(form);
  },

  _bindEstadosSecciones(form) {
    if (!form || form.dataset.pubEstadoInit === '1') return;
    form.dataset.pubEstadoInit = '1';
    const refrescar = () => this._actualizarEstadosSecciones(form);
    form.addEventListener('input', refrescar);
    form.addEventListener('change', refrescar);
  },

  /** Resalta la sección visible mientras se desplaza el cuerpo del modal. */
  _initScrollSpyPublicacion(form, nav, inicial) {
    if (!form || !nav || form.dataset.pubSpyInit === '1') return;
    form.dataset.pubSpyInit = '1';
    const secciones = Array.from(form.querySelectorAll('.pub-section'));
    if (!secciones.length) return;
    const scroller = (form.closest ? form.closest('.modal-body') : null) || (typeof window !== 'undefined' ? window : null);
    if (!scroller || !scroller.addEventListener) return;
    if (this._pubSpy && this._pubSpy.scroller && this._pubSpy.onScroll) {
      try { this._pubSpy.scroller.removeEventListener('scroll', this._pubSpy.onScroll); } catch (e) {}
    }
    let tick = false;
    this._pubSpyNavUntil = 0;
    const onScroll = () => {
      if (!form.isConnected) {
        try { scroller.removeEventListener('scroll', onScroll); } catch (e) {}
        return;
      }
      if (Date.now() < (this._pubSpyNavUntil || 0)) return;
      if (tick) return;
      tick = true;
      const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : (fn => setTimeout(fn, 16));
      raf(() => {
        tick = false;
        const visibles = secciones.filter(s => s.style.display !== 'none' && s.getClientRects && s.getClientRects().length);
        if (!visibles.length) return;
        const base = scroller === window ? 0 : scroller.getBoundingClientRect().top;
        const limite = base + 80;
        let activa = visibles[0];
        visibles.forEach(s => { if (s.getBoundingClientRect().top <= limite) activa = s; });
        if (scroller !== window) {
          const abajo = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4;
          if (abajo) activa = visibles[visibles.length - 1];
        }
        if (activa) this._activarNavSeccion(nav, activa.id);
      });
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    this._pubSpy = { scroller, onScroll };
    if (inicial !== false) {
      onScroll();
      // El modal puede estar oculto al preparar el formulario: se recalcula
      // cuando ya tiene tamaño visible.
      setTimeout(onScroll, 60);
    }
  },

  /**
   * Convierte los bloques externos del formulario en secciones visibles y
   * envuelve el contenido para que la barra de secciones quede a la izquierda
   * en escritorio. No toca los `<details>` internos (recortes, SEO avanzado).
   */
  _prepararSeccionesPublicacion(root) {
    if (!root || typeof root.querySelector !== 'function') return;
    const form = root.querySelector('form[data-submit="saveWebAnimal"], form[data-submit="saveWebEvento"], form[data-submit="guardarGrupoWeb"]');
    if (!form || form.dataset.pubSeccionesInit === '1') return;

    const hijos = Array.from(form.children || []);
    const nav = hijos.find(el => el.classList && el.classList.contains('web-form-nav'));
    const editor = hijos.find(el => el.classList && el.classList.contains('html-editor-field'));
    const avanzado = hijos.find(el => el.classList && el.classList.contains('web-avanzado-intro'));
    const coverInput = form.querySelector('input[id$="-cover"]');
    let cover = null;
    if (coverInput) {
      cover = coverInput;
      while (cover && cover.parentElement !== form) cover = cover.parentElement;
    }
    // Estas piezas fijan el orden Publicación → Contenido → Portada. Si falta
    // una, el formulario se deja intacto en vez de transformarlo a medias.
    const iEditor = hijos.indexOf(editor);
    const iCover = hijos.indexOf(cover);
    const iAvanzado = hijos.indexOf(avanzado);
    if (!nav || !editor || !cover || !avanzado) return;
    if (!(iEditor < iCover && iCover < iAvanzado)) return;

    hijos.filter(el => el.classList && el.classList.contains('detail-collapse')).forEach((bloque, i) => {
      const details = String(bloque.tagName || '').toUpperCase() === 'DETAILS';
      const cabecera = details
        ? Array.from(bloque.children || []).find(el => String(el.tagName || '').toUpperCase() === 'SUMMARY')
        : bloque.querySelector('.detail-section-title');
      const cuerpo = Array.from(bloque.children || [])
        .find(el => el.classList && el.classList.contains('detail-collapse-body'));
      if (!cuerpo) return;
      const titulo = cabecera ? cabecera.innerHTML : '';
      if (!details && cabecera) cabecera.remove();
      const section = this._nuevaSeccionPublicacion(
        bloque.id || ('pub-seccion-' + (i + 1)),
        titulo
      );
      if (bloque.dataset && bloque.dataset.pubRol) section.dataset.pubRol = bloque.dataset.pubRol;
      // La galería unificada (fotos y vídeos en una lista) se marca en el
      // <details> original; la sección nueva debe conservar la marca o el
      // editor vuelve a las tarjetas solo de fotos y oculta los vídeos.
      if (bloque.dataset && bloque.dataset.mediaUnificado === '1') section.dataset.mediaUnificado = '1';
      const body = section.querySelector('.pub-section-body');
      while (cuerpo.firstChild) body.appendChild(cuerpo.firstChild);
      if (bloque.style.display === 'none') section.style.display = 'none';
      bloque.parentNode.replaceChild(section, bloque);
    });

    // Agrupa los campos básicos, el editor y la portada en sus secciones.
    // La visibilidad (data-pub-fuera) se queda fuera de las secciones.
    const esFuera = el => !!(el && el.dataset && el.dataset.pubFuera === '1');
    const base = Array.from(form.children || []).filter(el =>
      el !== nav && !esFuera(el) && !(el.classList && el.classList.contains('pub-section'))
    );
    const iEditorBase = base.indexOf(editor);
    const iCoverBase = base.indexOf(cover);
    const iAvanzadoBase = base.indexOf(avanzado);
    const iconos = (typeof Icons !== 'undefined') ? Icons : {};
    // Lo básico va en una sola sección: título, visibilidad, descripción y
    // portada. Las fotos de la galería quedan en su propia sección.
    this._crearSeccionPublicacion(
      base.slice(0, iEditorBase).concat([editor], base.slice(iCoverBase, iAvanzadoBase)),
      'pub-seccion-publicacion', 'Básico', iconos.fileText || '', 'Básico', true
    );

    // Barra de secciones + contenido: dos columnas en escritorio, una en móvil.
    const main = document.createElement('div');
    main.className = 'pub-form-main';
    const fuera = Array.from(form.children || []).filter(esFuera);
    Array.from(form.children || []).forEach(el => { if (el !== nav && !esFuera(el)) main.appendChild(el); });
    form.appendChild(main);
    // La visibilidad queda arriba del contenido, fuera de las tarjetas de sección.
    const anclaMain = main.firstChild;
    fuera.forEach(el => main.insertBefore(el, anclaMain));

    const secciones = Array.from(main.querySelectorAll('.pub-section'));
    nav.innerHTML = '';
    secciones.forEach(seccion => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'web-form-nav-item';
      btn.dataset.action = 'irCampoWeb';
      btn.dataset.arg0 = seccion.id;
      const label = document.createElement('span');
      label.className = 'web-form-nav-label';
      label.textContent = this._etiquetaNavSeccion(seccion);
      const estado = document.createElement('span');
      estado.className = 'pub-nav-estado';
      estado.setAttribute('aria-hidden', 'true');
      btn.appendChild(label);
      btn.appendChild(estado);
      if (seccion.style.display === 'none') btn.hidden = true;
      nav.appendChild(btn);
    });
    // Las secciones muy técnicas no ocupan un chip: siguen en la página y se
    // abren desde su cabecera, pero la barra queda en lo esencial.
    const avanzadas = /^(Ficha|Presentación|CTA|Voluntariado|Archivos y datos extra)$/;
    Array.from(nav.querySelectorAll('.web-form-nav-item')).forEach(item => {
      const label = item.querySelector('.web-form-nav-label');
      if (label && avanzadas.test(String(label.textContent || '').trim())) item.hidden = true;
    });

    // Conmutador «Todo» / «Por secciones»: sin data-action para no pasar por
    // el enrutador global; el listener va directo al botón.
    const modoBtn = document.createElement('button');
    modoBtn.type = 'button';
    modoBtn.className = 'web-form-nav-item web-form-nav-modo';
    modoBtn.setAttribute('data-modo-todo-btn', '1');
    modoBtn.textContent = 'Ver todo';
    modoBtn.addEventListener('click', () => this._modoTodo(form));
    nav.appendChild(modoBtn);
    this._bindEstadosSecciones(form);
    this._actualizarEstadosSecciones(form);

    const claveUltima = this._claveUltimaSeccion(form);
    // Para quien no conoce el editor, lo predecible es empezar siempre por
    // «Publicación» (título, descripción y portada), no por la última sección.
    let ultimo = 'pub-seccion-publicacion';
    let restaurado = false;
    const items = Array.from(nav.querySelectorAll('.web-form-nav-item'));
    if (ultimo && !items.some(item => item.dataset.arg0 === ultimo)) {
      const el = (typeof document !== 'undefined' && document.getElementById) ? document.getElementById(ultimo) : null;
      const seccion = el && el.closest ? el.closest('.pub-section') : null;
      ultimo = seccion ? seccion.id : '';
    }
    const activo = ultimo ? items.find(item => item.dataset.arg0 === ultimo) : null;
    if (activo) {
      this._activarNavSeccion(nav, ultimo);
      this._guardarUltimaSeccion(claveUltima, ultimo);
      restaurado = true;
    }
    this._initScrollSpyPublicacion(form, nav, !restaurado);
    // Se aplica al final para respetar la sección restaurada o activa.
    this._modoTodo(form, this._leerModoTodo(form));
    // El editor de texto rellena su superficie después del montaje: se
    // recalcula el estado para que «Publicación» no quede en «Pendiente»
    // cuando ya hay título, descripción y portada.
    setTimeout(() => { try { this._actualizarEstadosSecciones(form); this._actualizarPendientesFormulario(form); } catch (e) {} }, 180);

    // Vista previa completa en el pie sticky: visible en móvil y tablet.
    const acciones = form.querySelector('.form-actions');
    if (acciones && !acciones.querySelector('[data-preview-publicacion]')) {
      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'btn btn-outline-green btn-sm';
      previewBtn.dataset.previewPublicacion = '1';
      previewBtn.textContent = 'Vista previa';
      previewBtn.title = 'Ver la publicación como en la web';
      previewBtn.addEventListener('click', () => this.previewPublicacion(form));
      acciones.insertBefore(previewBtn, acciones.firstChild);
    }

    form.dataset.pubSeccionesInit = '1';
  },

  /** ¿El evento se muestra como todo el día? Sin campos nuevos, los eventos
   * antiguos sin horas se consideran de día completo. */
  _eventoAllDay(ev) {
    const e = ev || {};
    if (e.allDay === true || e.allDay === 'true') return true;
    if (e.allDay === false || e.allDay === 'false') return false;
    return !(e.startTime || e.endTime);
  },

  /** Hora HH:MM válida; acepta HH:MM:SS y devuelve HH:MM. */
  _horaEvento(valor) {
    const m = String(valor === undefined || valor === null ? '' : valor).trim().match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/);
    return m ? m[1] + ':' + m[2] : '';
  },

  _zonaHorariaValida(zona) {
    const z = String(zona || '').trim();
    if (!z) return true;
    try { new Intl.DateTimeFormat('es-ES', { timeZone: z }).format(new Date()); return true; } catch (e) { return false; }
  },

  _hoyEnZonaEvento(zona) {
    const z = this._zonaHorariaValida(zona) ? (String(zona || '').trim() || 'Europe/Madrid') : 'Europe/Madrid';
    try {
      const partes = new Intl.DateTimeFormat('en-CA', { timeZone: z, year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(new Date());
      const p = {};
      partes.forEach(x => { p[x.type] = x.value; });
      if (p.year && p.month && p.day) return p.year + '-' + p.month + '-' + p.day;
    } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  },

  _fechaEventoLarga(iso) {
    const s = String(iso || '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    const d = new Date(s + 'T12:00:00');
    if (isNaN(d.getTime())) return s;
    try {
      const texto = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
      const limpio = texto.replace(/^([^,]+),\s*/, '$1 ');
      return limpio.charAt(0).toUpperCase() + limpio.slice(1);
    } catch (e) { return s; }
  },

  /** Validación pura del evento: errores bloquean; avisos no. */
  _validarEvento(ev, opts) {
    const e = ev || {};
    const horasOpcionales = !!(opts && opts.horasOpcionales);
    const errores = [];
    const avisos = [];
    const allDay = this._eventoAllDay(e);
    const inicio = String(e.startDate || '').trim().slice(0, 10);
    const fin = String(e.endDate || '').trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio)) errores.push('Indica la fecha de inicio.');
    if (fin && !/^\d{4}-\d{2}-\d{2}$/.test(fin)) errores.push('La fecha de fin no es válida.');
    if (fin && /^\d{4}-\d{2}-\d{2}$/.test(fin) && inicio && fin < inicio) {
      errores.push('La fecha de fin no puede ser anterior a la de inicio.');
    }
    if (!allDay) {
      const horaInicio = this._horaEvento(e.startTime);
      const horaFin = this._horaEvento(e.endTime);
      if (!horasOpcionales && !horaInicio) errores.push('Indica la hora de inicio.');
      if (!horasOpcionales && !horaFin) errores.push('Indica la hora de fin.');
      if (horaInicio && horaFin && horaFin <= horaInicio) {
        const mismoDia = !fin || fin === inicio;
        avisos.push(mismoDia
          ? 'La hora de fin no es posterior al inicio; el evento termina al día siguiente.'
          : 'La hora de fin no es posterior al inicio; revisa el horario del último día.');
      }
    }
    const zona = String(e.timezone || 'Europe/Madrid').trim() || 'Europe/Madrid';
    if (!this._zonaHorariaValida(zona)) errores.push('La zona horaria no es válida (ej: Europe/Madrid).');
    const hoy = this._hoyEnZonaEvento(zona);
    if (inicio && /^\d{4}-\d{2}-\d{2}$/.test(inicio) && inicio < hoy) avisos.push('La fecha de inicio ya pasó.');
    return { ok: errores.length === 0, errores, avisos };
  },

  /** Resumen legible para el formulario y las fichas. */
  _resumenEvento(ev) {
    const e = ev || {};
    const allDay = this._eventoAllDay(e);
    const inicio = this._fechaEventoLarga(e.startDate);
    const fin = this._fechaEventoLarga(e.endDate);
    if (!inicio) return 'Sin fecha';
    const rango = fin && fin !== inicio ? inicio + ' – ' + fin : inicio;
    const detalles = [];
    if (allDay) detalles.push('Todo el día');
    else {
      const hi = this._horaEvento(e.startTime);
      const hf = this._horaEvento(e.endTime);
      if (hi || hf) detalles.push((hi || '') + (hi && hf ? '–' : '') + (hf || ''));
      else detalles.push('Horario pendiente');
      if (hi && hf && hf <= hi && (!fin || fin === inicio)) detalles.push('termina al día siguiente');
    }
    const zona = String(e.timezone || 'Europe/Madrid').trim() || 'Europe/Madrid';
    if (zona !== 'Europe/Madrid') detalles.push(zona);
    const texto = [rango].concat(detalles).join(' · ');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  },

  /** Lee los campos de fecha y hora de un formulario de evento. */
  _eventoFormulario(form) {
    if (!form) return {};
    const leer = campo => {
      const el = form.querySelector('[data-evento-campo="' + campo + '"]');
      if (!el) return '';
      if (el.type === 'checkbox') return !!el.checked;
      return String(el.value || '').trim();
    };
    return {
      allDay: leer('allDay'),
      startDate: leer('startDate'),
      endDate: leer('endDate'),
      startTime: leer('startTime'),
      endTime: leer('endTime'),
      timezone: leer('timezone')
    };
  },

  _initResumenEvento(form) {
    if (!form || form.dataset.eventoResumenInit === '1') return;
    if (!form.querySelector('[data-evento-campo]')) return;
    form.dataset.eventoResumenInit = '1';
    const refrescar = () => this._actualizarResumenEvento(form);
    form.addEventListener('input', refrescar);
    form.addEventListener('change', refrescar);
    refrescar();
  },

  _actualizarResumenEvento(form) {
    if (!form) return;
    const ev = this._eventoFormulario(form);
    const allDay = this._eventoAllDay(ev);
    const horas = form.querySelector('[data-evento-horas]');
    if (horas) horas.hidden = allDay;
    const check = this._validarEvento(ev);
    const resumen = form.querySelector('[data-evento-resumen]');
    if (resumen) resumen.textContent = this._resumenEvento(ev);
    const aviso = form.querySelector('[data-evento-aviso]');
    if (!aviso) return;
    const mensajes = check.errores.length ? check.errores : check.avisos;
    if (!mensajes.length) {
      aviso.hidden = true;
      aviso.textContent = '';
      aviso.removeAttribute('data-estado');
      return;
    }
    aviso.hidden = false;
    aviso.dataset.estado = check.errores.length ? 'error' : 'aviso';
    aviso.textContent = (check.errores.length ? 'Revisa: ' : 'Aviso: ') + mensajes.join(' ');
  },

  /** Identificador estable de una sesión nueva. */
  _nuevaSesionId() {
    return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  },

  /** Sesiones del evento con `id`; si falta, usa el orden (`s1`, `s2`...). */
  sesionesEventoConId(evento) {
    const ev = evento || {};
    const lista = Array.isArray(ev.sessions) ? ev.sessions
      : (ev.evento && Array.isArray(ev.evento.sessions) ? ev.evento.sessions : []);
    return lista.map((s, i) => Object.assign({}, s || {}, {
      id: String((s && s.id) || '').trim() || ('s' + (i + 1))
    }));
  },

  /**
   * Texto de una sesión. `formato`: `completa` (ficha), `corta` (selector)
   * o `tabla` (solo el título si existe).
   */
  etiquetaSesion(sesion, formato) {
    const s = sesion || {};
    const titulo = String(s.title || '').trim();
    const iso = String(s.startDate || '').slice(0, 10);
    const corta = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso.slice(8, 10) + '/' + iso.slice(5, 7) : iso;
    const hora = [s.startTime, s.endTime].filter(Boolean).join('–');
    if (formato === 'tabla') return titulo || [corta, hora].filter(Boolean).join(' · ') || 'Sesión';
    return [titulo, formato === 'completa' ? iso : corta, hora].filter(Boolean).join(' · ') || 'Sesión';
  },

  /** ID de la sesión en curso; si no hay, la siguiente del día o la primera. */
  sesionActivaId(evento, ahora) {
    const sesiones = this.sesionesEventoConId(evento);
    if (!sesiones.length) return '';
    const d = (ahora instanceof Date && !isNaN(ahora)) ? ahora : new Date();
    const dos = (n) => String(n).padStart(2, '0');
    const hoy = d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate());
    const minutos = d.getHours() * 60 + d.getMinutes();
    const minutosDe = (hora) => {
      const m = String(hora || '').match(/^(\d{1,2}):(\d{2})/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };
    const deHoy = sesiones.filter((s) => String(s.startDate || '').slice(0, 10) === hoy);
    const enCurso = deHoy.find((s) => {
      const ini = minutosDe(s.startTime);
      const fin = minutosDe(s.endTime);
      return ini !== null && fin !== null && minutos >= ini && minutos <= fin;
    });
    if (enCurso) return enCurso.id;
    const siguiente = deHoy.find((s) => {
      const ini = minutosDe(s.startTime);
      return ini !== null && minutos < ini;
    });
    if (siguiente) return siguiente.id;
    const futura = sesiones.find((s) => String(s.startDate || '').slice(0, 10) >= hoy);
    return (futura || sesiones[0]).id;
  },

  /** Fila editable de una sesión de evento. */
  _sessionRowHtml(s, index) {
    const v = s || {};
    const fecha = String(v.startDate || '').slice(0, 10);
    const cap = (v.capacity === 0 || v.capacity) ? String(v.capacity) : '';
    const id = String(v.id || '').trim() || ('s' + ((Number(index) || 0) + 1));
    return `<div class="web-session-row" data-session-row>
      <input type="hidden" data-session="id" value="${this._esc(id)}">
      <div class="web-session-cabecera">
        <span class="web-session-etiqueta">Sesión</span>
        <button type="button" class="btn btn-danger btn-sm web-session-quitar" data-action="removeEventSession" data-pass="el">Quitar</button>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Fecha</label><input type="date" class="form-input" data-session="startDate" value="${this._esc(fecha)}"></div>
        <div class="form-group"><label>Hora inicio</label><input type="time" class="form-input" data-session="startTime" value="${this._esc(v.startTime || '')}"></div>
        <div class="form-group"><label>Hora fin</label><input type="time" class="form-input" data-session="endTime" value="${this._esc(v.endTime || '')}"></div>
        <div class="form-group"><label>Plazas</label><input type="number" min="0" step="1" class="form-input" data-session="capacity" value="${this._esc(cap)}" placeholder="Sin límite"></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label>Título</label><input type="text" class="form-input" data-session="title" value="${this._esc(v.title || '')}" placeholder="Ej: Sesión de mañana"></div>
        <div class="form-group"><label>Enlace de inscripción</label><input type="text" class="form-input" data-session="registrationUrl" value="${this._esc(v.registrationUrl || '')}" placeholder="https://…"></div>
      </div>
    </div>`;
  },

  _leerSesionesEvento() {
    const rows = document.querySelectorAll('#we-sessions-list [data-session-row]');
    const out = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const val = k => {
        const el = row.querySelector('[data-session="' + k + '"]');
        return el ? String(el.value || '').trim() : '';
      };
      const cap = val('capacity');
      const sesion = {
        id: val('id'),
        startDate: val('startDate'),
        endDate: val('startDate'),
        startTime: val('startTime'),
        endTime: val('endTime'),
        title: val('title'),
        capacity: cap === '' ? '' : Number(cap),
        registrationUrl: val('registrationUrl')
      };
      if (sesion.startDate || sesion.title || sesion.startTime) out.push(sesion);
    }
    return out;
  },

  addEventSession() {
    const list = document.getElementById('we-sessions-list');
    if (!list) return;
    const inicio = (document.getElementById('we-start') || document.getElementById('wev-inicio') || {}).value || '';
    list.insertAdjacentHTML('beforeend', this._sessionRowHtml({ startDate: inicio, id: this._nuevaSesionId() }));
    const rows = list.querySelectorAll('[data-session-row]');
    const row = rows[rows.length - 1];
    const campo = row && row.querySelector('[data-session="startDate"]');
    if (campo) campo.focus();
  },

  removeEventSession(btn) {
    const row = btn && btn.closest ? btn.closest('[data-session-row]') : null;
    if (row) row.remove();
  },

  _resumenSeoEditorialHtml(tipo, seo) {
    const s = seo || {};
    const ruta = tipo === 'evento' ? '/eventos/' : '/historias/';
    return `Se rellena solo · URL: <b>${this._esc(ruta + (s.slug || 'se-genera-al-guardar'))}</b> · Meta title: <b>${this._esc(s.metaTitle || 'el título')}</b> · Meta description: <b>${this._esc(s.metaDescription || 'se genera')}</b>`;
  },

  _datosSeoFormulario(form) {
    const tipo = (form.querySelector('#we-tipo') && form.querySelector('#we-tipo').value) === 'recuerdo' ? 'recuerdo' : 'evento';
    const val = id => { const x = form.querySelector('#' + id); return x ? String(x.value || '') : ''; };
    const auto = this.seoAutomaticoEditorial(tipo, {
      titulo: val('we-titulo'), extracto: val('we-extracto'),
      contenido_html: val('we-contenido'), event: { startDate: val('we-start') }
    });
    return { tipo, auto, val };
  },

  /** Recalcula los campos SEO que siguen en automático y resume el resultado. */
  actualizarSeoEditorialWeb(el) {
    const form = (el && el.closest ? el.closest('form[data-submit="saveWebEvento"]') : null) || document.querySelector('form[data-submit="saveWebEvento"]');
    if (!form) return;
    const ctx = this._datosSeoFormulario(form);
    const tipo = ctx.tipo;
    const auto = ctx.auto;
    const val = ctx.val;
    const campo = el && el.getAttribute ? (el.getAttribute('data-campo-seo') || '') : '';
    const flag = (id, on) => { const x = form.querySelector('#' + id); if (x) x.value = on ? '1' : '0'; };
    const reset = (id, ver) => { const b = form.querySelector('#' + id); if (b) b.hidden = !ver; };
    if (campo === 'slug') { flag('we-auto-slug', false); reset('we-reset-slug', true); form.removeAttribute('data-reset-slug'); }
    else if (campo === 'title') { flag('we-auto-title', false); reset('we-reset-title', true); }
    else if (campo === 'desc') { flag('we-auto-desc', false); reset('we-reset-desc', true); }
    const autoSlug = val('we-auto-slug') !== '0';
    const autoTitle = val('we-auto-title') !== '0';
    const autoDesc = val('we-auto-desc') !== '0';
    const yaPublicada = form.getAttribute('data-ya-publicada') === '1';
    const slugEl = form.querySelector('#we-slug');
    if (autoSlug && slugEl && !yaPublicada) slugEl.value = auto.slug;
    const titleEl = form.querySelector('#we-seo-title');
    if (autoTitle && titleEl) titleEl.value = auto.metaTitle;
    const descEl = form.querySelector('#we-seo-desc');
    if (autoDesc && descEl) descEl.value = auto.metaDescription;
    const resumen = form.querySelector('#we-seo-resumen');
    if (resumen) resumen.innerHTML = this._resumenSeoEditorialHtml(tipo, {
      slug: slugEl ? slugEl.value : auto.slug,
      metaTitle: titleEl ? titleEl.value : auto.metaTitle,
      metaDescription: descEl ? descEl.value : auto.metaDescription
    });
  },

  /** «Restablecer automático»: vuelve a calcular el campo SEO indicado. */
  restablecerSeoWeb(campo) {
    const form = document.querySelector('form[data-submit="saveWebEvento"]');
    if (!form) return;
    const auto = this._datosSeoFormulario(form).auto;
    const set = (id, v) => { const x = form.querySelector('#' + id); if (x) x.value = v; };
    if (campo === 'slug') {
      set('we-auto-slug', '1'); set('we-slug', auto.slug);
      const b = form.querySelector('#we-reset-slug'); if (b) b.hidden = true;
      form.setAttribute('data-reset-slug', '1');
    } else if (campo === 'title') {
      set('we-auto-title', '1'); set('we-seo-title', auto.metaTitle);
      const b = form.querySelector('#we-reset-title'); if (b) b.hidden = true;
    } else if (campo === 'desc') {
      set('we-auto-desc', '1'); set('we-seo-desc', auto.metaDescription);
      const b = form.querySelector('#we-reset-desc'); if (b) b.hidden = true;
    }
    this.actualizarSeoEditorialWeb(null);
    if (campo === 'slug') {
      const slugEl = form.querySelector('#we-slug');
      const tipoEl = form.querySelector('#we-tipo');
      if (slugEl) this.validarSlugInput(slugEl, form.getAttribute('data-sarg0') || '', tipoEl && tipoEl.value === 'recuerdo' ? 'recuerdo' : 'evento');
    }
  },

  _mostrarFormEvento(d, faltan) {
    this._guardarSnapshotPublicacionWeb('saveWebEvento', d && d.id, d);
    const datos = d || {};
    const tipo = this._tipoEditorial(datos.tipo) === 'recuerdo' ? 'recuerdo' : 'evento';
    const esEvento = tipo === 'evento';
    const esPrensa = !esEvento && String(datos.categoria || '').trim().toLowerCase() === 'prensa';
    const media = datos.media || {};
    const seo = datos.seo || {};
    const ev = datos.evento || datos.event || {};
    const cover = media.coverImage || {};
    const gallery = Array.isArray(media.gallery) ? media.gallery : [];
    const videos = Array.isArray(media.videos) ? media.videos : [];
    const altAuto = String(datos.titulo || '').trim();
    const auto = this.seoAutomaticoEditorial(tipo, datos);
    const autoSlug = seo.autoSlug !== undefined ? seo.autoSlug !== false : (!datos.slug || this.normalizarSlug(datos.slug) === auto.slug);
    const autoTitle = seo.autoMetaTitle !== undefined ? seo.autoMetaTitle !== false : (!seo.metaTitle || seo.metaTitle === auto.metaTitle || seo.metaTitle === datos.titulo);
    const autoDesc = seo.autoMetaDescription !== undefined ? seo.autoMetaDescription !== false : (!seo.metaDescription || seo.metaDescription === auto.metaDescription || seo.metaDescription === datos.extracto);
    const slugValor = autoSlug ? (datos.slug || auto.slug) : (datos.slug || '');
    const metaTitleValor = autoTitle ? auto.metaTitle : (seo.metaTitle || '');
    const metaDescValor = autoDesc ? auto.metaDescription : (seo.metaDescription || '');
    const yaPublicada = !!(datos.publicado_en || datos.estado_publicacion === 'publicado');
    const faltanEvento = this._faltantesFormulario(faltan, datos, { portadaObligatoria: esEvento, portada: cover.src });
    const estadoActual = datos.estado_publicacion || 'borrador';
    const estados = ['borrador', 'publicado'];
    if (['privado', 'oculto', 'retirado'].indexOf(estadoActual) !== -1) estados.push(estadoActual);
    const loc = ev.location || {};
    const org = ev.organizer || {};
    const reg = ev.registration || {};
    const sesiones = Array.isArray(ev.sessions) ? ev.sessions : [];
    const sesionesHtml = sesiones.map((s, i) => this._sessionRowHtml(s, i)).join('');
    const allDay = this._eventoAllDay(ev);
    const startTime = this._horaEvento(ev.startTime);
    const endTime = this._horaEvento(ev.endTime);
    const timezone = ev.timezone || 'Europe/Madrid';
    const hoy = this._hoyEnZonaEvento(timezone);
    this._webFichaForm = null;
    this._webEventoBase = ev;
    this._webSlugBase = datos.slug || '';
    this._webOrigen = null;
    const html = `<form data-submit="saveWebEvento" data-borrador="0" data-sarg0="${this._esc(datos.id || '')}" data-ya-publicada="${yaPublicada ? '1' : '0'}">
      <input type="hidden" id="we-version" value="${this._esc(datos.version == null ? '' : datos.version)}">
      <input type="hidden" id="we-tipo" value="${tipo}">
      <input type="hidden" id="we-auto-slug" value="${autoSlug ? '1' : '0'}">
      <input type="hidden" id="we-auto-title" value="${autoTitle ? '1' : '0'}">
      <input type="hidden" id="we-auto-desc" value="${autoDesc ? '1' : '0'}">
      ${this._webFormNavHtml([['pub-seccion-publicacion', 'Básico'], ['we-galeria-seccion', 'Galería'], ['we-seo-seccion', 'SEO'], ['we-mas-seccion', 'Avanzado']])}
      ${this._pendientesHtml(faltanEvento, 'we')}
      <div class="pub-visibilidad" data-pub-fuera="1">
        <div class="form-group"><label for="we-estado">Visibilidad *</label>
          <select id="we-estado" class="form-input">${estados.map(e => `<option value="${e}" ${estadoActual === e ? 'selected' : ''}>${this.estadoLabel(e)}</option>`).join('')}</select>
          <p class="web-slug-hint">Elige si se publica antes de rellenar el resto. Borrador: solo lo ves tú. Publicado: aparece en la web.</p>
        </div>
      </div>
      <p class="web-form-nivel"><span>Básico</span> ${esEvento ? 'Lo esencial del evento' : (esPrensa ? 'Lo esencial de la nota de prensa' : 'Lo esencial del recuerdo')}</p>
      <p class="web-intro">${esEvento ? 'Título, fecha, descripción corta y larga, portada y etiquetas.' : (esPrensa ? 'Título, fecha editorial opcional, descripción, portada y etiquetas. La nota se publicará en la sección de Prensa.' : 'Título, fecha opcional, descripción, portada y etiquetas. Como en las fichas de animales, pero sin ficha asociada: se rellena a mano.')}</p>
      <div class="form-group"><label for="we-titulo">Título *</label><input type="text" id="we-titulo" class="form-input" value="${this._esc(datos.titulo || '')}" data-input="actualizarSeoEditorialWeb"></div>
      <div class="form-group"><label for="we-categoria">Categoría pública *</label>
        <select id="we-categoria" class="form-input">
          ${this.categoriasPorTipo(tipo, datos.categoria || (esEvento ? 'Eventos' : 'Recuerdos')).map(c => `<option value="${this._esc(c)}" ${((datos.categoria || (esEvento ? 'Eventos' : 'Recuerdos')) === c) ? 'selected' : ''}>${this._esc(c)}</option>`).join('')}
        </select>
        <p class="web-slug-hint">${esEvento ? 'Los eventos aparecen en la categoría Eventos.' : 'Recuerdos para historias y recuerdos; Prensa para entrevistas y apariciones en medios. Al cambiar la categoría, la publicación aparece en la pestaña correspondiente.'}</p>
      </div>
      ${!esEvento && !esPrensa ? `<div class="form-group"><label for="we-recuerdo-evento"><input type="checkbox" id="we-recuerdo-evento" ${datos.recuerdo_tipo === 'evento' ? 'checked' : ''}> Es un recuerdo por un evento o momento que salió bien</label><p class="web-slug-hint">Desmarcado: recuerdo por fallecimiento (se muestra «Siempre en el recuerdo»). Marcado: recuerdo de un evento o momento especial (se muestra «Así lo vivimos»).</p></div>` : ''}
      ${!esEvento ? `<div class="form-group"><label for="we-fecha-publicacion">Fecha de la publicación</label><input type="date" id="we-fecha-publicacion" class="form-input" value="${this._esc(String(datos.fecha_publicacion || '').slice(0, 10))}"><p class="web-slug-hint">Opcional. Es la fecha visible en la web (por ejemplo, el día de la entrevista o del recuerdo). La fecha interna de creación se conserva.</p></div>` : ''}
      ${esEvento ? `<div class="form-row">
        <div class="form-group"><label for="we-start">Fecha de inicio *</label><input type="date" id="we-start" class="form-input" data-evento-campo="startDate" data-input="actualizarSeoEditorialWeb" value="${this._esc((ev.startDate || hoy).slice(0, 10))}"></div>
        <div class="form-group"><label for="we-end">Fecha de fin</label><input type="date" id="we-end" class="form-input" data-evento-campo="endDate" value="${this._esc((ev.endDate || '').slice(0, 10))}"></div>
      </div>
      <div class="web-evento-tiempo">
        <div class="form-group"><label class="web-evento-check"><input type="checkbox" id="we-allday" data-evento-campo="allDay" ${allDay ? 'checked' : ''}> Todo el día</label></div>
        <div class="form-row" data-evento-horas${allDay ? ' hidden' : ''}>
          <div class="form-group"><label for="we-start-time">Hora de inicio</label><input type="time" id="we-start-time" class="form-input" data-evento-campo="startTime" value="${this._esc(startTime)}"></div>
          <div class="form-group"><label for="we-end-time">Hora de fin</label><input type="time" id="we-end-time" class="form-input" data-evento-campo="endTime" value="${this._esc(endTime)}"></div>
        </div>
      </div>
      <div class="form-group"><label for="we-extracto">Descripción corta *</label><textarea id="we-extracto" class="form-input" rows="2" maxlength="160" data-input="actualizarSeoEditorialWeb" placeholder="Una o dos frases: qué es y a quién va dirigido.">${this._esc(datos.extracto || '')}</textarea><p class="web-slug-hint">Sale en las tarjetas y en la meta description. Máximo 160 caracteres.</p></div>` : ''}
      ${!esEvento ? `<div class="web-gen-datos">
        <div class="web-gen-datos-copy">
          <p class="web-gen-datos-titulo">Generar con IA</p>
          <p class="web-gen-datos-ayuda">Pide a la IA una descripción a partir de un texto de contexto que escribas tú.</p>
        </div>
        <button type="button" class="btn btn-outline-green btn-sm" id="web-generar-recuerdo-btn" data-action="generarDescripcionRecuerdoWeb">Generar descripción</button>
      </div>
      <p id="web-generar-recuerdo-estado" class="web-gen-datos-estado" role="status" aria-live="polite"></p>` : ''}
      ${this._editorHtml('we-contenido', 'Descripción *', datos.contenido_html, esEvento ? '<p>Cuenta el evento...</p>' : '<p>Cuenta el recuerdo...</p>', datos.css_publicacion)}
      ${this._portadaBasicaHtml('we', cover, datos.id, esEvento ? 'Obligatoria en eventos.' : 'Opcional pero recomendada en recuerdos.', '', '', { altAuto, requerida: esEvento })}
      ${esEvento ? `<div class="form-group"><label for="we-loc-name">Lugar principal</label><input type="text" id="we-loc-name" class="form-input" value="${this._esc(loc.name || '')}" placeholder="Ej: Parque de San Juan, Irun"></div>` : ''}
      <div class="form-group"><label for="we-tags">Etiquetas (separadas por comas)</label>
        <input type="text" id="we-tags" class="form-input" list="we-tags-sug" value="${this._esc((datos.tags || []).join(', '))}" placeholder="evento, adopción">
        <datalist id="we-tags-sug">${['evento', 'adopción', 'acogida', 'voluntariado', 'jornada', 'mercadillo', 'puertas abiertas'].map(t => `<option value="${t}"></option>`).join('')}</datalist>
        <p class="web-slug-hint">Ayudan a filtrar y a ordenar el contenido. Opcional.</p>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="we-listed"><input type="checkbox" id="we-listed" ${datos.listed !== false ? 'checked' : ''}> Visible en listados</label><p class="web-slug-hint">Si se desmarca, no aparece en su sección.</p></div>
        <div class="form-group"><label for="we-featured"><input type="checkbox" id="we-featured" ${datos.featured ? 'checked' : ''}> Destacado</label><p class="web-slug-hint">Se resalta en la web.</p></div>
      </div>
      ${this._avanzadoIntroHtml()}
      ${this._galeriaSeccionHtml('we', gallery, datos.id, [], altAuto, false, 'Fotos y vídeos', videos)}
      <details class="detail-collapse" id="we-seo-seccion">
        <summary>${Icons.search} SEO</summary>
        <div class="detail-collapse-body">
          <p class="web-nota">Se rellena solo con el título, la descripción${esEvento ? ' y la fecha' : ''}. Puedes revisarlo y cambiarlo: si escribes a mano, se respeta.</p>
          <p class="web-slug-hint" id="we-seo-resumen">${this._resumenSeoEditorialHtml(tipo, { slug: slugValor, metaTitle: metaTitleValor, metaDescription: metaDescValor })}</p>
          <div class="form-group"><label for="we-seo-title">Título SEO (meta title)</label><input type="text" id="we-seo-title" class="form-input" value="${this._esc(metaTitleValor)}" maxlength="70" data-input="actualizarSeoEditorialWeb" data-campo-seo="title"><button type="button" class="btn btn-outline-green btn-sm" data-action="restablecerSeoWeb" data-arg0="title" id="we-reset-title" ${autoTitle ? 'hidden' : ''}>Restablecer automático</button><p class="web-slug-hint">Es el texto azul que sale en Google. Se copia del título; ideal 50–60 caracteres.</p></div>
          <div class="form-group"><label for="we-slug">Dirección web (slug)</label><input type="text" id="we-slug" class="form-input" value="${this._esc(slugValor)}" data-input="actualizarSeoEditorialWeb" data-change="onWebSlugChange" data-cpass="el" data-campo-seo="slug" data-carg0="${this._esc(datos.id || '')}" data-carg1="${tipo}"><button type="button" class="btn btn-outline-green btn-sm" data-action="restablecerSeoWeb" data-arg0="slug" id="we-reset-slug" ${autoSlug ? 'hidden' : ''}>Restablecer automático</button><p id="web-slug-hint" class="web-slug-hint" role="status" aria-live="polite" aria-atomic="true">Se genera sola desde el título${esEvento ? ' y la fecha' : ''}. Si la cambias a mano, se respeta.</p>${this.historialSlugHtml(datos.slug_historial)}</div>
          <div class="form-group"><label for="we-seo-desc">Descripción SEO (meta description)</label><textarea id="we-seo-desc" class="form-input" rows="2" maxlength="160" data-input="actualizarSeoEditorialWeb" data-campo-seo="desc">${this._esc(metaDescValor)}</textarea><button type="button" class="btn btn-outline-green btn-sm" data-action="restablecerSeoWeb" data-arg0="desc" id="we-reset-desc" ${autoDesc ? 'hidden' : ''}>Restablecer automático</button><p class="web-slug-hint">Es el texto que acompaña al enlace en Google. Se copia de la descripción; ideal 140–160 caracteres.</p></div>
          <div class="form-group"><label for="we-indexable"><input type="checkbox" id="we-indexable" ${datos.indexable !== false ? 'checked' : ''}> Indexable</label><p class="web-slug-hint">Permite que Google muestre la publicación (sitemap).</p></div>
        </div>
      </details>
      <details class="detail-collapse" id="we-mas-seccion">
        <summary>Avanzado</summary>
        <div class="detail-collapse-body">
          <p class="web-nota">Opcional: logística, inscripción y botón. Nada de esto hace falta para publicar.</p>
          ${esEvento ? `<details class="detail-collapse detail-collapse-inner"><summary>Logística e inscripción</summary><div class="detail-collapse-body">
            <div class="form-row">
              <div class="form-group"><label for="we-loc-address">Dirección</label><input type="text" id="we-loc-address" class="form-input" value="${this._esc(loc.address || '')}"></div>
              <div class="form-group"><label for="we-loc-city">Ciudad</label><input type="text" id="we-loc-city" class="form-input" value="${this._esc(loc.city || '')}"></div>
              <div class="form-group"><label for="we-loc-online">URL online</label><input type="text" id="we-loc-online" class="form-input" value="${this._esc(loc.onlineUrl || '')}"></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label for="we-kind">Modalidad / tipo</label><input type="text" id="we-kind" class="form-input" value="${this._esc(ev.kind || '')}" placeholder="jornada, mercadillo, puertas abiertas"></div>
              <div class="form-group"><label for="we-org-name">Organiza</label><input type="text" id="we-org-name" class="form-input" value="${this._esc(org.name || '')}"></div>
              <div class="form-group"><label for="we-org-email">Email de contacto</label><input type="email" id="we-org-email" class="form-input" value="${this._esc(org.contactEmail || '')}"></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label for="we-org-phone">Teléfono</label><input type="text" id="we-org-phone" class="form-input" value="${this._esc(org.phone || '')}"></div>
              <div class="form-group"><label for="we-audience">Público destinatario (separado por comas)</label><input type="text" id="we-audience" class="form-input" value="${this._esc((ev.audience || []).join(', '))}"></div>
            </div>
            <div class="form-row">
              <div class="form-group"><label><input type="checkbox" id="we-reg-required" ${reg.required ? 'checked' : ''}> Requiere inscripción</label></div>
              <div class="form-group"><label for="we-reg-url">URL de inscripción</label><input type="text" id="we-reg-url" class="form-input" value="${this._esc(reg.url || '')}"></div>
              <div class="form-group"><label for="we-reg-label">Texto del botón</label><input type="text" id="we-reg-label" class="form-input" value="${this._esc(reg.label || '')}"></div>
            </div>
            <div class="form-group web-sessions" id="we-sessions"><label>Sesiones</label><div id="we-sessions-list" data-sessions-list>${sesionesHtml}</div><button type="button" class="btn btn-outline-green btn-sm" data-action="addEventSession">Añadir sesión</button></div>
            <input type="hidden" id="we-timezone" data-evento-campo="timezone" value="${this._esc(timezone)}">
          </div></details>` : ''}
          <div class="pub-extra-bloque">
            <h3 class="pub-extra-titulo">Botón de acción (CTA) <span class="web-slug-hint">(opcional)</span></h3>
            <p class="web-nota">Añade un botón al final de la publicación para apuntarse o pedir información.</p>
            <div class="form-row">
              <div class="form-group"><label for="we-cta-label">Texto del botón</label><input type="text" id="we-cta-label" class="form-input" value="${this._esc((datos.cta && datos.cta.label) || '')}"></div>
              <div class="form-group"><label for="we-cta-url">URL del botón</label><input type="text" id="we-cta-url" class="form-input" value="${this._esc((datos.cta && datos.cta.url) || '')}"></div>
              <div class="form-group"><label for="we-cta-kind">Tipo</label><select id="we-cta-kind" class="form-input"><option value="">—</option>${['adopcion', 'acogida', 'contacto', 'url'].map(k => `<option value="${k}" ${(datos.cta && datos.cta.kind) === k ? 'selected' : ''}>${k}</option>`).join('')}</select></div>
            </div>
          </div>
        </div>
      </details>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="solicitarCerrarFormModal">Cancelar</button><button type="submit" class="btn btn-primary" title="Guardar (Ctrl+S)">Guardar publicación</button></div>
    </form>`;
    const nombreFormulario = esEvento ? 'Evento web' : (esPrensa ? 'Nota de prensa' : 'Recuerdo web');
    if (typeof Dashboard !== 'undefined' && Dashboard.showFormModal) Dashboard.showFormModal(nombreFormulario + (datos.id ? '' : (esPrensa ? ' · nueva' : ' · nuevo')), html);
    this._pintarMediaFormulario('we');
    this._initBorradorFormulario();
    this._initResumenEvento(document.querySelector('form[data-submit="saveWebEvento"]'));
  },

  _mostrarFormFinalFeliz(d, faltan) {
    this._guardarSnapshotPublicacionWeb('saveWebFinalFeliz', d && d.id, d);
    const datos = d || {};
    const media = datos.media || {};
    const cover = media.coverImage || {};
    const gallery = Array.isArray(media.gallery) ? media.gallery : [];
    const videos = Array.isArray(media.videos) ? media.videos : [];
    const altAuto = String(datos.titulo || '').trim();
    const origen = datos.origen_tipo === 'animal' ? 'animal' : 'manual';
    const especieFF = this._normalizarTipoAnimal(datos.especie || '');
    const faltanFf = this._faltantesFormulario(faltan, datos, { portadaObligatoria: true, portada: cover.src, sinContenido: true });
    const html = `<form data-submit="saveWebFinalFeliz" data-borrador="0" data-sarg0="${this._esc(datos.id || '')}">
      <input type="hidden" id="we-version" value="${this._esc(datos.version == null ? '' : datos.version)}">
      <input type="hidden" id="we-origen-tipo" value="${origen}">
      <input type="hidden" id="we-origen-id" value="${this._esc(datos.origen_id || '')}">
      <p class="web-form-nivel"><span>Básico</span> Nombre y foto del animal que encontró su hogar</p>
      ${this._pendientesHtml(faltanFf, 'we')}
      <div class="form-group"><label for="we-ff-origen">Origen</label>
        <select id="we-ff-origen" class="form-input" data-change="onFinalFelizOrigenChange" data-cpass="value">
          <option value="manual" ${origen === 'manual' ? 'selected' : ''}>Subir a mano</option>
          <option value="animal" ${origen === 'animal' ? 'selected' : ''}>Animal adoptado</option>
        </select>
      </div>
      <div id="we-ff-animal-bloque" ${origen === 'animal' ? '' : 'hidden'}>
        <div class="form-group"><label for="we-ff-buscar">Buscar animal adoptado</label><input type="search" id="we-ff-buscar" class="form-input" placeholder="Nombre o especie..." data-input="filtrarAnimalesFinalFeliz" autocomplete="off"></div>
        <div id="we-ff-animales" class="web-picker-lista" aria-live="polite"><p class="web-nota">Cargando animales adoptados…</p></div>
      </div>
      <div class="form-group"><label for="we-titulo">Nombre *</label><input type="text" id="we-titulo" class="form-input" value="${this._esc(datos.titulo || '')}" data-input="actualizarPreviewFinalFeliz" placeholder="Nombre del animal"></div>
      <div class="form-group"><label for="we-ff-especie">Tipo de animal *</label>
        <select id="we-ff-especie" class="form-input" data-change="actualizarPreviewFinalFeliz" data-cpass="value" ${origen === 'animal' ? 'disabled' : ''}>
          <option value="">Selecciona una opción</option>
          ${['Perro', 'Gato', 'Otro'].map(o => `<option value="${o}" ${especieFF === o ? 'selected' : ''}>${o}</option>`).join('')}
        </select>
        <p class="web-slug-hint" id="we-ff-especie-hint">${origen === 'animal' ? 'Se toma de la ficha del animal adoptado.' : 'Se muestra en la web junto al nombre. Obligatorio para publicar.'}</p>
      </div>
      ${this._portadaBasicaHtml('we', cover, datos.id, 'Obligatoria. Foto cuadrada del final feliz.', '', '', { altAuto, requerida: true, preview: true })}
      <div class="web-ff-preview"><p class="web-nota">Vista previa cuadrada</p><img id="we-ff-preview" src="${this._esc(cover.src ? (this.normalizarMediaUrl(cover.src, 'portada') || cover.src) : '')}" alt="${this._esc(altAuto || 'Vista previa')}" decoding="async"${cover.src ? '' : ' hidden'}></div>
      <p class="web-nota">SEO básico: el nombre y el texto alternativo de la portada. Los finales felices no tienen página propia ni meta tags.</p>
      ${this._galeriaSeccionHtml('we', gallery, datos.id, [], altAuto, false, 'Fotos y vídeos', videos)}
      <p class="web-nota">Al publicar, la ficha del animal no se modifica. Si eliges un animal adoptado, la foto se copia a la carpeta de finales felices. En la web, al pulsar la portada se abre la galería con estas fotos y vídeos, en el mismo orden.</p>
      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="solicitarCerrarFormModal">Cancelar</button><button type="submit" class="btn btn-outline-green" name="accion" value="borrador">Guardar borrador</button><button type="submit" class="btn btn-primary" name="accion" value="publicado">Publicar</button></div>
    </form>`;
    if (typeof Dashboard !== 'undefined' && Dashboard.showFormModal) Dashboard.showFormModal('Final feliz' + (datos.id ? '' : ' · nuevo'), html);
    this._pintarMediaFormulario('we');
    this._initBorradorFormulario();
    if (origen === 'animal') this._cargarAnimalesFinalFeliz();
  },

  async _cargarAnimalesFinalFeliz() {
    const cont = document.getElementById('we-ff-animales');
    if (!cont) return;
    // Primero los animales ya cargados en el gestor; si no están completos,
    // la última consulta de adoptados; solo si no hay nada se pide al backend.
    const deListas = this._adoptadosDeListasCargadas();
    if (deListas) {
      this._animalesFinalFeliz = deListas;
      this._pintarAnimalesFinalFeliz();
      return;
    }
    if (Array.isArray(this._animalesFinalFeliz)) {
      this._pintarAnimalesFinalFeliz();
      return;
    }
    cont.innerHTML = '<p class="web-nota">Cargando animales adoptados…</p>';
    try {
      const res = await API.getWebAnimales({ pageSize: 500, page: 1, estado: 'adoptado' });
      this._animalesFinalFeliz = ((res && res.data) || []).filter(a => a && String(a.estado_animal || '').toLowerCase() === 'adoptado');
      this._pintarAnimalesFinalFeliz();
    } catch (err) {
      cont.innerHTML = '<p class="web-nota">No se pudieron cargar los animales adoptados.</p>';
    }
  },

  _pintarAnimalesFinalFeliz() {
    const cont = document.getElementById('we-ff-animales');
    if (!cont) return;
    const q = this._normalizarTexto((document.getElementById('we-ff-buscar') || {}).value || '').trim();
    const lista = (this._animalesFinalFeliz || []).filter(a => !q || this._normalizarTexto((a.nombre || '') + ' ' + (a.especie || '')).includes(q));
    if (!lista.length) { cont.innerHTML = '<p class="web-nota">No hay animales adoptados que coincidan.</p>'; return; }
    cont.innerHTML = lista.map(a => `<button type="button" class="web-picker-item web-ff-animal" data-action="elegirAnimalFinalFeliz" data-arg0="${this._esc(a.animal_id)}" data-arg1="${this._esc(a.nombre || '')}" data-arg2="${this._esc(a.foto || '')}" data-arg3="${this._esc(a.especie || '')}">
      ${a.foto ? `<img src="${this._esc(this._miniaturaMedia(a.foto, 160) || a.foto)}" alt="" loading="lazy" decoding="async">` : ''}
      <span><b>${this._esc(a.nombre || '—')}</b><br><small>${this._esc(a.especie || '')}</small></span></button>`).join('');
  },

  filtrarAnimalesFinalFeliz() { this._pintarAnimalesFinalFeliz(); },

  onFinalFelizOrigenChange(valor) {
    const origen = valor === 'animal' ? 'animal' : 'manual';
    const tipo = document.getElementById('we-origen-tipo');
    if (tipo) tipo.value = origen;
    const bloque = document.getElementById('we-ff-animal-bloque');
    if (bloque) bloque.hidden = origen !== 'animal';
    const especie = document.getElementById('we-ff-especie');
    if (especie) especie.disabled = origen === 'animal';
    const hint = document.getElementById('we-ff-especie-hint');
    if (hint) hint.textContent = origen === 'animal' ? 'Se toma de la ficha del animal adoptado.' : 'Se muestra en la web junto al nombre. Obligatorio para publicar.';
    if (origen !== 'animal') {
      const id = document.getElementById('we-origen-id');
      if (id) id.value = '';
    } else if (!this._animalesFinalFeliz) {
      this._cargarAnimalesFinalFeliz();
    } else {
      this._pintarAnimalesFinalFeliz();
    }
  },

  elegirAnimalFinalFeliz(animalId, nombre, foto, especie) {
    const id = document.getElementById('we-origen-id');
    if (id) id.value = String(animalId || '');
    const tipo = document.getElementById('we-origen-tipo');
    if (tipo) tipo.value = 'animal';
    const selEspecie = document.getElementById('we-ff-especie');
    if (selEspecie && especie) selEspecie.value = this._normalizarTipoAnimal(especie);
    const titulo = document.getElementById('we-titulo');
    if (titulo && nombre) titulo.value = nombre;
    const cover = document.querySelector('#we-cover');
    if (cover) cover.value = String(foto || '').trim();
    const alt = document.querySelector('#we-cover-alt');
    if (alt) alt.value = String(nombre || '').trim();
    this.actualizarPreviewFinalFeliz();
  },

  actualizarPreviewFinalFeliz() {
    const img = document.getElementById('we-ff-preview');
    if (!img) return;
    const cover = document.querySelector('#we-cover');
    const src = cover ? String(cover.value || '').trim() : '';
    const url = src ? (this.normalizarMediaUrl(src, 'portada') || src) : '';
    img.hidden = !url;
    if (url) img.src = url;
    else img.removeAttribute('src');
    const actual = document.querySelector('#we-portada-actual');
    if (actual) {
      actual.hidden = !url;
      if (url) actual.src = url;
    }
    const alt = document.querySelector('#we-cover-alt');
    const titulo = document.getElementById('we-titulo');
    if (alt && titulo && !String(alt.value || '').trim()) alt.value = String(titulo.value || '');
  },

  _leerFormFinalFeliz(estado) {
    const v = id => document.getElementById(id);
    const txt = id => (v(id) ? String(v(id).value || '').trim() : '');
    const cover = this.normalizarMediaUrl(txt('we-cover'), 'portada');
    const alt = txt('we-cover-alt') || txt('we-titulo');
    this._mediaIgnorados = 0;
    const norm = (valor, t) => {
      const url = this.normalizarMediaUrl(valor, t);
      if (!url && String(valor || '').trim()) this._mediaIgnorados += 1;
      return url;
    };
    const gallery = this.parseGaleria(v('we-galeria') ? v('we-galeria').value : '', alt)
      .map(g => Object.assign({}, g, { src: norm(g.src, 'galeria') })).filter(g => g.src);
    const videos = this.parseVideos(v('we-videos') ? v('we-videos').value : '')
      .map(vid => Object.assign({}, vid, { url: norm(vid.url, 'video') })).filter(vid => vid.url);
    const media = { coverImage: { src: cover, alt } };
    if (gallery.length) media.gallery = gallery;
    if (videos.length) media.videos = videos;
    const origenTipo = txt('we-origen-tipo') === 'animal' ? 'animal' : 'manual';
    return {
      version: txt('we-version'),
      tipo: 'final_feliz',
      estado_publicacion: estado || 'borrador',
      titulo: txt('we-titulo'),
      origen_tipo: origenTipo,
      origen_id: origenTipo === 'animal' ? txt('we-origen-id') : '',
      especie: txt('we-ff-especie'),
      media: media
    };
  },

  async guardarFinalFeliz(e, id) {
    if (e && e.preventDefault) e.preventDefault();
    const fin = (typeof Dashboard !== 'undefined' && Dashboard._guardando) ? Dashboard._guardando(e && e.target) : () => {};
    if (!fin) return;
    const form = e && e.target && typeof e.target.closest === 'function'
      ? e.target.closest('form')
      : (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('#form-body form') : null);
    if (!(await this._aplicarRecortePendienteAntesDeGuardar(form))) { fin(); return; }
    if (!id && form) id = form.getAttribute('data-sarg0') || id;
    const submitter = e && e.submitter ? e.submitter : null;
    // Sin botón explícito (Ctrl+S o Enter) se guarda como borrador, no se publica por accidente.
    const estado = submitter && submitter.value === 'publicado' ? 'publicado' : 'borrador';
    const datos = this._leerFormFinalFeliz(estado);
    if (estado === 'publicado') {
      if (!datos.titulo) { this._snack('Falta el nombre del animal', 'warning'); fin(); return; }
      if (datos.origen_tipo !== 'animal' && !datos.especie) { this._snack('Falta el tipo de animal', 'warning'); fin(); return; }
      if (!datos.media.coverImage.src) { this._snack('Añade una foto para publicar el final feliz', 'warning'); fin(); return; }
    }
    if (estado === 'publicado') {
      if (!(await this._confirmarPrevisualizacionWeb(datos, 'saveWebFinalFeliz'))) { fin(); return; }
    }
    try {
      const res = await API.saveWebEvento(Object.assign({}, id ? { id } : {}, datos));
      fin();
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._limpiarBorrador();
      this._avisarGuardado();
      const aviso = this.avisoDeploy(res, estado === 'publicado' ? 'Final feliz publicado' : 'Borrador guardado');
      this._snack(aviso.texto, aviso.tipo);
      // Actualizar we-version y data-sarg0 con la nueva versión e id del servidor
      const nuevaVersion = res && res.data ? res.data.version : undefined;
      if (nuevaVersion !== undefined && nuevaVersion !== null && nuevaVersion !== '') {
        const oculto = form ? form.querySelector('input[type="hidden"][id$="-version"]') : null;
        if (oculto) oculto.value = nuevaVersion;
      }
      const nuevoId = res && res.data ? res.data.id : undefined;
      if (nuevoId !== undefined && nuevoId !== null && nuevoId !== '') {
        form.setAttribute('data-sarg0', String(nuevoId));
      }
      await this.recargarTrasGuardado('editorial');
    } catch (err) {
      fin();
      if (await this._resolverConflictoVersion(err, () => this.abrirFinalFeliz(id))) return;
      this._snackErr(err, 'No se pudo guardar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    }
  },

  async _propagarMediaAFicha(animalId, datos, res) {
    if (!animalId || typeof API === 'undefined' || typeof API.updateAnimal !== 'function') return;
    const media = (datos && datos.media) || {};
    const cover = media.coverImage || {};
    const galeria = Array.isArray(media.gallery) ? media.gallery : [];
    const videos = Array.isArray(media.videos) ? media.videos : [];
    const documentos = Array.isArray(datos.documents) ? datos.documents : (Array.isArray(media.documents) ? media.documents : []);
    const actualiza = {};
    if (cover.src) { actualiza.portada_url = cover.src; actualiza.portada_alt = cover.alt || ''; }
    if (galeria.length) actualiza.galeria = JSON.stringify(galeria);
    if (videos.length) actualiza.videos = JSON.stringify(videos);
    if (documentos.length) actualiza.documentos_internos = JSON.stringify(documentos);
    if (!Object.keys(actualiza).length) return;
    await API.updateAnimal(animalId, actualiza);
    if (typeof Dashboard !== 'undefined' && Dashboard._byId && Array.isArray(Dashboard.animales)) {
      const a = Dashboard._byId(Dashboard.animales, animalId);
      if (a) Object.assign(a, actualiza);
    }
  },

  _leerFormEvento() {
    const v = id => document.getElementById(id);
    const txt = id => (v(id) ? String(v(id).value || '').trim() : '');
    const checked = id => !!(v(id) && v(id).checked);
    const alt = txt('we-cover-alt') || txt('we-titulo');
    const tipo = txt('we-tipo') === 'recuerdo' ? 'recuerdo' : 'evento';
    const esEvento = tipo === 'evento';
    const allDay = checked('we-allday');
    this._mediaIgnorados = 0;
    const norm = (valor, t) => {
      const url = this.normalizarMediaUrl(valor, t);
      if (!url && String(valor || '').trim()) this._mediaIgnorados += 1;
      return url;
    };
    const galeria = this.parseGaleria(v('we-galeria') ? v('we-galeria').value : '', alt)
      .map(g => Object.assign({}, g, { src: norm(g.src, 'galeria') })).filter(g => g.src);
    const videos = this.parseVideos(v('we-videos') ? v('we-videos').value : '')
      .map(vid => Object.assign({}, vid, { url: norm(vid.url, 'video') })).filter(vid => vid.url);
    const mediaOut = {
      coverImage: { src: norm(txt('we-cover'), 'portada'), alt },
      gallery: galeria,
      videos: videos
    };
    const form = document.querySelector('form[data-submit="saveWebEvento"]');
    const yaPublicada = !!(form && form.getAttribute('data-ya-publicada') === '1');
    const resetSlug = !!(form && form.getAttribute('data-reset-slug') === '1');
    const autoSlug = txt('we-auto-slug') !== '0';
    const autoTitle = txt('we-auto-title') !== '0';
    const autoDesc = txt('we-auto-desc') !== '0';
    const titulo = txt('we-titulo');
    const contenido = v('we-contenido') ? v('we-contenido').value : '';
    const extracto = esEvento ? txt('we-extracto') : '';
    const auto = this.seoAutomaticoEditorial(tipo, {
      titulo, extracto, contenido_html: contenido,
      event: { startDate: esEvento ? txt('we-start') : '' }
    });
    const slug = autoSlug
      ? ((yaPublicada && !resetSlug && this._webSlugBase) ? this._webSlugBase : auto.slug)
      : this.normalizarSlug(txt('we-slug'));
    const metaTitle = autoTitle ? auto.metaTitle : txt('we-seo-title');
    const metaDescription = autoDesc ? auto.metaDescription : txt('we-seo-desc');
    const data = {
      version: txt('we-version'),
      tipo,
      categoria: txt('we-categoria') || (esEvento ? 'Eventos' : 'Recuerdos'),
      estado_publicacion: txt('we-estado') || 'borrador',
      slug,
      titulo,
      ...(esEvento ? {} : { fecha_publicacion: txt('we-fecha-publicacion') }),
      ...(!esEvento && v('we-recuerdo-evento') ? { recuerdo_tipo: checked('we-recuerdo-evento') ? 'evento' : 'fallecimiento' } : {}),
      extracto,
      contenido_html: contenido,
      indexable: checked('we-indexable'),
      listed: checked('we-listed'),
      featured: checked('we-featured'),
      media: mediaOut,
      tags: this.parseLista(txt('we-tags')),
      cta: txt('we-cta-label') && txt('we-cta-url')
        ? Object.assign({ label: txt('we-cta-label'), url: txt('we-cta-url') }, txt('we-cta-kind') ? { kind: txt('we-cta-kind') } : {})
        : null,
      seo: {
        metaTitle,
        metaDescription,
        autoSlug,
        autoMetaTitle: autoTitle,
        autoMetaDescription: autoDesc
      },
      resetSlug
    };
    if (v('we-contenido-css')) data.css_publicacion = String(v('we-contenido-css').value || '');
    if (esEvento) {
      const baseEv = (this._webEventoBase && typeof this._webEventoBase === 'object') ? JSON.parse(JSON.stringify(this._webEventoBase)) : {};
      data.event = Object.assign({}, baseEv, {
        kind: txt('we-kind') || baseEv.kind || '',
        allDay,
        startDate: txt('we-start'),
        endDate: txt('we-end'),
        startTime: allDay ? '' : txt('we-start-time'),
        endTime: allDay ? '' : txt('we-end-time'),
        timezone: txt('we-timezone') || baseEv.timezone || 'Europe/Madrid',
        location: Object.assign({}, baseEv.location || {}, { name: txt('we-loc-name'), address: txt('we-loc-address'), city: txt('we-loc-city'), onlineUrl: txt('we-loc-online') }),
        organizer: Object.assign({}, baseEv.organizer || {}, { name: txt('we-org-name'), contactEmail: txt('we-org-email'), phone: txt('we-org-phone') }),
        audience: this.parseLista(txt('we-audience')),
        registration: Object.assign({}, baseEv.registration || {}, { required: checked('we-reg-required'), url: txt('we-reg-url'), label: txt('we-reg-label') }),
        sessions: v('we-sessions-list') ? this._leerSesionesEvento() : (baseEv.sessions || [])
      });
      data.requiere_voluntarios = false;
      data.plazas_voluntarios = '';
      data.estado_voluntariado = 'abierto';
      data.notas_voluntariado = '';
    }
    return data;
  },

  async guardarEvento(e, id) {
    if (e && e.preventDefault) e.preventDefault();
    const fin = (typeof Dashboard !== 'undefined' && Dashboard._guardando) ? Dashboard._guardando(e && e.target) : () => {};
    if (!fin) return;
    const form = e && e.target && typeof e.target.closest === 'function'
      ? e.target.closest('form')
      : (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('#form-body form') : null);
    if (!(await this._aplicarRecortePendienteAntesDeGuardar(form))) { fin(); return; }
    if (!id && form) id = form.getAttribute('data-sarg0') || id;
    const datos = this._leerFormEvento();
    const ignorados = this._mediaIgnorados;
    const esEvento = datos.tipo === 'evento';
    const publicando = datos.estado_publicacion === 'publicado';
    if (publicando && !datos.titulo) { this._snack('Falta el título', 'warning'); fin(); return; }
    if (publicando && esEvento && !String((datos.media && datos.media.coverImage && datos.media.coverImage.src) || '').trim()) {
      this._snack('Añade una portada. Es obligatoria para publicar un evento.', 'warning');
      this.irCampo('we-cover');
      const card = document.querySelector('form[data-submit="saveWebEvento"] .web-cover-card');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center' });
      fin();
      return;
    }
    if (publicando && !esEvento && !String(datos.contenido_html || '').replace(/<[^>]*>/g, '').trim()) {
      this._snack('Escribe el contenido del recuerdo antes de publicar.', 'warning');
      fin();
      return;
    }
    if (publicando && esEvento) {
      const check = this._validarEvento(datos.event, { horasOpcionales: true });
      if (!check.ok) {
        this._actualizarResumenEvento(document.querySelector('form[data-submit="saveWebEvento"]'));
        this._snack(check.errores[0], 'warning');
        fin();
        return;
      }
    }
    if (publicando) {
      if (!(await this._confirmarPrevisualizacionWeb(datos, 'saveWebEvento'))) { fin(); return; }
    }
    try {
      const res = await API.saveWebEvento({ id: id || undefined, ...datos });
      fin();
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._limpiarBorrador();
      this._avisarGuardado();
      const aviso = this.avisoDeploy(res, ignorados
        ? 'Publicación guardada; se ignoraron ' + ignorados + ' enlace(s) de carpeta de Drive'
        : 'Publicación guardada');
      this._snack(aviso.texto, aviso.tipo || (ignorados ? 'warning' : undefined));
      // Guardar desde Voluntarios · Eventos debe refrescar esa pantalla; el
      // modal vive fuera de la página y no dispara su repintado.
      if (typeof Dashboard !== 'undefined') {
        Dashboard._voluntarioEventosLista = null;
        if (String((typeof location !== 'undefined' && location.hash) || '').indexOf('#voluntarios-eventos') === 0) {
          if (id && typeof Dashboard.viewVoluntarioEvento === 'function') await Dashboard.viewVoluntarioEvento(id);
          else if (typeof Dashboard.renderVoluntarios === 'function') Dashboard.renderVoluntarios(Dashboard._voluntariosEl(), 'eventos');
        }
      }
      await this.recargarTrasGuardado('editorial');
      // Actualizar we-version y data-sarg0 con la nueva versión e id del servidor
      const nuevaVersion = res && res.data ? res.data.version : undefined;
      if (nuevaVersion !== undefined && nuevaVersion !== null && nuevaVersion !== '') {
        const oculto = form.querySelector('input[type="hidden"][id$="-version"]');
        if (oculto) oculto.value = nuevaVersion;
      }
      const nuevoId = res && res.data ? res.data.id : undefined;
      if (nuevoId !== undefined && nuevoId !== null && nuevoId !== '') {
        form.setAttribute('data-sarg0', String(nuevoId));
      }
    } catch (err) {
      fin();
      if (await this._resolverConflictoVersion(err, () => this.abrirEvento(id))) return;
      this._snackErr(err, 'No se pudo guardar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    }
  },

  // ==================== GRUPOS / CAMADAS (adopción conjunta) ====================

  /** Selector de grupos sin publicación web: crea el borrador virtual y abre el formulario. */
  async nuevaPublicacionGrupo() {
    try {
      const res = await API.getWebGrupos({ todos: '1' });
      const grupos = ((res && res.data) || []).filter(g => g && !g.publicacion_id);
      const html = this._pickerGrupoHtml(grupos);
      if (typeof Dashboard !== 'undefined' && Dashboard.showInfoModal) {
        Dashboard.showInfoModal('Publicar grupo', html);
      }
    } catch (err) {
      this._snackErr(err, 'No se pudieron cargar los grupos: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    }
  },

  _pickerGrupoHtml(grupos) {
    const lista = Array.isArray(grupos) ? grupos.filter(g => g && !g.publicacion_id) : [];
    if (!lista.length) {
      return `<p class="web-picker-vacio">No quedan grupos sin publicación web. Los grupos se crean al dar de alta animales con el mismo <b>Grupo / Camada</b>.</p>`;
    }
    return `<p class="web-nota">Solo grupos sin publicación web (${lista.length}). Los miembros y sus datos internos no se exponen: la ficha pública solo muestra el resumen permitido.</p>
      <div class="web-picker-lista">${lista.map(g => `<div class="web-picker-item">
        <div class="web-picker-datos">
          <b>${this._esc(g.nombre || '—')}</b>
          <span class="web-sub">${Number(g.miembros_count) || 0} miembro${Number(g.miembros_count) === 1 ? '' : 's'}${g.grupo_obligatorio ? ' · grupo obligatorio' : ''}${g.urgente ? ' · urgente' : ''}</span>
          <span class="web-sub">${this._esc((g.miembros_nombres || []).join(', ') || '—')}</span>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-action="abrirGrupoWeb" data-arg0="${this._esc(g.grupo_id)}">${Icons.plus} Crear</button>
      </div>`).join('')}</div>`;
  },

  async abrirGrupo(grupoId) {
    this._modalCargando('Publicación web', 'Cargando la publicación…');
    try {
      const res = await API.getWebGrupo(grupoId);
      const d = res.data || {};
      const origen = res.origen || {};
      const faltan = (res.completitud && res.completitud.faltan) ? res.completitud.faltan.map(f => f.campo) : [];
      this._mostrarFormGrupo(d, origen, faltan);
    } catch (err) {
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._snackErr(err, 'No se pudo abrir la publicación del grupo');
    }
  },

  _mostrarFormGrupo(d, origen, faltan) {
    this._guardarSnapshotPublicacionWeb('guardarGrupoWeb', d && d.id, d);
    const media = d.media || {};
    const seo = d.seo || {};
    const group = d.group || d.animal || {};
    const miembros = Array.isArray(origen.miembros) ? origen.miembros : [];
    const cover = this._coverGrupoFormulario(d, miembros);
    const respaldoGrupo = this._respaldoGrupo(miembros);
    const tituloAuto = this._tituloGrupo(miembros) || String(d.titulo || origen.nombre || '').trim();
    const slugAuto = this._slugGrupo(miembros) || this.normalizarSlug(tituloAuto);
    const fotosMiembros = this._fotosGrupo(miembros);
    const gallery = Array.isArray(media.gallery) ? media.gallery : [];
    const gallerySrcs = this._parseGaleriaTexto(this.mediaTextoGaleria(gallery)).map(g => g.src);
    const icons = Array.isArray(media.icons) ? media.icons : [];
    const videos = Array.isArray(media.videos) ? media.videos : [];
    const documents = Array.isArray(media.documents) ? media.documents : [];
    const docsTexto = documents.map(x => (x.name || '') + '|' + (x.url || '')).join('\n');
    const carpetaFicha = this._carpetaFicha('animal_grupo', d.slug);
    const cta = d.cta || {};
    const compat = group.compatibility || {};
    const adop = group.adoption || {};
    const foster = group.foster || {};
    const loc = group.location || {};
    const contacto = group.contact || {};
    const modoAuto = d.estado_publico_modo !== 'manual';
    const derivado = d.estado_publico_derivado || origen.estado_publico_derivado || 'en_adopcion';
    const categoriaAuto = this.categoriaSugerida({ estado_publico_derivado: derivado, especie: miembros.map(m => m.especie || '').join(' ') }, 'animal_grupo');
    const categoriaActual = String(d.categoria || '').trim();
    const categoriaManual = (categoriaActual && categoriaActual !== categoriaAuto) ? categoriaActual : '';
    this._webFichaForm = d.ficha || d.ficha_json || null;

    const html = `<form data-submit="guardarGrupoWeb" data-borrador="0" data-sarg0="${this._esc(d.origen_id || origen.id || '')}">
      <input type="hidden" id="wg-version" value="${this._esc(d.version == null ? '' : d.version)}">
      <p class="web-form-nivel"><span>Básico</span> Datos para publicar</p>
      ${this._webFormNavHtml([['wg-estado', 'Estado'], ['wg-titulo', 'Título'], ['wg-contenido', 'Descripción'], ['wg-cover', 'Portada'], ['wg-galeria', 'Galería'], ['wg-seo-title', 'SEO']])}
      <p class="web-nota">Ficha pública del grupo <b>${this._esc(origen.nombre || d.titulo || '')}</b> · ${Number(origen.miembros_count) || miembros.length} miembro${(Number(origen.miembros_count) || miembros.length) === 1 ? '' : 's'}. Los datos de cada animal salen de su ficha interna y aquí solo se edita la presentación conjunta.</p>
      ${this._pendientesHtml(faltan, 'wg')}
      <div class="pub-visibilidad" data-pub-fuera="1">
        <div class="form-group"><label for="wg-estado">Estado de publicación *</label>
          <select id="wg-estado" class="form-input">
            ${['borrador', 'privado', 'publicado', 'oculto'].map(e => `<option value="${e}" ${(d.estado_publicacion || 'borrador') === e ? 'selected' : ''}>${this.estadoLabel(e)}</option>`).join('')}
          </select>
          <p class="web-slug-hint">Elige si se publica antes de rellenar el resto.</p></div>
      </div>
      <div class="form-row">
        <div class="form-group"><label for="wg-slug">Slug *</label>
          <input type="text" id="wg-slug" class="form-input" value="${this._esc(d.slug || slugAuto || '')}" placeholder="${this._esc(slugAuto || 'nombre-animal-1-nombre-animal-2')}" data-change="onWebSlugChange" data-cpass="el" data-carg0="${this._esc(d.id || '')}" data-carg1="animal_grupo">
          <p id="web-slug-hint" class="web-slug-hint" role="status" aria-live="polite" aria-atomic="true">Se genera solo con los nombres de los animales del grupo.</p>${this.historialSlugHtml(d.slug_historial)}</div>
      </div>
      <div class="form-group"><label for="wg-titulo">Título público *</label><input type="text" id="wg-titulo" class="form-input" value="${this._esc(d.titulo || tituloAuto || origen.nombre || '')}" data-input="sincronizarTituloSeo" required><p class="web-slug-hint">Por defecto se unen los nombres de los animales del grupo. La meta title se copia de este título.</p></div>
      <div class="form-row">
        <div class="form-group"><label for="wg-categoria">Categoría pública</label>
          <select id="wg-categoria" class="form-input">
            <option value="" ${categoriaManual ? '' : 'selected'}>Automática · ${this._esc(categoriaAuto)}</option>
            ${this.categoriasPorTipo('animal_grupo', categoriaActual).map(c => `<option value="${this._esc(c)}" ${categoriaManual === c ? 'selected' : ''}>${this._esc(c)}</option>`).join('')}
          </select>
          <p class="web-slug-hint">Se elige sola según especie y estado de los miembros. Cámbiala solo si quieres fijar otra.</p></div>
        <div class="form-group"><label for="wg-estado-publico">Estado público *</label>
          <select id="wg-estado-publico" class="form-input">
            <option value="auto" ${modoAuto ? 'selected' : ''}>Automático · ${this._esc(this._estadoPublicoLabel(derivado))}</option>
            ${['en_adopcion', 'en_acogida', 'reservado', 'adoptado', 'cerrado'].map(e => `<option value="${e}" ${!modoAuto && (d.estado_publico_efectivo || d.estado_publico) === e ? 'selected' : ''}>${this._esc(this._estadoPublicoLabel(e))}</option>`).join('')}
          </select>
          <p class="web-slug-hint">Automático: se agrega de los estados de los miembros (todos adoptados, alguno reservado, etc.). Elige un valor para fijarlo.</p>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group"><label><input type="checkbox" id="wg-listed" ${d.listed !== false ? 'checked' : ''}> Visible en listados</label><p class="web-slug-hint">Si se desmarca, no aparece en su sección.</p></div>
        <div class="form-group"><label><input type="checkbox" id="wg-featured" ${d.featured ? 'checked' : ''}> Destacado</label><p class="web-slug-hint">Se resalta en la web.</p></div>
      </div>
      <div class="form-group"><label for="wg-extracto">Descripción corta</label><textarea id="wg-extracto" class="form-input" rows="2" maxlength="160" data-input="sincronizarDescripcionSeo" placeholder="Resumen corto para listados y buscador">${this._esc(d.extracto || '')}</textarea><p class="web-slug-hint">Sale en las tarjetas y en la meta description. Ideal: hasta 160 caracteres.</p></div>
      ${this._editorHtml('wg-contenido', 'Descripción pública *', d.contenido_html, '<p>Historia del grupo, cómo son y qué buscan...</p>', d.css_publicacion)}
      ${this._portadaBasicaHtml('wg', cover, d.id, 'si está vacía se usa la primera foto disponible de los miembros.', respaldoGrupo, 'la primera foto disponible de los miembros', { rectangular: true, ratio: true })}
      ${this._avanzadoIntroHtml()}

      <details class="detail-collapse"><summary>${Icons.fileText} Media extra (galería, vídeos, iconos)</summary>
        <div class="detail-collapse-body">
          <div class="form-group">
            <label>Fotos de las fichas de los animales del grupo</label>
            ${fotosMiembros.length
              ? `<p class="web-slug-hint">Marca las fotos que quieras llevar a la galería del grupo. Después puedes ordenarlas, recortarlas o quitarlas abajo.</p>
                 <div class="wg-fotos-miembros">${fotosMiembros.map(f => `<label class="wg-foto-miembro"><input type="checkbox" class="wg-foto-miembro-check" data-change="alternarFotoGrupoWeb" data-cpass="el" data-src="${this._esc(f.src)}" data-alt="${this._esc(f.alt || '')}" ${gallerySrcs.indexOf(f.src) !== -1 ? 'checked' : ''}><img src="${this._esc(this._miniaturaMedia(f.src, 320) || f.src)}" alt="${this._esc(f.alt || '')}" loading="lazy" decoding="async"><span>${this._esc(f.alt || 'Foto')}</span></label>`).join('')}</div>`
              : '<p class="web-nota">Los animales del grupo todavía no tienen fotos en sus fichas.</p>'}
          </div>
          <div class="form-group"><label>Galería (visual)</label><div id="wg-galeria-cards" class="web-media-cards" aria-live="polite"></div></div>
          <div class="form-group"><label for="wg-galeria">Galería (url|alt|pie por línea; alt y pie opcionales)</label><textarea id="wg-galeria" class="form-input" rows="3">${this._esc(this.mediaTextoGaleria(gallery))}</textarea></div>
          <div class="form-group"><label>Vídeos (visual)</label><div id="wg-videos-cards" class="web-media-cards" aria-live="polite"></div></div>
          <div class="form-group"><label for="wg-videos">Vídeos (título|url por línea)</label><textarea id="wg-videos" class="form-input" rows="2">${this._esc(videos.map(v => (v.title || '') + '|' + (v.url || '')).join('\n'))}</textarea></div>
          <div class="form-group"><label for="wg-iconos">Iconos (icono|etiqueta|valor por línea)</label><textarea id="wg-iconos" class="form-input" rows="2" placeholder="vacuna|Vacunado|Sí">${this._esc(icons.map(i => (i.icon || '') + '|' + (i.label || '') + '|' + (i.value || '')).join('\n'))}</textarea><p class="web-slug-hint">Claves de icono: edad, ubicacion, caracter, salud, adopcion, acogida, contacto, urgente, hogar.</p></div>
          <div class="form-group"><label for="wg-file-galeria">Subir a la galería</label><input type="file" id="wg-file-galeria" class="form-input" accept="image/*" multiple data-change="subirMediaWeb" data-cpass="el" data-carg0="galeria" data-carg1="wg" data-carg2="${this._esc(d.id || '')}"></div>
          <div class="form-row">
            <div class="form-group"><label for="wg-file-video">Subir vídeo</label><input type="file" id="wg-file-video" class="form-input" accept="video/*" data-change="subirMediaWeb" data-cpass="el" data-carg0="video" data-carg1="wg" data-carg2="${this._esc(d.id || '')}"></div>
            <div class="form-group"><label for="wg-file-doc">Subir documento</label><input type="file" id="wg-file-doc" class="form-input" accept="application/pdf,image/*,video/*" data-change="subirMediaWeb" data-cpass="el" data-carg0="documento" data-carg1="wg" data-carg2="${this._esc(d.id || '')}"></div>
          </div>
          <div class="form-group"><label>Documentos (visual)</label><div id="wg-docs-cards" class="web-media-cards" aria-live="polite"></div></div>
          <div class="form-group"><label for="wg-docs">Documentos de la ficha (nombre|url por línea)</label><textarea id="wg-docs" class="form-input" rows="2">${this._esc(docsTexto)}</textarea></div>
          <div class="web-media-lista" id="wg-media-lista" aria-live="polite"></div>
          <p class="web-nota">Los archivos se guardan en Drive, en la carpeta «${this._esc(carpetaFicha)}». Se comparten las imágenes y los vídeos (los usa la web), no la carpeta; los documentos quedan privados. Los enlaces de carpeta de Drive se ignoran: pega el enlace del archivo.${d.id ? '' : ' Guarda la publicación para poder subir archivos.'}</p>
        </div>
      </details>

      <details class="detail-collapse"><summary>${Icons.users || Icons.paw} Miembros del grupo (solo lectura)</summary>
        <div class="detail-collapse-body">
          <div class="web-heredado">
            <p class="web-heredado-titulo">Resumen público de los miembros (sale de la ficha interna)</p>
            <div class="web-heredado-grid">
              ${miembros.map(m => this._heredadoItem(m.nombre, [m.especie, m.raza, m.edad].filter(Boolean).join(' · '))).join('') || '<p class="web-sub">El grupo no tiene miembros.</p>'}
            </div>
            <p class="web-nota">Estado público derivado: <b>${this._esc(this._estadoPublicoLabel(derivado))}</b>${origen.urgente ? ' · urgente' : ''}. Los miembros se añaden o quitan desde la ficha interna de cada animal; aquí solo se publica el conjunto.</p>
          </div>
        </div>
      </details>

      <details class="detail-collapse"><summary>${Icons.paw} Presentación conjunta del grupo</summary>
        <div class="detail-collapse-body">
          <div class="form-group"><label for="wg-temperamento">Temperamento del grupo (separado por comas)</label><input type="text" id="wg-temperamento" class="form-input" value="${this._esc((group.temperament || []).join(', '))}"></div>
          <div class="form-row">
            <div class="form-group"><label for="wg-compat-perros">Compatibilidad con perros</label><input type="text" id="wg-compat-perros" class="form-input" value="${this._esc(compat.dogs || '')}"></div>
            <div class="form-group"><label for="wg-compat-gatos">Compatibilidad con gatos</label><input type="text" id="wg-compat-gatos" class="form-input" value="${this._esc(compat.cats || '')}"></div>
            <div class="form-group"><label for="wg-compat-ninos">Compatibilidad con niños</label><input type="text" id="wg-compat-ninos" class="form-input" value="${this._esc(compat.kids || '')}"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label for="wg-adop-mode">Modalidad de adopción</label><input type="text" id="wg-adop-mode" class="form-input" value="${this._esc(adop.mode || '')}" placeholder="conjunta / presencial"></div>
            <div class="form-group"><label for="wg-adop-fee">Tasa (€)</label><input type="number" id="wg-adop-fee" class="form-input" value="${this._esc(adop.feeEur == null ? '' : adop.feeEur)}" step="0.01" min="0" inputmode="decimal"></div>
          </div>
          <div class="form-group"><label for="wg-adop-req">Requisitos de adopción</label><textarea id="wg-adop-req" class="form-input" rows="2">${this._esc(adop.requirements || '')}</textarea></div>
          <div class="form-row">
            <div class="form-group"><label for="wg-foster-temp">Acogida temporal</label>
              <input type="checkbox" id="wg-foster-temp" ${foster.temporary ? 'checked' : ''}></div>
            <div class="form-group"><label for="wg-foster-dur">Duración de la acogida</label><input type="text" id="wg-foster-dur" class="form-input" value="${this._esc(foster.durationLabel || '')}" placeholder="Ej: 3 meses"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label for="wg-loc-city">Ciudad</label><input type="text" id="wg-loc-city" class="form-input" value="${this._esc(loc.city || '')}"></div>
            <div class="form-group"><label for="wg-loc-prov">Provincia</label><input type="text" id="wg-loc-prov" class="form-input" value="${this._esc(loc.province || '')}"></div>
          </div>
          <div class="form-row">
            <div class="form-group"><label for="wg-contact-email">Email de contacto</label><input type="email" id="wg-contact-email" class="form-input" value="${this._esc(contacto.email || '')}"></div>
            <div class="form-group"><label for="wg-contact-tel">Teléfono de contacto</label><input type="text" id="wg-contact-tel" class="form-input" value="${this._esc(contacto.phone || '')}"></div>
          </div>
          <div class="form-group"><label for="wg-orden">Orden editorial</label><input type="number" id="wg-orden" class="form-input" value="${Number(d.orden) || 0}"><p class="web-slug-hint">Solo se usa si la web ordena por «Orden del panel». Número menor = sale antes.</p></div>
        </div>
      </details>

      <div class="detail-collapse"><div class="detail-collapse-body">
          <h3 class="detail-section-title">${Icons.settings || Icons.fileText} Presentación de la ficha <span class="web-slug-hint">(opcional)</span></h3>
          ${this._fichaPresentacionHtml('wg-', this._webFichaForm, false)}
      </div></div>

      <div class="detail-collapse"><div class="detail-collapse-body">
          <h3 class="detail-section-title">${Icons.settings || Icons.fileText} CTA y etiquetas <span class="web-slug-hint">(opcional)</span></h3>
          <div class="form-row">
            <div class="form-group"><label for="wg-cta-label">CTA · etiqueta</label><input type="text" id="wg-cta-label" class="form-input" value="${this._esc(cta.label || '')}" placeholder="Quiero adoptar al grupo"></div>
            <div class="form-group"><label for="wg-cta-url">CTA · URL</label><input type="text" id="wg-cta-url" class="form-input" value="${this._esc(cta.url || '')}" placeholder="https://..."></div>
            <div class="form-group"><label for="wg-cta-kind">CTA · intención</label>
              <select id="wg-cta-kind" class="form-input">
                <option value="" ${cta.kind ? '' : 'selected'}>Enlace normal</option>
                ${['adopcion', 'acogida', 'contacto'].map(k => `<option value="${k}" ${cta.kind === k ? 'selected' : ''}>${k}</option>`).join('')}
              </select></div>
          </div>
          <div class="form-group"><label for="wg-tags">Etiquetas (separadas por comas)</label><input type="text" id="wg-tags" class="form-input" value="${this._esc((d.tags || []).join(', '))}" placeholder="camada, adopcion conjunta"></div>
        </div>
      </div>

      <div class="detail-collapse"><div class="detail-collapse-body">
          <h3 class="detail-section-title">${Icons.search} SEO <span class="web-slug-hint">(opcional)</span></h3>
          ${this._seoGuiaHtml(d)}
          <div class="form-group"><label for="wg-seo-title">Meta title</label><input type="text" id="wg-seo-title" class="form-input" value="${this._esc(this.seoTitle(d) || tituloAuto)}" maxlength="70" placeholder="${this._esc(tituloAuto || 'Título público')}" data-auto-texto="${this._esc(d.titulo || tituloAuto || '')}"><p class="web-slug-hint">Se copia del título del grupo. Si lo cambias a mano, se respeta. Ideal: 50–60 caracteres.</p></div>
          <div class="form-group"><label for="wg-seo-desc">Meta description</label><textarea id="wg-seo-desc" class="form-input" rows="2" maxlength="160" placeholder="${this._esc(String(d.extracto || 'Ej: Camada Luna, tres cachorros sociables que buscan familia.').slice(0, 160))}" data-auto-texto="${this._esc(d.extracto || '')}">${this._esc((String(seo.metaDescription || '').trim() || String(d.extracto || '').trim()).slice(0, 160))}</textarea><p class="web-slug-hint">Se copia de la descripción corta. Si lo cambias a mano, se respeta. Ideal: 140–160 caracteres.</p></div>
          <div class="form-group"><label><input type="checkbox" id="wg-indexable" ${d.indexable !== false ? 'checked' : ''}> Indexable (aparece en sitemap)</label></div>
        </div>
      </div>

      <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="solicitarCerrarFormModal">Cancelar</button><button type="submit" class="btn btn-primary" title="Guardar (Ctrl+S)" aria-keyshortcuts="Control+S Meta+S">Guardar publicación</button></div>
    </form>`;
    if (typeof Dashboard !== 'undefined' && Dashboard.showFormModal) Dashboard.showFormModal('Publicación web · ' + (origen.nombre || 'Grupo'), html);
    this._pintarMediaFormulario('wg');
    this._initBorradorFormulario();
  },

  _leerFormGrupo() {
    const v = id => document.getElementById(id);
    const txt = id => (v(id) ? String(v(id).value || '').trim() : '');
    const checked = id => !!(v(id) && v(id).checked);
    const alt = txt('wg-cover-alt') || txt('wg-titulo');
    this._mediaIgnorados = 0;
    const norm = (valor, tipo) => {
      const url = this.normalizarMediaUrl(valor, tipo);
      if (!url && String(valor || '').trim()) this._mediaIgnorados += 1;
      return url;
    };
    const galeria = this.parseGaleria(v('wg-galeria') ? v('wg-galeria').value : '', alt)
      .map(g => Object.assign({}, g, { src: norm(g.src, 'galeria') })).filter(g => g.src);
    const videos = this.parseVideos(v('wg-videos') ? v('wg-videos').value : '')
      .map(vid => Object.assign({}, vid, { url: norm(vid.url, 'video') })).filter(vid => vid.url);
    const documentos = this.parseDocumentos(v('wg-docs') ? v('wg-docs').value : '')
      .map(doc => Object.assign({}, doc, { url: norm(doc.url, 'documento') })).filter(doc => doc.url);
    const focoX = v('wg-cover-focus-x');
    const focoY = v('wg-cover-focus-y');
    let foco = null;
    if (focoX && focoY) {
      const fx = Number(focoX.value); const fy = Number(focoY.value);
      if (isFinite(fx) && isFinite(fy)) foco = { x: Math.max(0, Math.min(100, Math.round(fx))), y: Math.max(0, Math.min(100, Math.round(fy))) };
    }
    const coverOut = { src: norm(txt('wg-cover'), 'portada'), alt };
    if (foco) coverOut.focus = foco;
    const data = {
      version: txt('wg-version'),
      estado_publicacion: txt('wg-estado') || 'borrador',
      slug: this.normalizarSlug(txt('wg-slug') || txt('wg-titulo')),
      titulo: txt('wg-titulo'),
      categoria: txt('wg-categoria'),
      estado_publico: txt('wg-estado-publico') === 'auto' ? '' : txt('wg-estado-publico'),
      estado_publico_modo: txt('wg-estado-publico') === 'auto' ? 'auto' : 'manual',
      extracto: txt('wg-extracto'),
      contenido_html: v('wg-contenido') ? v('wg-contenido').value : '',
      css_publicacion: v('wg-contenido-css') ? String(v('wg-contenido-css').value || '') : '',
      indexable: checked('wg-indexable'),
      listed: checked('wg-listed'),
      featured: checked('wg-featured'),
      orden: Number(txt('wg-orden')) || 0,
      media: {
        coverImage: coverOut,
        gallery: galeria,
        videos: videos,
        icons: this.parseIconos(v('wg-iconos') ? v('wg-iconos').value : '')
      },
      documents: documentos,
      tags: this.parseLista(txt('wg-tags')),
      cta: txt('wg-cta-label') && txt('wg-cta-url')
        ? Object.assign({ label: txt('wg-cta-label'), url: txt('wg-cta-url') }, txt('wg-cta-kind') ? { kind: txt('wg-cta-kind') } : {})
        : null,
      seo: {
        metaTitle: txt('wg-seo-title'),
        metaDescription: txt('wg-seo-desc')
      },
      animal: {
        temperament: this.parseLista(txt('wg-temperamento')),
        compatibility: { dogs: txt('wg-compat-perros'), cats: txt('wg-compat-gatos'), kids: txt('wg-compat-ninos') },
        adoption: { mode: txt('wg-adop-mode'), feeEur: txt('wg-adop-fee'), requirements: txt('wg-adop-req') },
        foster: { temporary: checked('wg-foster-temp'), durationLabel: txt('wg-foster-dur') },
        location: { city: txt('wg-loc-city'), province: txt('wg-loc-prov') },
        contact: { email: txt('wg-contact-email'), phone: txt('wg-contact-tel') }
      }
    };
    const ficha = this._leerFichaPresentacion('wg-');
    if (ficha) data.ficha = ficha;
    return data;
  },

  async guardarGrupo(e, grupoId) {
    if (e && e.preventDefault) e.preventDefault();
    const fin = (typeof Dashboard !== 'undefined' && Dashboard._guardando) ? Dashboard._guardando(e && e.target) : () => {};
    if (!fin) return;
    const form = e && e.target && typeof e.target.closest === 'function'
      ? e.target.closest('form')
      : (typeof document !== 'undefined' && typeof document.querySelector === 'function' ? document.querySelector('#form-body form') : null);
    if (!(await this._aplicarRecortePendienteAntesDeGuardar(form))) { fin(); return; }
    if (!grupoId && form) grupoId = form.getAttribute('data-sarg0') || grupoId;
    const datos = this._leerFormGrupo();
    const ignorados = this._mediaIgnorados;
    if (!datos.titulo) { this._snack('Falta el título público del grupo', 'warning'); fin(); return; }
    if (!grupoId) { this._snack('Falta el grupo a publicar', 'warning'); fin(); return; }
    if (datos.estado_publicacion === 'publicado') {
      if (!(await this._confirmarPrevisualizacionWeb(datos, 'guardarGrupoWeb'))) { fin(); return; }
    }
    try {
      const res = await API.saveWebGrupo({ grupo_id: grupoId, ...datos });
      fin();
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) Dashboard.closeFormModal();
      this._limpiarBorrador();
      this._avisarGuardado();
      this._recordarSlugWeb(datos.slug);
      const aviso = this.avisoDeploy(res, ignorados
        ? 'Publicación del grupo guardada; se ignoraron ' + ignorados + ' enlace(s) de carpeta de Drive'
        : 'Publicación del grupo guardada');
      this._snack(aviso.texto, aviso.tipo || (ignorados ? 'warning' : undefined));
      await this.recargarTrasGuardado('grupo');
    } catch (err) {
      fin();
      if (await this._resolverConflictoVersion(err, () => this.abrirGrupo(grupoId))) return;
      this._snackErr(err, 'No se pudo guardar el grupo: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    }
  },

  async previewGrupo(grupoId) {
    try {
      const res = await API.previewWebGrupo(grupoId);
      this._ultimoPreview = res.data || null;
      const json = JSON.stringify(this._ultimoPreview, null, 2);
      const titulo = (this._ultimoPreview && this._ultimoPreview.title) || 'Grupo';
      const html = `<p class="web-nota">Este es el objeto <code>Publicacion</code> que entregará <code>/api/publicaciones/:slug</code> para el grupo.</p>
        <pre class="web-preview-json">${this._esc(json)}</pre>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="copiarPreviewWeb">Copiar JSON</button><button type="button" class="btn btn-primary" data-action="closeInfoModal">Cerrar</button></div>`;
      if (typeof Dashboard !== 'undefined' && Dashboard.showInfoModal) Dashboard.showInfoModal('Previsualización · ' + titulo, html);
    } catch (err) {
      this._snackErr(err, 'No se pudo generar la previsualización del grupo');
    }
  },

  async _cambiarEstadoGrupo(grupoId, estado) {
    const fila = (this.grupos || []).find(g => String(g.grupo_id) === String(grupoId));
    if (!fila || !fila.publicacion_id) {
      this._snack('Configura primero la publicación web del grupo', 'warning');
      return this.abrirGrupo(grupoId);
    }
    if (estado === 'publicado') {
      if (fila.conflicto_individual_publicado) {
        this._snack('No se puede publicar el grupo: hay publicaciones individuales publicadas de sus miembros. Ocúltalas o retíralas primero.', 'warning');
        return;
      }
      const faltan = this._faltantesPublicacion(fila);
      if (faltan.length) {
        this._snack('Antes de publicar falta: ' + faltan.join(', '), 'warning');
        return this.abrirGrupo(grupoId);
      }
    }
    return this._aplicarEstado('grupo', grupoId, estado, fila.nombre);
  },

  publicarGrupo(grupoId) { return this._cambiarEstadoGrupo(grupoId, 'publicado'); },
  ocultarGrupo(grupoId) { return this._cambiarEstadoGrupo(grupoId, 'oculto'); },

  async retirarGrupo(grupoId, nombre) {
    const nombreTxt = nombre || 'este grupo';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Retirar la publicación web de ${nombreTxt}? Dejará de estar disponible y su enlace responderá como retirado (410); el slug no se podrá reutilizar.`,
        'Retirar',
        'Retirar'
      );
      if (!ok) return;
    }
    const clave = 'grupo-retirar:' + String(grupoId || '');
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.retirarWebGrupo(grupoId);
      const aviso = this.avisoDeploy(res, 'Publicación del grupo retirada (410)');
      this._snack(aviso.texto, aviso.tipo);
      await this.recargarTrasGuardado('grupo');
    } catch (err) {
      this._snackErr(err, 'No se pudo retirar el grupo: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async restaurarGrupo(grupoId, nombre) {
    const nombreTxt = nombre || 'este grupo';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Restaurar la publicación de ${nombreTxt}? Volverá a borrador (no publicada) manteniendo su slug.`,
        'Restaurar',
        'Restaurar'
      );
      if (!ok) return;
    }
    const clave = 'grupo-restaurar:' + String(grupoId || '');
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.restaurarWebGrupo(grupoId);
      const aviso = this.avisoDeploy(res, 'Publicación del grupo restaurada a borrador');
      this._snack(aviso.texto, aviso.tipo);
      await this.recargarTrasGuardado('grupo');
    } catch (err) {
      this._snackErr(err, 'No se pudo restaurar el grupo: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async eliminarGrupo(grupoId, nombre) {
    const nombreTxt = nombre || 'este grupo';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Eliminar la publicación web (borrador/configuración) de ${nombreTxt}? Se borra solo en Publicaciones web; los animales y sus fichas se mantienen.`,
        'Eliminar',
        'Eliminar borrador'
      );
      if (!ok) return;
    }
    const clave = 'grupo-eliminar:' + String(grupoId || '');
    if (this._webOcupado(clave)) return;
    try {
      await API.deleteWebGrupo(grupoId);
      this._snack('Publicación web del grupo eliminada (los animales no se han modificado)');
      await this.recargarTrasGuardado('grupo');
    } catch (err) {
      this._snackErr(err, 'No se pudo eliminar el grupo: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  // ==================== ESTADO / PREVIEW / SLUG ====================

  /**
   * Aviso de una acción a partir de `data.deploy` del backend. Si el disparo
   * del deploy falló, el gestor lo dice en vez de fingir que la web ya se está
   * actualizando. Sin `data.deploy` (backend antiguo) deja el texto base.
   */
  avisoDeploy(res, base) {
    const texto = String(base || '');
    const d = (res && res.data && res.data.deploy) || null;
    if (!d) return { texto, tipo: undefined };
    if (d.ok === false) {
      const motivo = d.error || (d.codigo ? 'GitHub respondió ' + d.codigo : 'sin detalle');
      this._registrarFalloDeployWeb(d, 'publicar');
      return {
        texto: texto + ', pero el deploy automático no se ha lanzado (' + motivo + '). La web sigue con la versión anterior: relánzalo desde GitHub Actions.',
        tipo: 'warning'
      };
    }
    this._limpiarFalloDeployWeb();
    if (d.disparado === false) {
      return { texto: texto + '. Ya hay un despliegue en marcha: la página SEO se actualizará en 2–3 min', tipo: undefined };
    }
    return { texto: texto + '. Regenerando la página SEO (2–3 min)', tipo: undefined };
  },

  /** Anti-doble-toque para acciones del gestor web: una clave en vuelo bloquea repeticiones. */
  _webOcupado(clave) {
    if (!this._guardando) this._guardando = {};
    if (this._guardando[clave]) return true;
    this._guardando[clave] = true;
    return false;
  },
  _webLibre(clave) { if (this._guardando) delete this._guardando[clave]; },

  /** Republica una publicación de animal ya publicada: renueva la fecha y lanza el deploy. */
  async republicarAnimal(animalId) {
    const fila = (this.animales || []).find(x => String(x.animal_id) === String(animalId));
    if (!fila || !fila.publicacion_id) {
      this._snack('Configura primero la publicación web de este animal', 'warning');
      return this.abrirAnimal(animalId);
    }
    if (String(fila.estado_publicacion || '') !== 'publicado') {
      return this.cambiarEstado('animal', animalId, 'publicado');
    }
    const clave = 'republicar:' + String(animalId);
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.setWebAnimalEstado(animalId, 'publicado', { sinCarga: true });
      if (typeof Dashboard !== 'undefined' && Dashboard.closeFormModal) {
        try { Dashboard.closeFormModal(); } catch (e) {}
      }
      const aviso = this.avisoDeploy(res, 'Publicación republicada');
      this._snack(aviso.texto, aviso.tipo);
      this._avisarGuardado();
      await this.recargarTrasGuardado('animal');
    } catch (err) {
      this._snackErr(err, 'No se pudo republicar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async cambiarEstado(tipo, identificador, estado) {
    const esAnimal = tipo === 'animal';
    const fila = (esAnimal ? this.animales : this.eventos).find(x => String(esAnimal ? x.animal_id : x.id) === String(identificador));
    if (!fila) { this._snack('Publicación no encontrada. Recarga la lista.', 'warning'); return; }
    if (esAnimal && !fila.publicacion_id) {
      this._snack('Configura primero la publicación web de este animal', 'warning');
      return this.abrirAnimal(identificador);
    }
    if (estado === 'publicado') {
      const faltan = this._faltantesPublicacion(fila);
      if (faltan.length) {
        this._snack('Antes de publicar falta: ' + faltan.join(', '), 'warning');
        if (esAnimal) return this.abrirAnimal(identificador);
        return fila.tipo === 'final_feliz' ? this.abrirFinalFeliz(identificador) : this.abrirEvento(identificador);
      }
    }
    return this._aplicarEstado(tipo, identificador, estado, esAnimal ? fila.nombre : fila.titulo);
  },

  /**
   * Acción optimista por fila: el estado se pinta antes de la respuesta y se
   * revierte si el backend falla. El POST va sin overlay global y el éxito deja
   * un «Deshacer» temporal que vuelve al estado anterior (también optimista).
   */
  async _aplicarEstado(tipo, id, estado, etiqueta) {
    const clave = tipo + ':' + String(id);
    if (this._webOcupado(clave)) return;
    const lista = tipo === 'animal' ? this.animales : (tipo === 'grupo' ? this.grupos : this.eventos);
    const campo = tipo === 'animal' ? 'animal_id' : (tipo === 'grupo' ? 'grupo_id' : 'id');
    const fila = (lista || []).find(x => String(x[campo]) === String(id));
    const anterior = fila ? (fila.estado_publicacion || 'borrador') : '';
    const api = tipo === 'animal' ? API.setWebAnimalEstado : (tipo === 'grupo' ? API.setWebGrupoEstado : API.setWebEventoEstado);
    if (!fila || anterior === estado) { this._webLibre(clave); return; }
    fila.estado_publicacion = estado;
    this._renderPantalla();
    try {
      const res = await api.call(API, id, estado, { sinCarga: true });
      const base = estado === 'publicado' ? 'Publicado en la web' : (estado === 'retirado' ? 'Publicación retirada' : (estado === 'privado' ? 'Publicación marcada como privada' : 'Publicación ocultada'));
      this._mostrarUndo(this.avisoDeploy(res, base).texto, () => this._aplicarEstado(tipo, id, anterior, etiqueta));
      this._avisarGuardado();
      if (tipo === 'grupo') this._invalidarCandidatos();
      this._refrescarResumen();
    } catch (err) {
      fila.estado_publicacion = anterior;
      this._snackErr(err, 'No se pudo cambiar el estado: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
      this._renderPantalla();
    }
  },

  /** Aviso flotante con acción (fuera de #page-web-publicaciones: el panel usa transform). */
  _mostrarUndo(texto, accion) {
    this._cerrarUndo();
    let el = document.getElementById('web-undo');
    if (!el) {
      el = document.createElement('div');
      el.id = 'web-undo';
      el.className = 'web-undo';
      document.body.appendChild(el);
    }
    // Se anuncia sin robar el foco: la acción ya se ha pintado en la fila.
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<span class="web-undo-texto">${this._esc(texto)}</span>
      <button type="button" class="btn btn-sm web-undo-btn" data-action="deshacerWeb">Deshacer</button>
      <button type="button" class="web-undo-cerrar" data-action="cerrarUndoWeb" aria-label="Cerrar aviso">×</button>`;
    el.hidden = false;
    this._undo = accion || null;
    this._undoTimer = setTimeout(() => this._cerrarUndo(), 8000);
  },

  _cerrarUndo() {
    if (this._undoTimer) { clearTimeout(this._undoTimer); this._undoTimer = null; }
    this._undo = null;
    const el = document.getElementById('web-undo');
    if (el) { el.hidden = true; el.innerHTML = ''; }
  },

  deshacer() {
    const fn = this._undo;
    this._cerrarUndo();
    if (fn) fn();
  },

  /** Refresca píldoras y metadatos tras una acción sin recargar el listado. */
  async _refrescarResumen() {
    try {
      const res = await API.getWebResumen();
      if (!res || !res.data) return;
      this.resumen = res.data;
      const pills = document.getElementById('web-resumen-pills');
      if (pills) pills.innerHTML = this._pillsHtml();
      const meta = document.getElementById('web-meta-texto');
      if (meta) meta.textContent = this._metaHtml();
      const salud = document.getElementById('web-salud-host');
      if (salud) this._renderSalud(salud);
    } catch (e) { /* informativo: no bloquea la acción */ }
  },

  async archivar(id) {
    const fila = (this.eventos || []).find(x => String(x.id) === String(id));
    const esFinal = !!(fila && fila.tipo === 'final_feliz');
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = esFinal
        ? await Dashboard._confirm('¿Quitar este final feliz de la galería? Podrás restaurarlo después.', 'Quitar', 'Quitar')
        : await Dashboard._confirm('¿Retirar esta publicación? Dejará de estar disponible en la web y su enlace responderá como retirado (410); el slug no se podrá reutilizar.', 'Retirar', 'Retirar');
      if (!ok) return;
    }
    const clave = 'evento-archivar:' + String(id || '');
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.deleteWebEvento(id);
      const aviso = this.avisoDeploy(res, esFinal ? 'Final feliz quitado de la galería' : 'Publicación retirada (410)');
      this._snack(aviso.texto, aviso.tipo);
      await this.recargarTrasGuardado('editorial');
    } catch (err) {
      this._snackErr(err, 'No se pudo archivar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },


  async restaurarWebEvento(id, titulo) {
    const nombreTxt = titulo || 'esta publicación';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Restaurar ${nombreTxt}? Volverá a borrador (no publicada) manteniendo su slug; podrás revisarla y publicarla de nuevo.`,
        'Restaurar',
        'Restaurar'
      );
      if (!ok) return;
    }
    const clave = 'evento-restaurar:' + String(id || '');
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.restaurarWebEvento(id);
      const aviso = this.avisoDeploy(res, 'Publicación restaurada a borrador');
      this._snack(aviso.texto, aviso.tipo);
      await this.recargarTrasGuardado('editorial');
    } catch (err) {
      this._snackErr(err, 'No se pudo restaurar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },
  async eliminarWebEvento(id, titulo) {
    const nombreTxt = titulo || 'esta publicación';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Eliminar la publicación web «${nombreTxt}»? Se borrará solo en Publicaciones web y su enlace dejará de existir; esta acción no se puede deshacer.`,
        'Eliminar publicación',
        'Eliminar borrador'
      );
      if (!ok) return;
    }
    const clave = 'evento-eliminar:' + String(id || '');
    if (this._webOcupado(clave)) return;
    try {
      await API.eliminarWebEvento(id);
      this._snack('Publicación web eliminada');
      await this.recargarTrasGuardado('editorial');
    } catch (err) {
      this._snackErr(err, 'No se pudo eliminar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async eliminarWebAnimal(animalId, nombre) {
    const nombreTxt = nombre || 'este animal';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Eliminar la publicación web (borrador/configuración) de ${nombreTxt}? Se borrará solo en Publicaciones web; la ficha del animal y sus datos se mantienen.`,
        'Eliminar',
        'Eliminar borrador'
      );
      if (!ok) return;
    }
    const clave = 'animal-eliminar:' + String(animalId || '');
    if (this._webOcupado(clave)) return;
    try {
      await API.deleteWebAnimal(animalId);
      this._snack('Publicación web eliminada (la ficha del animal no se ha modificado)');
      // El animal vuelve a estar disponible para el selector y para finales felices.
      this._invalidarCandidatos();
      this._animalesFinalFeliz = null;
      await this.recargarTrasGuardado('animal');
    } catch (err) {
      this._snackErr(err, 'No se pudo eliminar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async retirarWebAnimal(animalId, nombre) {
    const nombreTxt = nombre || 'este animal';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Retirar la publicación web de ${nombreTxt}? Dejará de estar disponible y su enlace responderá como retirado (410); el slug no se podrá reutilizar.`,
        'Retirar',
        'Retirar'
      );
      if (!ok) return;
    }
    const clave = 'animal-retirar:' + String(animalId || '');
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.retirarWebAnimal(animalId);
      const aviso = this.avisoDeploy(res, 'Publicación retirada (410)');
      this._snack(aviso.texto, aviso.tipo);
      await this.recargarTrasGuardado('animal');
    } catch (err) {
      this._snackErr(err, 'No se pudo retirar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async restaurarWebAnimal(animalId, nombre) {
    const nombreTxt = nombre || 'este animal';
    if (typeof Dashboard !== 'undefined' && Dashboard._confirm) {
      const ok = await Dashboard._confirm(
        `¿Restaurar la publicación web de ${nombreTxt}? Volverá a borrador (no publicada) manteniendo su slug.`,
        'Restaurar',
        'Restaurar'
      );
      if (!ok) return;
    }
    const clave = 'animal-restaurar:' + String(animalId || '');
    if (this._webOcupado(clave)) return;
    try {
      const res = await API.restaurarWebAnimal(animalId);
      const aviso = this.avisoDeploy(res, 'Publicación restaurada a borrador');
      this._snack(aviso.texto, aviso.tipo);
      await this.recargarTrasGuardado('animal');
    } catch (err) {
      this._snackErr(err, 'No se pudo restaurar: ' + ((typeof Dashboard !== 'undefined' && Dashboard._errMsg) ? Dashboard._errMsg(err) : ''));
    } finally {
      this._webLibre(clave);
    }
  },

  async preview(tipo, id) {
    try {
      const res = tipo === 'animal' ? await API.previewWebAnimal(id) : await API.previewWebEvento(id);
      this._ultimoPreview = res.data || null;
      const json = JSON.stringify(this._ultimoPreview, null, 2);
      const titulo = (this._ultimoPreview && this._ultimoPreview.title) || 'Publicación';
      const html = `<p class="web-nota">Este es el objeto <code>Publicacion</code> que entregará <code>/api/publicaciones/:slug</code>.</p>
        <pre class="web-preview-json">${this._esc(json)}</pre>
        <div class="form-actions"><button type="button" class="btn btn-outline-green" data-action="copiarPreviewWeb">Copiar JSON</button><button type="button" class="btn btn-primary" data-action="closeInfoModal">Cerrar</button></div>`;
      if (typeof Dashboard !== 'undefined' && Dashboard.showInfoModal) Dashboard.showInfoModal('Previsualización · ' + titulo, html);
    } catch (err) {
      this._snackErr(err, 'No se pudo generar la previsualización');
    }
  },

  copiarPreview() {
    this.copiarTexto(JSON.stringify(this._ultimoPreview || {}, null, 2),
      () => this._snack('JSON copiado'),
      () => this._snack('No se pudo copiar', 'warning'));
  },

  /** URL canónica de la página estática de una publicación. */
  urlPublicaEstatica(slug) {
    const s = String(slug || '').trim();
    if (!s) return '';
    const ruta = 'publicaciones/' + encodeURIComponent(s) + '.html';
    try {
      return new URL(ruta, location.href).href;
    } catch (e) {
      return ruta;
    }
  },

  /** Copia al portapapeles con la API moderna; si no existe, con un textarea. */
  copiarTexto(texto, ok, fallo) {
    const listo = typeof ok === 'function' ? ok : () => {};
    const error = typeof fallo === 'function' ? fallo : () => {};
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(texto).then(listo, error);
        return;
      }
      const area = document.createElement('textarea');
      area.value = texto;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '0';
      area.style.left = '-9999px';
      document.body.appendChild(area);
      area.select();
      const bien = document.execCommand('copy');
      document.body.removeChild(area);
      bien ? listo() : error();
    } catch (e) {
      error(e);
    }
  },

  /** Copia el enlace público (página estática canónica) de una publicación. */
  copiarEnlaceWeb(slug, titulo) {
    const url = this.urlPublicaEstatica(slug);
    if (!url) { this._snack('Esta publicación todavía no tiene slug', 'warning'); return; }
    this.copiarTexto(url,
      () => this._snack('Enlace copiado' + (titulo ? ': ' + titulo : '')),
      () => this._snack('No se pudo copiar el enlace', 'warning'));
  },

  /** Slugs anteriores que ya redirigen (301) a esta publicación. */
  historialSlugHtml(hist) {
    const lista = (Array.isArray(hist) ? hist : []).filter(h => h && h.slug);
    if (!lista.length) return '';
    const slugs = lista.map(h => `<code>${this._esc(h.slug)}</code>`).join(', ');
    return `<p class="web-slug-hint web-slug-hist">Slugs anteriores con redirección 301: ${slugs}</p>`;
  },

  async validarSlugInput(el, id, tipo) {
    const hint = document.getElementById('web-slug-hint');
    this._slugCheckSeq = (Number(this._slugCheckSeq) || 0) + 1;
    const seq = this._slugCheckSeq;
    if (!hint || !el) return;
    const normalizado = this.normalizarSlug(el.value);
    // El resultado solo vale si es la última comprobación, la pista sigue siendo
    // la del formulario abierto y el campo no ha cambiado mientras tanto.
    const vigente = () => seq === this._slugCheckSeq
      && document.getElementById('web-slug-hint') === hint
      && this.normalizarSlug(el.value) === normalizado;
    hint.className = 'web-slug-hint';
    hint.textContent = '';
    if (!normalizado) { hint.textContent = 'El slug se generará a partir del título.'; return; }
    if (normalizado !== String(el.value || '').trim()) { el.value = normalizado; }
    hint.textContent = 'Comprobando disponibilidad...';
    try {
      const res = await API.checkWebSlug(tipo === 'animal' ? 'animal' : tipo, normalizado, id || '');
      if (!vigente()) return;
      const d = res.data || {};
      if (d.disponible) {
        hint.textContent = 'Slug disponible';
        hint.classList.add('ok');
      } else {
        hint.textContent = d.conflicto ? ('Ya lo usa «' + (d.conflicto.titulo || d.conflicto.id) + '»') : 'Slug no válido';
        hint.classList.add('ko');
      }
    } catch (err) {
      if (!vigente()) return;
      hint.className = 'web-slug-hint';
      hint.textContent = 'No se pudo comprobar el slug (se valida al guardar)';
    }
  },

  // ==================== INTEGRACIÓN DESDE LA FICHA DEL ANIMAL ====================

  async abrirParaAnimal(animalId) {
    return this.abrirAnimal(animalId);
  },

};

if (typeof module !== 'undefined' && module.exports) module.exports = Web;

// Menús de acción (overflow menu): cierre al hacer clic fuera o al ejecutar una
// acción/enlace, y posición acotada al viewport para que no se salgan en móvil.
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  const MARGEN_MENU = 8;

  // La lista se mueve a <body> mientras está abierta: así ningún antepasado
  // con `transform`, `overflow:hidden` o un z-index bajo la recorta o la tapa,
  // y se mide contra el viewport real en móvil, tablet y escritorio.
  const posicionarMenu = (menu) => {
    const lista = menu._listaPortal || menu.querySelector('.action-menu-list');
    if (!lista) return;
    if (lista.parentElement !== document.body) {
      menu._listaPortal = lista;
      lista._menu = menu;
      document.body.appendChild(lista);
    }
    lista.classList.add('action-menu-list--portal');
    if (typeof menu.closest === 'function' && menu.closest('#page-web-publicaciones')) lista.classList.add('web-action-menu');
    const r = menu.getBoundingClientRect();
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = document.documentElement.clientHeight || window.innerHeight;
    // Medir ya en modo `fixed` para que el ancho no cambie al recolocar.
    lista.style.position = 'fixed';
    lista.style.right = 'auto';
    lista.style.maxWidth = (vw - MARGEN_MENU * 2) + 'px';
    lista.style.maxHeight = '';
    lista.style.left = '0px';
    lista.style.top = '0px';
    lista.style.visibility = 'hidden';
    const ancho = lista.offsetWidth;
    const espacioAbajo = vh - r.bottom - 4 - MARGEN_MENU;
    const espacioArriba = r.top - 4 - MARGEN_MENU;
    let arriba;
    if (lista.offsetHeight <= espacioAbajo) {
      arriba = r.bottom + 4;
    } else if (lista.offsetHeight <= espacioArriba) {
      arriba = r.top - lista.offsetHeight - 4;
    } else if (espacioAbajo >= espacioArriba) {
      lista.style.maxHeight = Math.max(80, espacioAbajo) + 'px';
      arriba = r.bottom + 4;
    } else {
      lista.style.maxHeight = Math.max(80, espacioArriba) + 'px';
      arriba = MARGEN_MENU;
    }
    const alto = lista.offsetHeight;
    if (arriba < MARGEN_MENU) arriba = MARGEN_MENU;
    if (arriba + alto > vh - MARGEN_MENU) arriba = Math.max(MARGEN_MENU, vh - MARGEN_MENU - alto);
    const izq = Math.min(Math.max(r.left, MARGEN_MENU), Math.max(MARGEN_MENU, vw - ancho - MARGEN_MENU));
    lista.style.left = izq + 'px';
    lista.style.top = arriba + 'px';
    lista.style.visibility = '';
  };

  const limpiarMenu = (menu) => {
    const lista = menu._listaPortal || menu.querySelector('.action-menu-list');
    if (!lista) return;
    if (lista.parentElement !== menu) {
      try { menu.appendChild(lista); } catch (e) { /* ignore */ }
    }
    delete lista._menu;
    lista.classList.remove('action-menu-list--portal');
    lista.style.position = '';
    lista.style.right = '';
    lista.style.left = '';
    lista.style.top = '';
    lista.style.maxHeight = '';
    lista.style.maxWidth = '';
    lista.style.visibility = '';
  };

  document.addEventListener('toggle', (e) => {
    const menu = e.target;
    if (!menu || !menu.matches || !menu.matches('details.action-menu')) return;
    if (menu.open) posicionarMenu(menu); else limpiarMenu(menu);
  }, true);

  // En fase de captura: el menú se cierra y la lista vuelve a su <details>
  // antes de que la acción repinte la tabla. Si la acción quitara el <details>
  // del DOM con la lista aún en <body>, quedaría un menú huérfano imposible de
  // cerrar; por eso también se limpian las listas sin menú vivo.
  const cerrarMenusFuera = (objetivo) => {
    document.querySelectorAll('details.action-menu[open]').forEach((m) => {
      const list = m._listaPortal || m.querySelector('.action-menu-list');
      const insideList = !!(list && objetivo && list.contains(objetivo));
      // Fuera del menú: cierra. Dentro de la lista (botón o enlace): cierra tras la acción.
      if (!m.contains(objetivo) || insideList) {
        m.removeAttribute('open');
        limpiarMenu(m);
      }
    });
    document.querySelectorAll('.action-menu-list--portal').forEach((lista) => {
      const menu = lista._menu;
      if (!menu || !menu.isConnected) lista.remove();
      else if (!menu.open) limpiarMenu(menu);
    });
  };

  document.addEventListener('click', (e) => {
    cerrarMenusFuera(e.target);
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cerrarMenusFuera(null);
  }, true);

  // Si la página o la tabla se desplazan, el menú abierto sigue a su botón;
  // se cierra solo cuando el botón sale del viewport.
  let rafScroll = 0;
  document.addEventListener('scroll', () => {
    if (rafScroll) return;
    rafScroll = requestAnimationFrame(() => {
      rafScroll = 0;
      document.querySelectorAll('details.action-menu[open]').forEach((m) => {
        const r = m.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) m.removeAttribute('open');
        else posicionarMenu(m);
      });
    });
  }, true);
  window.addEventListener('resize', () => {
    document.querySelectorAll('details.action-menu[open]').forEach((m) => {
      if (m.open) posicionarMenu(m);
    });
  });
}
