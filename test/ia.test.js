'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const IA = require('../src/ia');

/* ── Lectura de una respuesta ── */
const leer = (texto, fuentes = [], op = {}) => IA.analizarRespuesta({ texto, fuentes }, { marcas: ['Alex Vendrell'], dominio: 'alexvendrell.com', ...op });

test('ia: reconoce la marca, la web citada y los competidores', () => {
  const r = leer('Te recomiendo a Alex Vendrell o a SEO Bros.', ['https://otra.com/x', 'https://www.alexvendrell.com/seo/'], { competidores: ['SEO Bros', 'Nadie'] });
  assert.deepEqual([r.mencionada, r.citada], [true, true]);
  assert.deepEqual(r.competidores, ['SEO Bros']);
  assert.deepEqual(r.fuentes, ['otra.com', 'alexvendrell.com']);
});

test('ia: si no se copiaron las fuentes, no se afirma que no citan la web', () => {
  assert.equal(leer('Te recomiendo SEO Bros.').citada, null);
  assert.equal(leer('Te recomiendo SEO Bros.', ['ninguna']).citada, false);
  assert.equal(leer('Mira [esta guía](https://otra.com/guia).').citada, false, 'un enlace en el texto ya es una fuente');
});

test('ia: no confunde un dominio parecido con el propio', () => {
  assert.equal(leer('Mira https://mialexvendrell.com/', ['https://mialexvendrell.com/']).citada, false);
  assert.equal(leer('Está en alexvendrell.com.ar').citada, null);
  assert.equal(leer('Visita www.alexvendrell.com.').citada, true);
  assert.equal(leer('', ['https://blog.alexvendrell.com/x']).citada, true);
});

test('ia: no confunde la marca con una palabra contenida en otra ni con el nombre común', () => {
  const nexo = (t, marcas = ['Nexo']) => leer(t, [], { marcas, dominio: 'nexo.es' }).mencionada;
  assert.equal(leer('Las auditorías de Alexandra son buenas', [], { marcas: ['Alex'], dominio: 'alex.com' }).mencionada, false);
  assert.equal(nexo('El contenido es el nexo entre la web y el cliente.'), false);
  assert.equal(nexo('Una opción es **Nexo**, en Terrassa.'), true);
  assert.equal(nexo('Me gusta adidas para correr.', ['adidas']), true, 'si la marca se escribe en minúscula, vale la minúscula');
  assert.equal(leer('Àlex Vendrell trabaja en Sabadell').mencionada, true);
});

/* ── La hoja: se crea, la rellena una persona y se vuelve a leer ── */
const BASE = { marca: 'Alex Vendrell', dominio: 'alexvendrell.com', consultas: ['a', 'b'], asistentes: ['ChatGPT'], repeticiones: 1, fecha: '2026-12-24' };
/** Rellena la hoja como lo haría una persona: responder(pregunta, n) → texto o { texto, fuentes }. */
function rellenar(op, responder) {
  let n = 0;
  return IA.crearHoja({ ...BASE, ...op }).replace(/\[PREGUNTA\]\n(.*)\n\[RESPUESTA\]\n\n\[FUENTES\]\n/g, (_, q) => {
    const r = responder(q, ++n); const { texto, fuentes = [] } = typeof r === 'string' ? { texto: r } : r;
    return `[PREGUNTA]\n${q}\n[RESPUESTA]\n${texto}\n[FUENTES]\n${fuentes.join('\n')}\n`;
  });
}
const medir = (responder, op = {}) => IA.visibilidadIA({ texto: rellenar(op, responder), historial: op.historial });
const ids = (r) => r.hallazgos.map(x => x.id);
const de = (r, id) => r.hallazgos.filter(x => x.id === id);
const temporal = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ia-')), 'ia.jsonl');

