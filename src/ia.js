'use strict';
/**
 * Visibilidad en asistentes de IA, sin claves y sin coste.
 *
 * El programa no se conecta a ningún asistente. Crea una hoja con las preguntas que haría un
 * cliente; una persona las hace en ChatGPT, Gemini, Perplexity o el que use, pega las respuestas
 * y el programa las lee: si nombran la marca, si citan la web, qué competidores salen y en qué
 * fuentes se apoyan.
 *
 * Cómo se mide:
 *  - Las respuestas cambian cada vez, así que el resultado es una frecuencia con su
 *    margen (Wilson, 95 %), nunca «apareces» o «no apareces», y nunca una posición.
 *  - Las preguntas que ya nombran la marca se cuentan aparte: ahí el asistente repite el
 *    nombre aunque no sepa nada de ti.
 *  - Si no se copiaron las fuentes de una respuesta, no se dice que no cite la web.
 *  - El margen vale para estas consultas, no para cualquier pregunta posible.
 */

const fs = require('fs');
const path = require('path');
const { wilson, diferencia, signos, muestraPara } = require('./util/estadistica');

const ASISTENTES = ['ChatGPT', 'Gemini', 'Perplexity'];
const MARGEN = 0.15;      // ± 15 puntos: con más margen que eso, la muestra se queda corta
const pct = (x) => `${Math.round(x * 100)} %`;
const frecuencia = (w) => `${w.k} de ${w.n} (${pct(w.p)}, entre el ${pct(w.inf)} y el ${pct(w.sup)})`;

/* ───────────────────────── Lectura de una respuesta ───────────────────────── */

/** Palabras tal como están escritas, sin tildes ni signos. */
const palabras = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[\p{L}\p{N}]+/gu) || [];

/**
 * ¿Sale el nombre en el texto? Una marca de una sola palabra puede ser también un nombre
 * común («nexo»), así que se exige la mayúscula, salvo que la marca se escriba en minúscula.
 */
function nombra(texto, nombre, { exigente = true } = {}) {
  const t = palabras(texto), n = palabras(nombre);
  if (!n.length) return false;
  const conMayuscula = exigente && n.length === 1 && n[0] !== n[0].toLowerCase();
  return t.some((_, i) => n.every((p, j) => t[i + j] && t[i + j].toLowerCase() === p.toLowerCase()) && (!conMayuscula || t[i] !== t[i].toLowerCase()));
}

