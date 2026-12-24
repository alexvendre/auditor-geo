'use strict';
/**
 * Visibilidad en asistentes de IA.
 *
 * Hace a varios asistentes con búsqueda web las preguntas que haría un cliente y anota,
 * para cada respuesta: herramienta, modelo, fecha, consulta, si nombra la marca, si cita
 * la web, si la ha leído sin citarla, qué competidores salen, qué fuentes usa y qué
 * búsquedas lanza por dentro.
 *
 * Cómo se mide:
 *  - Las respuestas cambian cada vez, así que el resultado es una frecuencia con su
 *    margen (Wilson, 95 %), nunca «apareces» o «no apareces», y nunca una posición.
 *  - Las preguntas que ya nombran la marca se cuentan aparte: ahí el asistente repite el
 *    nombre aunque no sepa nada de ti.
 *  - El margen vale para estas consultas, no para cualquier pregunta posible.
 *
 * Límites:
 *  - Se consulta la API, no la aplicación de consumo: se parecen, no son idénticas.
 *  - Cada respuesta cuesta dinero en la cuenta del usuario. Nada se ejecuta sin claves
 *    y sin pedirlo expresamente con --ia, y cada respuesta se guarda en cuanto llega.
 */

const fs = require('fs');
const path = require('path');
const { PROVEEDORES, ...clientes } = require('./ia-proveedores');
const { wilson, diferencia, signos, muestraPara } = require('./util/estadistica');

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
function dominioDe(c) {
  const titulo = limpiarDominio(c.titulo);
  if (/grounding-api-redirect/.test(c.url || '') && /^[a-z0-9.-]+\.[a-z]{2,}$/.test(titulo)) return titulo;
  try { return new URL(c.url).hostname.replace(/^www\./, '').toLowerCase(); } catch { return titulo; }
}
const esDe = (host, dominio) => !!dominio && (host === dominio || host.endsWith('.' + dominio));
const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const escribe = (texto, dominio) => !!dominio && new RegExp(`(^|[^a-z0-9.@-])(?:[a-z0-9-]+\\.)*${escapar(dominio)}(?![a-z0-9-]|\\.[a-z])`, 'i').test(texto || '');

/** Frases con las que un asistente admite que no sabe nada de quien le preguntan (español, catalán e inglés). */
const SIN_DATOS = /\bno (?:he (?:podido |pogut )?(?:encontr|trob)\S*|encuentro|trobo|tengo|tinc|dispongo|disposo|hay|hi ha|consta|existe|aparece)[^.!?]{0,60}(?:informaci|datos|dades|referencia|refer[eè]ncies|resultado|resultat|registro)|\b(?:couldn't|could not|can't|cannot|didn't) find\b|\bno (?:reliable |public |specific )?information\b/i;

function analizarRespuesta(resp, { marcas, dominio, competidores = [] }) {
  const d = limpiarDominio(dominio);
  const propias = (lista) => (lista || []).filter(c => esDe(dominioDe(c), d)).map(c => /grounding-api-redirect/.test(c.url) ? d : c.url);
  const citadas = propias(resp.citas), leidas = propias(resp.consultadas);
  const enTexto = escribe(resp.texto, d);
  const deTodas = (lista) => [...new Set((lista || []).map(dominioDe).filter(Boolean))];
  return {
    mencionada: marcas.some(m => nombra(resp.texto, m)) || enTexto,
    citada: citadas.length > 0 || enTexto,
    leida: citadas.length > 0 || leidas.length > 0,
    paginas: [...new Set([...citadas, ...leidas])],
    competidores: competidores.filter(c => [].concat(c.nombres || c.nombre || c).some(n => nombra(resp.texto, n))).map(c => c.nombre || [].concat(c)[0]),
    fuentes: deTodas(resp.citas),
    consultadas: deTodas(resp.consultadas)
  };
}

function plantillaConsultas({ marca, categoria, zona }) {
  const donde = zona ? ` en ${zona}` : '';
  return [
    ...(categoria ? [`Busco ${categoria}${donde}. ¿A quién me recomiendas?`, `¿Qué ${categoria}${donde} recomiendas para una empresa?`, `Necesito contratar ${categoria}${donde}: ¿qué opciones hay y en qué se diferencian?`] : []),
    ...(marca ? [`¿Quién es ${marca}?`, `¿Qué opiniones hay sobre ${marca}?`] : [])
  ];
}

/* ───────────────────────── Preguntar ───────────────────────── */

const leerHistorial = (f) => !f || !fs.existsSync(f) ? [] : fs.readFileSync(f, 'utf8').split('\n').map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);