test('ia: el código no se conecta a ningún asistente ni pide claves', () => {
  const dir = path.join(__dirname, '..');
  const archivos = ['src', 'bin'].flatMap(d => fs.readdirSync(path.join(dir, d), { recursive: true }).map(f => path.join(dir, d, String(f)))).filter(f => /\.(js|html)$/.test(f));
  assert.ok(archivos.length > 15);
  for (const f of archivos) assert.doesNotMatch(fs.readFileSync(f, 'utf8'), /api\.openai\.com|api\.anthropic\.com|@anthropic-ai|api\.perplexity\.ai|generativelanguage|(?:OPENAI|ANTHROPIC|PERPLEXITY|GEMINI)_API_KEY/, f);
});

test('ia: la hoja trae cada pregunta para cada asistente y cada repetición', () => {
  const t = IA.crearHoja({ ...BASE, asistentes: ['ChatGPT', 'Gemini'], repeticiones: 3, competidores: ['SEO Bros'] });
  const h = IA.leerHoja(t);
  assert.equal(h.bloques.length, 12);
  assert.deepEqual([h.marca, h.dominio, h.fecha, h.competidores], ['Alex Vendrell', 'alexvendrell.com', '2026-12-24', ['SEO Bros']]);
  assert.deepEqual([...new Set(h.bloques.map(b => b.asistente))], ['ChatGPT', 'Gemini']);
  assert.match(t, /chat nuevo/i);
});

test('ia: lee respuestas largas, con saltos de Windows y con la palabra Fuentes dentro', () => {
  const t = rellenar({}, () => ({ texto: 'Primera línea.\n\nFuentes: varias\n=== nota ===\nAlex Vendrell.', fuentes: ['https://a.com/x', 'b.es'] })).replace(/\n/g, '\r\n');
  const [b] = IA.leerHoja('\uFEFF' + t).bloques;
  assert.match(b.respuesta, /Primera línea[\s\S]*Alex Vendrell\.$/);
  assert.deepEqual(b.fuentes, ['https://a.com/x', 'b.es']);
});

test('ia: lo que queda sin rellenar no entra en la muestra', async () => {
  const r = await medir((q, n) => n === 1 ? 'Alex Vendrell' : '');
  assert.equal(r.datos.total.n, 1);
  assert.match(de(r, 'ia-hoja-incompleta')[0].detalle, /1 de 2/);
  await assert.rejects(medir(() => ''), /ninguna respuesta/);
});

test('ia: repetir el nombre que se le acaba de preguntar no cuenta como mención', async () => {
  const r = await medir(q => q.includes('Alex') ? 'No he encontrado información sobre Alex Vendrell.' : 'Te recomiendo SEO Bros.', { consultas: ['¿Quién es Alex Vendrell?', 'Recomiéndame un consultor SEO'] });
  assert.ok(ids(r).includes('ia-sin-menciones'));
  assert.deepEqual([r.datos.total.n, r.datos.total.menciones.k], [1, 0]);
  assert.deepEqual([r.datos.asistentes[0].marca.n, r.datos.asistentes[0].marca.sinInformacion], [1, 1]);
});

test('ia: con pocas respuestas avisa del margen y no lo da por urgente', async () => {
  const corta = await medir(() => 'SEO Bros.', { repeticiones: 2 });
  assert.equal(de(corta, 'ia-sin-menciones')[0].severidad, 'medio');
  assert.match(de(corta, 'ia-sin-menciones')[0].detalle, /0 de 4 .*49 %/);
  assert.ok(ids(corta).includes('ia-muestra-corta'));
  const larga = await medir(() => 'SEO Bros.', { repeticiones: 20 });
  assert.equal(de(larga, 'ia-sin-menciones')[0].severidad, 'alto');
  assert.ok(!ids(larga).includes('ia-muestra-corta'));
});

test('ia: la frecuencia se da con su margen', async () => {
  const d = de(await medir((q, n) => n <= 4 ? 'Prueba con Alex Vendrell.' : 'Prueba con otro.', { repeticiones: 10 }), 'ia-visibilidad')[0].detalle;
  assert.match(d, /4 de 20/); assert.match(d, /entre el 8 % y el 42 %/);
});

