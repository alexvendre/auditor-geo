'use strict';
/**
 * Clasificación de textos y rutas: qué es una pregunta, qué página es legal y
 * qué cuenta como dato de contacto. Vive aparte porque es donde más fácil es
 * equivocarse, y cada regla tiene aquí su prueba con casos que no deben saltar.
 */

const sinAcentos = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');

/* ── Preguntas ── */
const FIN = '(?![\\p{L}\\p{N}])';
const PREGUNTAS = {
  es: [
    new RegExp(`^(?:y |o |pero )?(?:(?:a|de|en|con|por|para|desde|hasta) )?(?:qué|cómo|cuánt[oa]s?|cuándo|cuál(?:es)?|dónde|adónde|quién(?:es)?)${FIN}`, 'iu'),
    // Sin tilde solo si lo que sigue es propio de una pregunta: «Como elegir…», pero no «Como siempre…»
    new RegExp(`^como\\s+\\p{L}+[aei]r(?:se|l[oae]s?|nos)?${FIN}`, 'iu'),
    new RegExp(`^(?:por que|que|cuant[oa]s?|cuando|cual(?:es)?|donde|quien(?:es)?)\\s+(?:es|son|hacer?|hay|significa|cuestan?|valen?|tardan?|duran?|funcionan?|sirven?|conviene|necesit\\p{L}+|deb\\p{L}+|pued\\p{L}+)${FIN}`, 'iu')
  ],
  ca: [
    new RegExp(`^(?:i |o |però )?(?:(?:a|de|en|amb|per|des de|fins a) )?(?:què|on|quan|quant(?:a|s|es)?|quin(?:a|s|es)?|qui)${FIN}`, 'iu'),
    new RegExp(`^com\\s+(?!a\\s|sempre|cada|ara|abans)\\p{L}`, 'iu')
  ],
  en: [
    new RegExp(`^(?:what|how|why|when|which|who|whom|whose|where)(?:['’]s)?${FIN}`, 'iu'),
    /^(?:is|are|can|do|does|did|should|will|would|could|has|have)\s+(?:i|you|we|it|they|he|she|the|an?|your|my|our|there|this|that|these|those)\b/i
  ]
};

/** ¿Está formulado como una pregunta? Depende del idioma: «com» y «on» lo son en catalán, no en castellano. */
function esPregunta(texto, lang) {
  const t = (texto || '').trim();
  if (/\?\s*$/.test(t) || t.startsWith('¿')) return true;
  const l = (lang || '').slice(0, 2).toLowerCase();
  if (PREGUNTAS[l]) return PREGUNTAS[l].some(r => r.test(t));
  // Idioma sin declarar: solo las formas que no se confunden con otra cosa
  return !l && (PREGUNTAS.es[0].test(t) || PREGUNTAS.en[0].test(t));
}

/* ── Páginas legales y de trámite ── */
const LEGAL = [
  /^(?:aviso|avis|nota|texto|textos|informacion|informacio|mencion|menciones|condiciones|condicions)-legal(?:es|s)?(?:-.*)?$/,
  /^legal(?:-(?:notice|information|info|terms|disclaimer))?$/, /^(?:disclaimer|imprint|impressum)$/,
  /^(?:politica|politiques?|declaracion|declaracio|aviso|avis)-(?:de-)?(?:la-)?(?:privacidad|privacitat|cookies|galetes|datos|proteccion-de-datos|proteccio-de-dades)(?:-.*)?$/,
  /^(?:privacidad|privacitat|privacy|proteccion-de-datos|proteccio-de-dades|cookies|galetes)$/,
  /^(?:privacy|cookies?)-(?:policy|notice|statement)(?:-.*)?$/,
  /^(?:terminos|termes|terms)(?:-(?:y|i|de|d|and|of)-.*)?$/,
  /^(?:condiciones|condicions)-(?:generales|generals|de-uso|d-us|de-venta|de-venda|de-contratacion|de-contractacio|de-compra)(?:-.*)?$/
];
const TRAMITE = [/^(?:muchas-|moltes-)?(?:gracias|gracies)$/, /^gracias-por-(?:tu|su|contactar|escribir|suscribir).*$/, /^gracies-per-(?:contactar|escriure|la-teva).*$/, /^thank(?:s|-you)(?:-.*)?$/, /^(?:confirmacion|confirmacio|confirmation)$/, /^(?:error-)?404$/];

