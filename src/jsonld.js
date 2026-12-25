'use strict';
/**
 * Utilidades para JSON-LD: aplanar grafos, resolver @id y validar propiedades
 * mínimas por tipo según la documentación de datos estructurados de Google y
 * schema.org. Solo se marcan como obligatorias las que Google exige para el
 * resultado enriquecido o las imprescindibles para que la entidad tenga sentido.
 */

const VOC = require('./vocabulario.json');
const PROPIEDADES = new Set(VOC.propiedades);

/** Un tipo y sus antecesores, de lo concreto a lo general: Dentist, LocalBusiness, Organization… */
function linaje(tipo) {
  const lista = [tipo];
  for (const t of lista) for (const padre of VOC.tipos[t] || []) if (!lista.includes(padre)) lista.push(padre);
  return lista;
}
const descendientes = (base) => Object.keys(VOC.tipos).filter(t => linaje(t).includes(base));
const SUBTIPOS_NEGOCIO = descendientes('LocalBusiness');
const TIPOS_ARTICULO = descendientes('Article');
const TIPOS_ENTIDAD = ['Person', ...descendientes('Organization')];
/** Reglas que también valen para los subtipos. */
const HEREDAN = ['LocalBusiness', 'Organization', 'Article'];

const REGLAS = {
  Organization: { req: ['name'], rec: ['url', 'logo', 'sameAs'] },
  LocalBusiness: { req: ['name', 'address'], rec: ['telephone', 'url', 'image', 'geo', 'openingHoursSpecification', 'sameAs'] },
  Person: { req: ['name'], rec: ['url', 'sameAs', 'jobTitle'] },
  WebSite: { req: ['name', 'url'], rec: [] },
  Article: { req: ['headline'], rec: ['author', 'datePublished', 'dateModified', 'image'] },
  FAQPage: { req: ['mainEntity'], rec: [] },
  Question: { req: ['name', 'acceptedAnswer'], rec: [] },
  BreadcrumbList: { req: ['itemListElement'], rec: [] },
  Product: { req: ['name'], rec: ['image', 'offers', 'brand', 'aggregateRating', 'review'] },
  Service: { req: ['name'], rec: ['provider', 'areaServed', 'description'] },
  Event: { req: ['name', 'startDate', 'location'], rec: ['endDate', 'image', 'offers'] },
  VideoObject: { req: ['name', 'thumbnailUrl', 'uploadDate'], rec: ['description', 'contentUrl', 'duration'] },
  JobPosting: { req: ['title', 'datePosted', 'description', 'hiringOrganization', 'jobLocation'], rec: ['validThrough', 'baseSalary'] },
  Review: { req: ['itemReviewed', 'author', 'reviewRating'], rec: [] },
  Course: { req: ['name', 'description'], rec: ['provider'] }
};

/** «https://schema.org/Person» y «schema:Person» son lo mismo que «Person». */
const sinPrefijo = (x) => String(x).replace(/^(?:https?:\/\/schema\.org\/|schema:)/i, '');
const tiposDe = (n) => [].concat(n['@type'] || []).map(sinPrefijo);

/** Recorre todos los nodos con @type, incluidos los anidados y los de @graph. */
function nodos(datos) {
  const out = [];
  const visitar = (o, profundidad = 0) => {
    if (!o || typeof o !== 'object' || profundidad > 12) return;
    if (Array.isArray(o)) { o.forEach(x => visitar(x, profundidad + 1)); return; }
    if (o['@type']) out.push(o);
    for (const [k, v] of Object.entries(o)) if (k !== '@context') visitar(v, profundidad + 1);
  };
  visitar(datos);
  return out;
}

function indicePorId(lista) {
  const idx = new Map();
  lista.forEach(n => { if (n['@id']) idx.set(n['@id'], Object.assign(idx.get(n['@id']) || {}, n)); });
  return idx;
}

/** Devuelve el valor de una propiedad resolviendo referencias {"@id": ...}. */
function valor(nodo, prop, idx) {
  let v = nodo[prop];
  if (v && typeof v === 'object' && !Array.isArray(v) && v['@id'] && Object.keys(v).length === 1 && idx && idx.has(v['@id'])) v = idx.get(v['@id']);
  return v;
}

const vacio = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

function reglaPara(tipos) {
  for (const t of tipos) {
    const nombre = REGLAS[t] ? t : linaje(t).find(x => HEREDAN.includes(x));
    if (nombre) return { nombre, ...REGLAS[nombre] };
  }
  return null;
}