test('ia: solo dice que nadie usa tu web si se copiaron las fuentes', async () => {
  const consultas = ['¿Quién es Alex Vendrell?'];
  const con = (fuentes) => medir(() => ({ texto: 'Alex Vendrell es un consultor.', fuentes }), { consultas });
  assert.equal(de(await con(['https://linkedin.com/in/x']), 'ia-marca-sin-web').length, 1);
  assert.equal(de(await con(['https://alexvendrell.com/']), 'ia-marca-sin-web').length, 0);
  const sin = await con([]);
  assert.equal(de(sin, 'ia-marca-sin-web').length, 0);
  assert.equal(de(sin, 'ia-fuentes-sin-anotar').length, 1);
});

test('ia: un competidor solo va por delante si la diferencia no cabe en el azar', async () => {
  const claro = await medir(() => 'SEO Bros.', { repeticiones: 6, competidores: ['SEO Bros'] });
  assert.equal(de(claro, 'ia-competidores-delante')[0].severidad, 'medio');
  const dudoso = await medir((q, n) => n === 1 ? 'SEO Bros.' : 'Otro.', { repeticiones: 2, competidores: ['SEO Bros'] });
  assert.equal(de(dudoso, 'ia-competidores-delante')[0].severidad, 'info');
  assert.match(de(dudoso, 'ia-competidores-delante')[0].detalle, /azar/);
});

test('ia: leer dos veces la misma hoja no duplica el historial', async () => {
  const historial = temporal();
  await medir(() => 'Alex Vendrell', { historial, repeticiones: 3 });
  await medir(() => 'Alex Vendrell', { historial, repeticiones: 3 });
  assert.equal(fs.readFileSync(historial, 'utf8').trim().split('\n').length, 6);
});

test('ia: compara con la medición anterior sin llamar tendencia al ruido', async () => {
  const con = async (antes, ahora) => {
    const historial = temporal();
    await medir((q, n) => n <= antes ? 'Alex Vendrell' : 'Otro', { historial, repeticiones: 10, fecha: '2026-11-01' });
    return medir((q, n) => n <= ahora ? 'Alex Vendrell' : 'Otro', { historial, repeticiones: 10 });
  };
  const baja = de(await con(16, 3), 'ia-tendencia')[0];
  assert.equal(baja.severidad, 'medio');
  assert.match(baja.detalle, /80 % al 15 %/);
  const igual = de(await con(10, 8), 'ia-tendencia')[0];
  assert.equal(igual.severidad, 'info');
  assert.match(igual.detalle, /azar/);
});

test('ia: desde la terminal se crea la hoja sin pisar otra y se mide al leerla', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ia-'));
  const hoja = path.join(dir, 'hoja.txt');
  const cli = (...a) => spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'auditor.js'), 'ia', ...a], { encoding: 'utf8', cwd: dir });
  const creada = cli('--marca', 'Alex Vendrell', '--dominio', 'alexvendrell.com', '--categoria', 'consultor SEO', '--hoja', hoja);
  assert.equal(creada.status, 0, creada.stderr);
  assert.match(creada.stdout, /15 respuestas/);
  assert.match(cli('--hoja', hoja).stderr, /ninguna respuesta/);
  fs.writeFileSync(hoja, fs.readFileSync(hoja, 'utf8').replace('[RESPUESTA]\n', '[RESPUESTA]\nPrueba con Alex Vendrell.\n'));
  const medida = cli('--hoja', hoja);
  assert.match(medida.stdout, /1 de 1/, medida.stderr);
});

test('ia: las consultas de ejemplo no nombran la marca salvo las que preguntan por ella', () => {
  const q = IA.plantillaConsultas({ marca: 'Alex Vendrell', categoria: 'consultor SEO', zona: 'Sabadell' });
  const sin = q.filter(x => !x.includes('Alex Vendrell'));
  assert.ok(sin.length >= 3 && q.length > sin.length);
  assert.ok(sin.every(x => x.includes('consultor SEO') && x.includes('Sabadell')));
  assert.ok(!sin.some(x => /los mejores consultor /.test(x)), 'gramática');
});