/** 'legal', 'tramite' o null. Mira cada tramo entero: «asesoria-legal» es un servicio, no un aviso legal. */
function tipoRutaLegal(ruta) {
  let r = ruta || '';
  try { r = decodeURIComponent(r); } catch { /* se deja como está */ }
  const tramos = sinAcentos(r).toLowerCase().split('/').map(x => x.replace(/\.(html?|php|aspx?)$/, '').replace(/_/g, '-')).filter(Boolean);
  if (tramos.some(t => LEGAL.some(re => re.test(t)))) return 'legal';
  if (tramos.some(t => TRAMITE.some(re => re.test(t)))) return 'tramite';
  return null;
}
const esRutaLegal = (ruta) => tipoRutaLegal(ruta) !== null;

/** Segunda página en adelante de un listado: repite title y H1 por diseño y es correcto. */
function esPaginacion(u) {
  const x = new URL(u);
  return /\/(page|pagina)\/\d+\/?$/i.test(x.pathname) || ['page', 'paged', 'pagina', 'pag'].some(k => /^\d+$/.test(x.searchParams.get(k) || ''));
}

/* ── Contacto ── */
/** ¿Hay un teléfono o un correo escritos en el texto? Reconoce formatos internacionales, no solo españoles. */
function tieneContacto(texto) {
  const t = texto || '';
  if (/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.test(t)) return true;
  if (/(?:\+|(?<!\d)00)\d{1,3}(?:[\s.()-]*\d){7,12}/.test(t)) return true;
  if (/\b(?:tel(?:[eé]fono|[eè]fon|ephone)?|phone|m[oó]vil|m[oò]bil|whatsapp)\b\.?:?\s*\(?\d(?:[\s.()-]*\d){6,}/i.test(t)) return true;
  // Formato español sin prefijo: nueve cifras que empiezan por 6, 7, 8 o 9
  return (t.match(/(?<![\d.,])[6789]\d{2}(?:[ .-]?\d{2,3}){2,3}(?![\d.,]*\d)/g) || []).some(m => m.replace(/\D/g, '').length === 9);
}

/** Acentos rotos por una doble codificación: «asesorÃ­a», «20Â°», «â€œ». */
function textoRoto(texto) {
  return (texto || '').match(/Ã[\u00a1-\u00bf]|Â[\u00a1-\u00bf]|â(?:€[™œ“”¦]|\u0080[\u0080-\u00bf])/g) || [];
}

/** Ancho de cada letra en Arial, en milésimas del tamaño de letra: es la fuente de los resultados de Google. */
const ANCHO_ARIAL = Object.entries({
  191: "'", 222: 'ijl’', 260: '|', 278: ' !,./:;[\\]ftIÍíï', 333: '()-`r·¡“”', 334: '{}', 355: '"', 389: '*', 469: '^', 500: 'cksvxyzçJ',
  584: '+<=>~', 611: 'FTZ¿', 667: '&ABEKPSVXY', 722: 'CDHNRUw', 778: 'GOQ', 833: 'Mm', 889: '%', 944: 'W', 1000: '—…', 1015: '@'
}).reduce((m, [ancho, letras]) => { for (const l of letras) m[l] = Number(ancho); return m; }, {});
const anchoLetra = (l) => ANCHO_ARIAL[l] || ANCHO_ARIAL[sinAcentos(l)] || 556;

/** Ancho aproximado en píxeles de un texto en Arial. */
const anchoPx = (texto, tam) => [...texto].reduce((t, l) => t + anchoLetra(l), 0) * tam / 1000;

/** Lo que no cabe en un ancho dado, contando los puntos suspensivos y sin partir palabras. */
function loQueNoCabe(texto, px, tam) {
  let ancho = anchoPx('…', tam), corte = 0;
  for (const palabra of texto.split(/(?<=\s)/)) {
    ancho += anchoPx(palabra, tam);
    if (ancho > px) break;
    corte += palabra.length;
  }
  return texto.slice(corte);
}

module.exports = { anchoPx, loQueNoCabe, esPregunta, esRutaLegal, tipoRutaLegal, esPaginacion, tieneContacto, textoRoto, sinAcentos };