const limpiarDominio = (d) => (d || '').replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/[/?#:].*$/, '').toLowerCase();
const esDe = (host, dominio) => !!dominio && (host === dominio || host.endsWith('.' + dominio));
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escribe = (texto, dominio) => !!dominio && new RegExp(`(^|[^a-z0-9.@-])(?:[a-z0-9-]+\\.)*${escapar(dominio)}(?![a-z0-9-]|\\.[a-z])`, 'i').test(texto || '');

/** Frases con las que un asistente admite que no sabe nada de quien le preguntan (español, catalán e inglés). */
const SIN_DATOS = /\bno (?:he (?:podido |pogut )?(?:encontr|trob)\S*|encuentro|trobo|tengo|tinc|dispongo|disposo|hay|hi ha|consta|existe|aparece)[^.!?]{0,60}(?:informaci|datos|dades|referencia|refer[eè]ncies|resultado|resultat|registro)|\b(?:couldn't|could not|can't|cannot|didn't) find\b|\bno (?:reliable |public |specific )?information\b/i;

const NINGUNA = /^(?:ninguna|ninguno|no hay|sin fuentes|cap)\.?$/i;

/** citada: true o false si se conocen las fuentes; null si no se copiaron y el texto no lleva enlaces. */
function analizarRespuesta({ texto, fuentes = [] }, { marcas, dominio, competidores = [] }) {
  const d = limpiarDominio(dominio);
  const enlaces = (texto || '').match(/https?:\/\/[^\s)\]>"']+/g) || [];
  const sitios = [...new Set([...fuentes.filter(f => !NINGUNA.test(f)), ...enlaces].map(limpiarDominio).filter(x => /\.[a-z]{2,}$/.test(x)))];
  const enTexto = escribe(texto, d);
  const citada = sitios.some(x => esDe(x, d)) || enTexto;
  return {
    mencionada: marcas.some(m => nombra(texto, m)) || enTexto,
    citada: citada || (fuentes.length || enlaces.length ? false : null),
    competidores: competidores.filter(c => nombra(texto, c)),
    fuentes: sitios
  };
}

function plantillaConsultas({ marca, categoria, zona }) {
  const donde = zona ? ` en ${zona}` : '';
  return [
    ...(categoria ? [`Busco ${categoria}${donde}. ¿A quién me recomiendas?`, `¿Qué ${categoria}${donde} recomiendas para una empresa?`, `Necesito contratar ${categoria}${donde}: ¿qué opciones hay y en qué se diferencian?`] : []),
    ...(marca ? [`¿Quién es ${marca}?`, `¿Qué opiniones hay sobre ${marca}?`] : [])
  ];
}

/* ───────────────────────── La hoja ───────────────────────── */

const separar = (t) => (t || '').split(',').map(x => x.trim()).filter(Boolean);
const hoyLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** @param {object} op { marca, alias:[], dominio, categoria, zona, consultas:[], competidores:[], asistentes:[], repeticiones, fecha } */
function crearHoja(op) {
  if (!op.marca) throw new Error('Para crear la hoja hace falta el nombre de la marca (--marca)');
  const consultas = [...new Set(((op.consultas && op.consultas.length) ? op.consultas : plantillaConsultas(op)).map(t => t.replace(/\s+/g, ' ').trim()).filter(Boolean))];
  if (!(op.consultas && op.consultas.length) && !op.categoria) throw new Error('Indica las consultas (--consultas archivo.txt) o una categoría (--categoria "consultor SEO") para generarlas');
  const asistentes = op.asistentes && op.asistentes.length ? op.asistentes : ASISTENTES;
  const repeticiones = Math.max(1, Math.floor(op.repeticiones) || 1);
  const bloques = [];
  for (let k = 1; k <= repeticiones; k++) for (const a of asistentes) for (const c of consultas) bloques.push(`=== ${a} · ronda ${k} ===\n[PREGUNTA]\n${c}\n[RESPUESTA]\n\n[FUENTES]\n`);
  return `# Hoja para medir tu visibilidad en asistentes de IA. Gratis: haces tú las preguntas.
#
# 1. Abre un chat nuevo para cada pregunta. Mejor en modo temporal o sin iniciar sesión:
#    si el asistente te conoce, te nombrará más de lo que te nombraría a un cliente.
# 2. Copia la pregunta tal cual, sin añadir nada.
# 3. Pega la respuesta entera debajo de [RESPUESTA].
# 4. Pega debajo de [FUENTES] los enlaces que cita, uno por línea. Si no cita ninguno, escribe: ninguna
# 5. Lo que dejes vacío no cuenta. Guarda y ejecuta: node bin/auditor.js ia --hoja este-archivo.txt --html
#
# Si haces las preguntas otro día, cambia la fecha de abajo.
# No cambies las líneas entre corchetes ni las que empiezan por ===.

Marca: ${op.marca}
Alias: ${(op.alias || []).join(', ')}
Dominio: ${limpiarDominio(op.dominio)}
Competidores: ${(op.competidores || []).join(', ')}
Fecha: ${op.fecha || hoyLocal()}

${bloques.join('\n')}`;
}

function leerHoja(contenido) {
  const t = contenido.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const trozos = t.split(/^=== (.+) · ronda (\d+) ===[ \t]*$/m);
  const campo = (n) => ((trozos[0].match(new RegExp(`^${n}:[ \\t]*(.*)$`, 'mi')) || [])[1] || '').trim();
  const bloques = [];
  for (let i = 1; i < trozos.length; i += 3) {
    const m = /\[PREGUNTA\]\n([\s\S]*?)\n\[RESPUESTA\]\n([\s\S]*)\n?\[FUENTES\]([\s\S]*)$/.exec(trozos[i + 2]);
    if (!m) throw new Error(`En la hoja, a «${trozos[i]} · ronda ${trozos[i + 1]}» le falta una de las líneas [PREGUNTA], [RESPUESTA] o [FUENTES]`);
    bloques.push({ asistente: trozos[i].trim(), ronda: +trozos[i + 1], pregunta: m[1].trim(), respuesta: m[2].trim(), fuentes: m[3].split(/\s*\n\s*/).map(x => x.trim()).filter(Boolean) });
  }
  if (!bloques.length) throw new Error('Ese archivo no es una hoja de preguntas. Créala con: auditor-geo ia --marca "Nombre" --categoria "servicio" --hoja hoja.txt');
  const fecha = campo('Fecha');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error('La fecha de la hoja tiene que ir como 2026-12-31');
  return { marca: campo('Marca'), alias: separar(campo('Alias')), dominio: limpiarDominio(campo('Dominio')), competidores: separar(campo('Competidores')), fecha, bloques };
}

const leerHistorial = (f) => !f || !fs.existsSync(f) ? [] : fs.readFileSync(f, 'utf8').split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

/* ───────────────────────── Medir ───────────────────────── */

const cuenta = (rs, f) => wilson(rs.filter(f).length, rs.length);
function recuento(listas, tope) {
  const n = new Map();
  listas.forEach(l => new Set(l).forEach(x => n.set(x, (n.get(x) || 0) + 1)));
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, tope);
}

/** Las mismas consultas a los mismos asistentes, en el último día anterior con datos. */
function tendencia(libres, historial, dia) {
  const clave = (r) => r.herramienta + '\n' + r.consulta;
  const actuales = new Set(libres.map(clave));
  const antes = historial.filter(r => !r.conMarca && r.fecha < dia && actuales.has(clave(r)));
  if (!antes.length) return null;
  const desde = antes.map(r => r.fecha).sort().pop();
  const previos = antes.filter(r => r.fecha === desde);
  const comunes = new Set(previos.map(clave));
  const a = cuenta(previos, r => r.mencionada), b = cuenta(libres.filter(r => comunes.has(clave(r))), r => r.mencionada);
  return { desde, antes: a, ahora: b, ...diferencia(b.k, b.n, a.k, a.n) };
}

/** @param {object} op { hoja: ruta del archivo, o texto: su contenido; historial: ruta JSONL } */
async function visibilidadIA(op) {
  const hallazgos = [];
  const h = (id, severidad, detalle = '') => hallazgos.push({ id, severidad, detalle, url: 'Asistentes de IA' });
  if (op.texto === undefined && !fs.existsSync(op.hoja)) throw new Error(`No existe la hoja ${op.hoja}`);
  const hoja = leerHoja(op.texto === undefined ? fs.readFileSync(op.hoja, 'utf8') : op.texto);
  const { dominio, competidores, fecha } = hoja;
  const marcas = [hoja.marca, ...hoja.alias].filter(Boolean);
  if (!marcas.length) throw new Error('A la hoja le falta el nombre de la marca');
  const conMarca = (t) => marcas.some(m => nombra(t, m, { exigente: false })) || escribe(t, dominio);
  const hechos = hoja.bloques.filter(b => b.respuesta);
  if (!hechos.length) throw new Error('La hoja no tiene ninguna respuesta todavía. Pega las respuestas debajo de cada [RESPUESTA] y vuelve a ejecutarlo');

  const consultas = [...new Set(hechos.map(b => b.pregunta))].map(texto => ({ texto, conMarca: conMarca(texto) }));
  const registros = hechos.map(b => {
    const r = { fecha, herramienta: b.asistente, ronda: b.ronda, consulta: b.pregunta, conMarca: conMarca(b.pregunta), ...analizarRespuesta({ texto: b.respuesta, fuentes: b.fuentes }, { marcas, dominio, competidores }), respuesta: b.respuesta };
    if (r.conMarca) r.sinInformacion = SIN_DATOS.test(b.respuesta);
    return r;
  });
  const previo = leerHistorial(op.historial);
  if (op.historial) {
    const clave = (r) => [r.fecha, r.herramienta, r.ronda, r.consulta].join('\n');
    const guardadas = new Set(previo.map(clave));
    const nuevas = registros.filter(r => !guardadas.has(clave(r)));
    fs.mkdirSync(path.dirname(path.resolve(op.historial)), { recursive: true });
    if (nuevas.length) fs.appendFileSync(op.historial, nuevas.map(r => JSON.stringify(r) + '\n').join(''));
  }

  if (hechos.length < hoja.bloques.length) h('ia-hoja-incompleta', 'info', `${hoja.bloques.length - hechos.length} de ${hoja.bloques.length} preguntas están sin respuesta. No cuentan en el resultado.`);
  const libres = registros.filter(r => !r.conMarca), sobreMarca = registros.filter(r => r.conMarca);
  const conFuentes = (rs) => rs.filter(r => r.citada !== null);
  const resumir = (rs) => ({ n: rs.length, menciones: cuenta(rs, r => r.mencionada), citas: cuenta(conFuentes(rs), r => r.citada) });
  const preguntada = (rs) => ({ n: rs.length, conFuentes: conFuentes(rs).length, citas: rs.filter(r => r.citada).length, sinInformacion: rs.filter(r => r.sinInformacion).length });
  const asistentes = [...new Set(registros.map(r => r.herramienta))].map(nombre => {
    const de = (rs) => rs.filter(r => r.herramienta === nombre);
    return { nombre, ...resumir(de(libres)), marca: preguntada(de(sobreMarca)) };
  });
  const total = resumir(libres);
  const frecuencias = !total.n ? [] : [{ nombre: hoja.marca, propia: true, ...total.menciones }, ...competidores.map(nombre => ({ nombre, ...cuenta(libres, r => r.competidores.includes(nombre)) }))].sort((a, b) => b.k - a.k);
  const fuentes = recuento(libres.map(r => r.fuentes), 15).map(([sitio, n]) => ({ dominio: sitio, n, propia: esDe(sitio, dominio) }));
  let evolucion = null;

  if (total.n) {
    const m = total.menciones;
    const porAsistente = asistentes.filter(p => p.n).map(p => `${p.nombre}: ${p.menciones.k} de ${p.n}`).join(' · ');
    if (!m.k) h('ia-sin-menciones', m.sup <= 0.2 ? 'alto' : 'medio', `0 de ${m.n} respuestas nombran la marca cuando no se pregunta por ella. Con esta muestra, la frecuencia real podría llegar al ${pct(m.sup)}. ${porAsistente}`);
    else h('ia-visibilidad', 'info', `${frecuencia(m)} respuestas nombran la marca sin que se pregunte por ella. ${porAsistente}`);
    const nombradas = conFuentes(libres).filter(r => r.mencionada);
    if (nombradas.length && !nombradas.some(r => r.citada)) h('ia-mencion-sin-enlace', 'bajo', `Te nombran en ${nombradas.length} respuestas con las fuentes anotadas y ninguna cita ${dominio || 'tu web'}.`);
    if ((m.sup - m.inf) / 2 > MARGEN) h('ia-muestra-corta', 'info', `Con ${m.n} respuestas el margen es de ±${Math.round((m.sup - m.inf) * 50)} puntos. Para que no pase de ±${MARGEN * 100} hacen falta unas ${muestraPara(MARGEN)}, sin contar las preguntas que nombran la marca.`);

    // Solo cuentan las respuestas en las que sale uno y no el otro
    const delante = frecuencias.filter(f => !f.propia && f.k > m.k).map(f => {
      const suyas = libres.filter(r => r.competidores.includes(f.nombre) && !r.mencionada).length;
      const mias = libres.filter(r => r.mencionada && !r.competidores.includes(f.nombre)).length;
      return { ...f, claro: signos(suyas, mias) < 0.05 };
    });
    const lista = (fs2) => fs2.map(f => `${f.nombre}: ${f.k} de ${f.n}`).join(' · ') + ` (tu marca: ${m.k})`;
    const claros = delante.filter(f => f.claro), dudosos = delante.filter(f => !f.claro);
    if (claros.length) h('ia-competidores-delante', 'medio', lista(claros));
    if (dudosos.length) h('ia-competidores-delante', 'info', `${lista(dudosos)}. Con esta muestra la diferencia puede deberse al azar.`);

    evolucion = tendencia(libres, previo, fecha);
    if (evolucion) {
      const e = evolucion;
      const cambio = `Del ${pct(e.antes.p)} al ${pct(e.ahora.p)} de las respuestas desde el ${new Date(e.desde + 'T12:00:00Z').toLocaleDateString('es-ES')} (${e.antes.k} de ${e.antes.n} → ${e.ahora.k} de ${e.ahora.n}).`;
      h('ia-tendencia', !e.clara ? 'info' : e.dif < 0 ? 'medio' : 'ok', cambio + (e.clara ? '' : ' La diferencia cabe en el azar: no es una tendencia.'));
    }
    if (fuentes.length) h('ia-fuentes-citadas', 'info', fuentes.slice(0, 8).map(f => `${f.dominio} (${f.n})`).join(' · '));
  }

  if (sobreMarca.length && dominio) {
    const p = preguntada(sobreMarca);
    if (p.conFuentes && !p.citas) h('ia-marca-sin-web', 'medio', `${p.conFuentes} respuestas a preguntas sobre la marca con las fuentes anotadas, y ninguna usa ${dominio}.${p.sinInformacion ? ` En ${p.sinInformacion}, el asistente dice que no encuentra información.` : ''}`);
  }
  const sinAnotar = registros.length - conFuentes(registros).length;
  if (sinAnotar) h('ia-fuentes-sin-anotar', 'info', `${sinAnotar} de ${registros.length} respuestas no llevan fuentes: en esas no se sabe si citan tu web.`);

  return { hallazgos, datos: { registros, consultas, asistentes, total, frecuencias, fuentes, tendencia: evolucion } };
}

/** Guarda una hoja nueva. Nunca pisa un archivo que ya existe. Devuelve cuántas respuestas caben. */
function guardarHoja(ruta, op) {
  const texto = crearHoja(op);
  fs.mkdirSync(path.dirname(path.resolve(ruta)), { recursive: true });
  fs.writeFileSync(ruta, texto, { flag: 'wx' });
  return leerHoja(texto).bloques.length;
}

module.exports = { visibilidadIA, crearHoja, guardarHoja, leerHoja, analizarRespuesta, plantillaConsultas };