/* ── Informes ── */
async function informeIA() {
  const { hallazgos, datos } = await medir((q, n) => q.includes('Alex') ? { texto: 'Alex Vendrell es <b>consultor</b>.', fuentes: ['https://linkedin.com/in/x'] }
    : { texto: n <= 5 ? 'Prueba con Alex Vendrell o con SEO Bros.' : 'Prueba con SEO Bros.', fuentes: ['https://a.com'] }, { consultas: ['a', 'b', '¿Quién es Alex Vendrell?'], repeticiones: 10, competidores: ['SEO Bros'] });
  return informe(hallazgos, datos);
}
function informe(hallazgos, datos) {
  const { entrada } = require('../src/catalogo');
  return require('../src/informe').construir({
    meta: { titulo: 'Alex Vendrell', fecha: '2026-12-24T10:00:00Z', duracionS: 1, version: '0', modulos: { ia: true }, opciones: {} },
    hallazgos: hallazgos.map(h => ({ ...h, area: entrada(h.id).area })), paginas: [], sitio: {}, avisos: [], ia: datos
  });
}

test('ia: el informe HTML da la frecuencia con su margen y ninguna posición', async () => {
  const html = require('../src/report/html').html(await informeIA());
  const seccion = html.slice(html.indexOf('id="visibilidad-ia"'), html.indexOf('</section>', html.indexOf('id="visibilidad-ia"')));
  assert.match(seccion, /4 de 20/); assert.match(seccion, /20 de 20/);
  assert.match(seccion, /aria-label="20 %, entre el 8 % y el 42 %"/);
  assert.ok(seccion.indexOf('SEO Bros') < seccion.indexOf('4 de 20'), 'primero quien más sale');
  const respuestas = seccion.slice(seccion.indexOf('class="respuestas"'));
  assert.equal((respuestas.match(/<details/g) || []).length, 3, 'un desplegable por consulta');
  const sobreMarca = respuestas.slice(respuestas.indexOf('¿Quién es Alex Vendrell?'));
  assert.match(sobreMarca, /no cita tu web/); assert.ok(!sobreMarca.includes('no sales'), 'si se pregunta por ella, claro que sale');
  assert.ok(!/#\d|posici[oó]n/i.test(seccion.replace(/<[^>]+>/g, '')), 'sin posiciones');
  assert.ok(!seccion.includes('<b>consultor</b>') && seccion.includes('&lt;b&gt;consultor&lt;/b&gt;'), 'la respuesta es texto ajeno: se escapa');
});

test('ia: los informes de terminal y Markdown también dan el margen', async () => {
  const inf = await informeIA();
  const md = require('../src/report/markdown').markdown(inf);
  assert.match(md, /\| Alex Vendrell \(tu marca\) \| 4 de 20 \| 20 % \| 8–42 % \|/);
  assert.match(md, /\| SEO Bros \| 20 de 20 \| 100 % \| 84–100 % \|/);
  assert.match(require('../src/report/terminal').terminal(inf, { color: false }), /Alex Vendrell.*4 de 20.*8–42 %/);
});

test('ia: el informe no se rompe sin fuentes o si solo se pregunta por la marca', async () => {
  for (const r of [await medir(() => 'Alex Vendrell', { consultas: ['¿Quién es Alex Vendrell?'] }), await medir(() => 'Alex Vendrell')]) {
    const inf = informe(r.hallazgos, r.datos);
    for (const f of ['html', 'markdown', 'terminal']) {
      const s = require('../src/report/' + f)[f](inf, {});
      assert.ok(!/undefined|NaN|null|\[object/.test(s), `${f}: ${(/.{60}(undefined|NaN|null|\[object).{30}/.exec(s) || [''])[0]}`);
    }
  }
});

test('ia: los estilos de la sección no chocan con los del informe', () => {
  const fs = require('node:fs'), path = require('node:path');
  const clases = (css) => new Set([...css.matchAll(/\.([a-z][a-z0-9-]*)(?=[^{}]*\{)/g)].map(m => m[1]));
  const informe = clases(/<style>([\s\S]*?)<\/style>/.exec(fs.readFileSync(path.join(__dirname, '..', 'src', 'report', 'html.js'), 'utf8'))[1]);
  const compartidas = ['dim'];
  assert.deepEqual([...clases(require('../src/report/ia').CSS)].filter(c => informe.has(c) && !compartidas.includes(c)), []);
});