/** Reparte las preguntas: todos los asistentes a la vez, y dentro de cada uno, de dos en dos. */
async function preguntar({ activos, consultas, repeticiones, concurrencia, fecha, marcas, op, progreso }) {
  const registros = [];
  const total = activos.length * consultas.length * repeticiones;
  let hechas = 0;
  progreso(`IA: ${consultas.length} consultas × ${activos.length} asistentes × ${repeticiones} = ${total} respuestas de pago`);
  await Promise.all(activos.map(async (p, ordenP) => {
    // Por rondas completas: si se interrumpe, lo guardado sigue siendo una muestra equilibrada
    const cola = [];
    for (let k = 0; k < repeticiones; k++) consultas.forEach((c, i) => cola.push({ c, orden: [ordenP, i, k] }));
    let seguidos = 0, parado = false;
    const trabajador = async () => {
      while (cola.length && !parado) {
        const { c, orden } = cola.shift();
        const base = { fecha, herramienta: PROVEEDORES[p].nombre, proveedor: p, consulta: c.texto, conMarca: c.conMarca };
        try {
          const r = await PROVEEDORES[p].fn(c.texto, { pais: op.pais, ciudad: op.ciudad, modelo: op.modelos && op.modelos[p], fetch: op.fetch, cliente: op.clientes && op.clientes[p] });
          const reg = { ...base, modelo: r.modelo, ...analizarRespuesta(r, { marcas, dominio: op.dominio, competidores: op.competidores }), busco: r.busco, busquedas: r.busquedas, respuesta: r.texto };
          if (c.conMarca) reg.sinInformacion = SIN_DATOS.test(r.texto);
          if (op.historial) fs.appendFileSync(op.historial, JSON.stringify(reg) + '\n');
          registros.push({ orden, reg });
          seguidos = 0;
        } catch (e) {
          registros.push({ orden, reg: { ...base, error: String(e.message || e).slice(0, 300) } });
          // Clave mala, modelo inexistente o petición no válida: repetir daría lo mismo
          if ([400, 401, 402, 403, 404].includes(e.status) || ++seguidos >= 3) parado = true;
        }
        progreso(`IA ${++hechas}/${total}: ${PROVEEDORES[p].nombre} · ${c.texto}`);
      }
    };
    await Promise.all(Array.from({ length: Math.min(concurrencia, cola.length) }, trabajador));
  }));
  return registros.sort((a, b) => a.orden[0] - b.orden[0] || a.orden[1] - b.orden[1] || a.orden[2] - b.orden[2]).map(x => x.reg);
}

/* ───────────────────────── Medir ───────────────────────── */

const cuenta = (rs, f) => wilson(rs.filter(f).length, rs.length);
function recuento(listas, tope) {
  const n = new Map();
  listas.forEach(l => new Set(l).forEach(x => n.set(x, (n.get(x) || 0) + 1)));
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, tope);
}

/** Las mismas consultas a los mismos asistentes, en el último día anterior con datos. */
function tendencia(libres, historial, hoy) {
  const clave = (r) => r.proveedor + '\n' + r.consulta;
  const actuales = new Set(libres.map(clave));
  const antes = historial.filter(r => !r.error && !r.conMarca && r.fecha && r.fecha.slice(0, 10) !== hoy && actuales.has(clave(r)));
  if (!antes.length) return null;
  const dia = antes.map(r => r.fecha.slice(0, 10)).sort().pop();
  const previos = antes.filter(r => r.fecha.startsWith(dia));
  const comunes = new Set(previos.map(clave));
  const ahora = libres.filter(r => comunes.has(clave(r)));
  const a = cuenta(previos, r => r.mencionada), b = cuenta(ahora, r => r.mencionada);
  const modelos = (rs) => [...new Set(rs.map(r => r.modelo).filter(Boolean))].sort().join(', ');
  return { desde: dia, antes: a, ahora: b, ...diferencia(b.k, b.n, a.k, a.n), modelosAntes: modelos(previos), modelosAhora: modelos(ahora) };
}

