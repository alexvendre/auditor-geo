'use strict';
/**
 * Opciones de la línea de comandos: qué espera cada una. Lo que no está aquí no se acepta:
 * una opción mal escrita que se ignora en silencio cambia el resultado sin que nadie lo vea.
 */
const SI = 'si', TEXTO = 'texto', NUMERO = 'numero';

const OPCIONES = {
  // Web
  sitio: SI, max: NUMERO, concurrencia: NUMERO, render: SI, psi: SI, 'sin-bots': SI, config: TEXTO,
  // Marca
  marca: TEXTO, alias: TEXTO, perfiles: TEXTO, 'linkedin-url': TEXTO, wikidata: SI, 'sin-marca': SI,
  // Visibilidad en IA
  ia: SI, dominio: TEXTO, consultas: TEXTO, categoria: TEXTO, zona: TEXTO, pais: TEXTO, ciudad: TEXTO, competidores: TEXTO, proveedores: TEXTO, repeticiones: NUMERO, 'historial-ia': TEXTO,
  // Registros
  url: TEXTO, 'verificar-ip': SI,
  // LinkedIn
  ssi: TEXTO, 'linkedin-export': TEXTO, 'linkedin-checklist': TEXTO, 'historial-ssi': TEXTO,
  // Borradores
  tipo: ['persona', 'organizacion', 'negocio'], salida: TEXTO,
  // Informe. Un patrón es un valor opcional: solo se toma si lo que sigue tiene esa forma
  html: /\.html?$/i, md: /\.(md|markdown)$/i, json: /\.json$/i,
  autor: TEXTO, empresa: TEXTO, comparar: TEXTO, detalle: SI, 'sin-color': SI, 'falla-en': ['critico', 'alto', 'medio', 'bajo', 'nunca'],
  proyecto: TEXTO, puerto: NUMERO, ayuda: SI, help: SI, version: SI
};

/** Cambios de una letra que separan dos palabras (Levenshtein). */
function distancia(a, b) {
  let fila = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const nueva = [i];
    for (let j = 1; j <= b.length; j++) nueva[j] = Math.min(fila[j] + 1, nueva[j - 1] + 1, fila[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    fila = nueva;
  }
  return fila[b.length];
}
function parecida(nombre) {
  const [mejor, d] = Object.keys(OPCIONES).map(o => [o, distancia(nombre, o)]).sort((a, b) => a[1] - b[1])[0];
  return d <= Math.max(2, Math.floor(nombre.length / 4)) ? ` ¿Querías decir --${mejor}?` : '';
}

function leerOpciones(argv) {
  const op = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') { op.ayuda = true; continue; }
    if (!a.startsWith('-') || a === '-') { op._.push(a); continue; }
    const [nombre, igual] = a.replace(/^--?/, '').split(/=(.*)/s);
    const tipo = Object.hasOwn(OPCIONES, nombre) && a.startsWith('--') ? OPCIONES[nombre] : null;
    if (!tipo) throw new Error(`No existe la opción ${a.split('=')[0]}.${parecida(nombre)}`);
    if (tipo === SI) {
      if (igual !== undefined) throw new Error(`--${nombre} no lleva valor`);
      op[nombre] = true;
      continue;
    }
    const sig = argv[i + 1];
    if (tipo instanceof RegExp) {
      if (igual !== undefined) op[nombre] = igual;
      else if (sig && !sig.startsWith('--') && tipo.test(sig)) { op[nombre] = sig; i++; } else op[nombre] = true;
      continue;
    }
    const valor = igual !== undefined ? igual : (sig === undefined || sig.startsWith('--')) ? undefined : argv[++i];
    if (valor === undefined || valor === '') throw new Error(`Falta el valor de --${nombre}`);
    if (tipo === NUMERO && !(Number(valor) > 0)) throw new Error(`--${nombre} espera un número mayor que cero, no «${valor}»`);
    if (Array.isArray(tipo) && !tipo.includes(valor)) throw new Error(`--${nombre} no admite «${valor}». Valores: ${tipo.join(', ')}`);
    op[nombre] = valor;
  }
  return op;
}

module.exports = { OPCIONES, leerOpciones };