/** Valida cada nodo y devuelve los problemas encontrados. */
function validar(lista) {
  const idx = indicePorId(lista);
  const problemas = [];
  for (const n of lista) {
    // Un nodo que solo es referencia ({"@type": X, "@id": Y}) se valida en su definición completa.
    if (Object.keys(n).filter(k => !k.startsWith('@')).length === 0) continue;
    const regla = reglaPara(tiposDe(n));
    if (!regla) continue;
    const completo = n['@id'] && idx.has(n['@id']) ? idx.get(n['@id']) : n;
    const faltanReq = regla.req.filter(p => vacio(valor(completo, p, idx)));
    const faltanRec = regla.rec.filter(p => vacio(valor(completo, p, idx)));
    if (regla.nombre === 'Article') {
      const autor = valor(completo, 'author', idx);
      const autores = [].concat(autor || []).map(a => (a && a['@id'] && idx.has(a['@id'])) ? idx.get(a['@id']) : a);
      if (autores.length && autores.some(a => typeof a === 'string' || (a && !a.name && !a['@id']))) {
        problemas.push({ tipo: tiposDe(n).join('/'), nivel: 'rec', prop: 'author.name', nota: 'author debe ser un Person u Organization con name, no un texto' });
      }
    }
    if (regla.nombre === 'Product' && ['offers', 'aggregateRating', 'review'].every(p => vacio(valor(completo, p, idx)))) {
      problemas.push({ tipo: 'Product', nivel: 'req', prop: 'offers | review | aggregateRating', nota: 'Google exige al menos una de las tres para el resultado enriquecido' });
    }
    faltanReq.forEach(p => problemas.push({ tipo: tiposDe(n).join('/'), nivel: 'req', prop: p }));
    faltanRec.forEach(p => problemas.push({ tipo: tiposDe(n).join('/'), nivel: 'rec', prop: p }));
  }
  // Un mismo problema repetido en nodos idénticos solo cuenta una vez
  const vistos = new Set();
  return problemas.filter(p => { const k = `${p.tipo}|${p.nivel}|${p.prop}`; if (vistos.has(k)) return false; vistos.add(k); return true; });
}

function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    fila = nueva;
  }
  return fila[b.length];
}
/** El nombre real más parecido, si la diferencia es claramente una errata. */
function parecido(nombre, lista) {
  const n = nombre.toLowerCase();
  const igual = lista.find(x => x.toLowerCase() === n);
  if (igual || n.length < 5) return igual || null;
  const [mejor] = lista.filter(x => Math.abs(x.length - n.length) <= 2).map(x => ({ x, d: distancia(n, x.toLowerCase()) })).sort((a, b) => a.d - b.d);
  return mejor && mejor.d <= (n.length > 8 ? 2 : 1) ? mejor.x : null;
}

/**
 * Tipos y propiedades que no están en schema.org. Solo opina de lo que declara ese contexto:
 * los términos propios y los prefijos de otros vocabularios se respetan.
 * @param {object[]} bloques JSON-LD ya interpretados
 * @param {Set<object>} [solo] nodos que interesan; sin él, todos
 */
function desconocidos(bloques, solo) {
  const tipos = new Map(), propiedades = new Map();
  const visitar = (o, propios) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(x => visitar(x, propios)); return; }
    if (o['@context']) {
      const c = [].concat(o['@context']);
      propios = c.some(x => /schema\.org/i.test(typeof x === 'string' ? x : x['@vocab'] || '')) ? new Set(c.filter(x => x && typeof x === 'object').flatMap(Object.keys)) : null;
    }
    if (propios && o['@type'] && (!solo || solo.has(o))) {
      const suyos = tiposDe(o);
      for (const t of suyos) if (!t.includes(':') && !VOC.tipos[t] && !propios.has(t)) tipos.set(t, { nombre: t, parecido: parecido(t, Object.keys(VOC.tipos)) });
      for (const clave of Object.keys(o)) {
        const p = sinPrefijo(clave);
        if (p.startsWith('@') || p.includes(':') || propios.has(p) || PROPIEDADES.has(p.replace(/-(input|output)$/, ''))) continue;
        propiedades.set(suyos[0] + '|' + p, { nombre: p, tipo: suyos[0], parecido: parecido(p, VOC.propiedades) });
      }
    }
    for (const [k, v] of Object.entries(o)) if (k !== '@context') visitar(v, propios);
  };
  bloques.forEach(b => visitar(b, null));
  return { tipos: [...tipos.values()], propiedades: [...propiedades.values()] };
}

const esTipo = (n, lista) => tiposDe(n).some(t => lista.includes(t));

/** Relaciones cuyo otro extremo es siempre un tercero: la universidad, la asociación, el patrocinador… */
const CON_TERCEROS = ['alumniOf', 'affiliation', 'memberOf', 'sponsor', 'funder', 'recognizedBy'];
/**
 * De quién es la web. Lo dice WebSite.publisher; si no está, es la entidad que no cuelga de otra
 * ni se cita como tercero, con preferencia por la organización.
 * @returns {{ principal: object|null, propias: object[] }}
 */
function duenoDeLaWeb(nodosLD) {
  const idx = indicePorId(nodosLD);
  const completa = (n) => (n && n['@id'] && idx.has(n['@id'])) ? idx.get(n['@id']) : n;
  const lista = (v) => [].concat(v || []).filter(x => x && typeof x === 'object');
  const esEntidad = (n) => esTipo(n, TIPOS_ENTIDAD);
  const entidades = nodosLD.filter(esEntidad);
  const anidadas = new Set(entidades.flatMap(n => nodos(Object.values(n))));
  const terceros = new Set(entidades.flatMap(n => CON_TERCEROS.flatMap(k => lista(n[k]).map(x => x['@id']))).filter(Boolean));
  const editor = nodosLD.filter(n => esTipo(n, ['WebSite'])).flatMap(n => lista(n.publisher)).map(completa).find(n => esEntidad(n) && n.name);
  const sueltas = entidades.filter(n => !anidadas.has(n) && !terceros.has(n['@id'])).map(completa);
  const propias = [...new Set([editor, ...sueltas])].filter(n => n && n.name);
  return { principal: editor || propias.find(n => !esTipo(n, ['Person'])) || propias[0] || null, propias };
}

module.exports = { nodos, validar, desconocidos, duenoDeLaWeb, tiposDe, indicePorId, valor, esTipo, SUBTIPOS_NEGOCIO, TIPOS_ARTICULO, TIPOS_ENTIDAD };