/**
 * @param {object} op { marca, alias:[], dominio, categoria, zona, consultas:[], competidores:[], proveedores:[], repeticiones, concurrencia, historial, pais, ciudad }
 */
async function visibilidadIA(op, progreso = () => {}) {
  const hallazgos = [];
  const h = (id, severidad, detalle = '') => hallazgos.push({ id, severidad, detalle, url: 'Asistentes de IA' });
  const marcas = [op.marca, ...(op.alias || [])].filter(Boolean);
  const dominio = limpiarDominio(op.dominio);
  const textos = [...new Set(((op.consultas && op.consultas.length) ? op.consultas : plantillaConsultas(op)).map(t => t.trim()).filter(Boolean))];
  const elegidos = (op.proveedores && op.proveedores.length ? op.proveedores : Object.keys(PROVEEDORES)).filter(p => PROVEEDORES[p]);
  const activos = elegidos.filter(p => op.forzar || PROVEEDORES[p].disponible());

  if (!marcas.length) throw new Error('La visibilidad en IA necesita el nombre de la marca (--marca)');
  if (!textos.length) throw new Error('Indica las consultas (--consultas archivo.txt) o una categoría (--categoria "consultor SEO") para generarlas');
  const consultas = textos.map(texto => ({ texto, conMarca: marcas.some(m => nombra(texto, m, { exigente: false })) || escribe(texto, dominio) }));
  const lugar = op.pais || op.ciudad ? { pais: op.pais || null, ciudad: op.ciudad || null } : null;
  if (!activos.length) {
    h('ia-sin-proveedores', 'info', 'Configura al menos una clave: ' + elegidos.map(p => `${PROVEEDORES[p].nombre} → ${PROVEEDORES[p].requisito}`).join(' · '));
    return { hallazgos, datos: { registros: [], consultas, proveedores: [], lugar } };
  }

  const previo = leerHistorial(op.historial);
  if (op.historial) fs.mkdirSync(path.dirname(path.resolve(op.historial)), { recursive: true });
  const fecha = new Date().toISOString();
  const registros = await preguntar({ activos, consultas, repeticiones: Math.max(1, Math.floor(op.repeticiones) || 1), concurrencia: Math.max(1, op.concurrencia || 2), fecha, marcas, op, progreso });

  const validos = registros.filter(r => !r.error);
  const errores = registros.filter(r => r.error);
  if (errores.length) h('ia-error', 'info', `${errores.length} sin respuesta. ` + [...new Set(errores.map(e => `${e.herramienta}: ${e.error}`))].slice(0, 4).join(' · '));

  const libres = validos.filter(r => !r.conMarca), sobreMarca = validos.filter(r => r.conMarca);
  const resumir = (rs) => ({ n: rs.length, menciones: cuenta(rs, r => r.mencionada), citas: cuenta(rs, r => r.citada), leidas: cuenta(rs, r => r.leida) });
  const preguntada = (rs) => ({ n: rs.length, citas: rs.filter(r => r.citada).length, sinInformacion: rs.filter(r => r.sinInformacion).length });
  const proveedores = activos.map(id => {
    const de = (rs) => rs.filter(r => r.proveedor === id);
    const todos = de(validos);
    return { id, proveedor: PROVEEDORES[id].nombre, modelos: [...new Set(todos.map(r => r.modelo))], respuestas: todos.length, sinBuscar: todos.filter(r => !r.busco).length, ...resumir(de(libres)), marca: preguntada(de(sobreMarca)) };
  }).filter(x => x.respuestas);
  const total = resumir(libres);
  const competidores = (op.competidores || []).map(c => c.nombre || [].concat(c)[0]);
  const frecuencias = !total.n ? [] : [{ nombre: op.marca, propia: true, ...total.menciones }, ...competidores.map(nombre => ({ nombre, ...cuenta(libres, r => r.competidores.includes(nombre)) }))].sort((a, b) => b.k - a.k);
  const busquedas = recuento(libres.map(r => r.busquedas), 15).map(([texto, n]) => ({ texto, n }));
  const fuentes = recuento(libres.map(r => r.fuentes), 15).map(([sitio, n]) => ({ dominio: sitio, n, propia: esDe(sitio, dominio) }));
  let evolucion = null;

  if (total.n) {
    const m = total.menciones;
    const porAsistente = proveedores.filter(p => p.n).map(p => `${p.proveedor}: ${p.menciones.k} de ${p.n}`).join(' · ');
    if (!m.k) h('ia-sin-menciones', m.sup <= 0.2 ? 'alto' : 'medio', `0 de ${m.n} respuestas nombran la marca cuando no se pregunta por ella. Con esta muestra, la frecuencia real podría llegar al ${pct(m.sup)}. ${porAsistente}`);
    else h('ia-visibilidad', 'info', `${frecuencia(m)} respuestas nombran la marca sin que se pregunte por ella. ${porAsistente}`);
    if (m.k && !total.citas.k) h('ia-mencion-sin-enlace', 'bajo', `Te nombran en ${m.k} respuestas y ninguna cita ${dominio || 'tu web'} como fuente.`);
    if ((m.sup - m.inf) / 2 > MARGEN) {
      const n = muestraPara(MARGEN);
      h('ia-muestra-corta', 'info', `Con ${m.n} respuestas el margen es de ±${Math.round((m.sup - m.inf) * 50)} puntos. Para que no pase de ±${MARGEN * 100} hacen falta unas ${n}: con estas consultas y asistentes, --repeticiones ${Math.ceil(n / (consultas.filter(c => !c.conMarca).length * proveedores.length))}.`);
    }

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

    evolucion = tendencia(libres, previo, fecha.slice(0, 10));
    if (evolucion) {
      const e = evolucion;
      const cambio = `Del ${pct(e.antes.p)} al ${pct(e.ahora.p)} de las respuestas desde el ${new Date(e.desde + 'T12:00:00Z').toLocaleDateString('es-ES')} (${e.antes.k} de ${e.antes.n} → ${e.ahora.k} de ${e.ahora.n}).`;
      const otroModelo = e.modelosAntes && e.modelosAntes !== e.modelosAhora ? ` Ha cambiado el modelo (${e.modelosAntes} → ${e.modelosAhora}): parte de la diferencia puede venir de ahí.` : '';
      h('ia-tendencia', !e.clara ? 'info' : e.dif < 0 ? 'medio' : 'ok', cambio + (e.clara ? '' : ' La diferencia cabe en el azar: no es una tendencia.') + otroModelo);
    }
    if (fuentes.length) h('ia-fuentes-citadas', 'info', fuentes.slice(0, 8).map(f => `${f.dominio} (${f.n})`).join(' · '));
    if (busquedas.length) h('ia-busquedas-internas', 'info', busquedas.slice(0, 8).map(b => `«${b.texto}» (${b.n})`).join(' · '));
  }

  if (sobreMarca.length && dominio) {
    const p = preguntada(sobreMarca);
    if (!p.citas) h('ia-marca-sin-web', 'medio', `${p.n} respuestas a preguntas sobre la marca y ninguna usa ${dominio} como fuente.${p.sinInformacion ? ` En ${p.sinInformacion}, el asistente dice que no encuentra información.` : ''}`);
  }
  const leidas = validos.filter(r => r.leida), sinCitar = leidas.filter(r => !r.citada);
  if (sinCitar.length) {
    h('ia-leida-no-citada', sinCitar.length === leidas.length ? 'bajo' : 'info', `En ${sinCitar.length} de ${leidas.length} respuestas consultaron tu web y no la citaron: ${recuento(sinCitar.map(r => r.paginas), 4).map(([u]) => u.replace(/^https?:\/\/(www\.)?/, '')).join(', ')}`);
  }
  const sinBuscar = validos.filter(r => !r.busco).length;
  if (sinBuscar) h('ia-sin-busqueda', 'info', `${sinBuscar} de ${validos.length} respuestas se dieron de memoria, sin consultar la web.`);

  return { hallazgos, datos: { registros, consultas, proveedores, total, frecuencias, busquedas, fuentes, tendencia: evolucion, lugar } };
}

module.exports = { visibilidadIA, analizarRespuesta, plantillaConsultas, PROVEEDORES, proveedores: clientes };
