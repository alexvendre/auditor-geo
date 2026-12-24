'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const IA = require('../src/ia');

const respuesta = (cuerpo, status = 200, cabeceras = {}) => new Response(typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo), { status, headers: cabeceras });
/** fetch simulado: devuelve las respuestas en orden (la última se repite) y guarda lo que se pidió. */
function red(...respuestas) {
  const pedidas = [];
  const f = async (url, op) => {
    pedidas.push({ url, cabeceras: op.headers, cuerpo: JSON.parse(op.body) });
    const r = respuestas[Math.min(pedidas.length, respuestas.length) - 1];
    return typeof r === 'function' ? r() : respuesta(r);
  };
  f.pedidas = pedidas;
  return f;
}
const pplx = (texto, fuentes = [], citadas = []) => ({ object: 'response', status: 'completed', model: 'perplexity/sonar', output: [
  ...(fuentes.length ? [{ type: 'search_results', queries: ['consultor seo sabadell'], results: fuentes.map((url, i) => ({ id: i + 1, url, title: 'T' + i, snippet: '' })) }] : []),
  { type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text: texto, annotations: citadas.map(url => ({ type: 'url_citation', url, title: '' })) }] }
] });

/* ── Lectura de una respuesta ── */
const leer = (texto, citas = [], consultadas = [], op = {}) => IA.analizarRespuesta({ texto, citas: citas.map(url => ({ url })), consultadas: consultadas.map(url => ({ url })) }, { marcas: ['Alex Vendrell'], dominio: 'alexvendrell.com', ...op });

test('ia: distingue citar una web de haberla leído sin citarla', () => {
  const citada = leer('Te recomiendo a Alex Vendrell o a SEO Bros.', ['https://otra.com/x', 'https://www.alexvendrell.com/seo/'], ['https://otra.com/x', 'https://www.alexvendrell.com/seo/'], { competidores: ['SEO Bros', 'Nadie'] });
  assert.deepEqual([citada.mencionada, citada.citada, citada.leida], [true, true, true]);
  assert.deepEqual(citada.competidores, ['SEO Bros']);
  const soloLeida = leer('Te recomiendo SEO Bros.', ['https://otra.com/x'], ['https://otra.com/x', 'https://alexvendrell.com/']);
  assert.deepEqual([soloLeida.mencionada, soloLeida.citada, soloLeida.leida], [false, false, true]);
});

test('ia: no confunde un dominio parecido con el propio', () => {
  assert.equal(leer('Mira https://mialexvendrell.com/', ['https://mialexvendrell.com/']).citada, false);
  assert.equal(leer('Está en alexvendrell.com.ar').citada, false);
  assert.equal(leer('Visita www.alexvendrell.com.').citada, true);
  assert.equal(leer('', ['https://blog.alexvendrell.com/x']).citada, true);
});

test('ia: no confunde la marca con una palabra contenida en otra ni con el nombre común', () => {
  const nexo = (t, marcas = ['Nexo']) => leer(t, [], [], { marcas, dominio: 'nexo.es' }).mencionada;
  assert.equal(leer('Las auditorías de Alexandra son buenas', [], [], { marcas: ['Alex'], dominio: 'alex.com' }).mencionada, false);
  assert.equal(nexo('El contenido es el nexo entre la web y el cliente.'), false);
  assert.equal(nexo('Una opción es **Nexo**, en Terrassa.'), true);
  assert.equal(nexo('Me gusta adidas para correr.', ['adidas']), true, 'si la marca se escribe en minúscula, vale la minúscula');
  assert.equal(leer('Àlex Vendrell trabaja en Sabadell').mencionada, true);
});

test('ia: las fuentes de Gemini se identifican por su dominio, no por la redirección de Google', () => {
  const a = IA.analizarRespuesta({ texto: 'x', citas: [{ url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', titulo: 'habitissimo.es' }, { url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/def', titulo: 'alexvendrell.com' }], consultadas: [] },
    { marcas: ['Alex Vendrell'], dominio: 'alexvendrell.com' });
  assert.deepEqual(a.fuentes, ['habitissimo.es', 'alexvendrell.com']);
  assert.equal(a.citada, true);
});

/* ── Proveedores: qué se pide y qué se lee ── */
test('ia: OpenAI indica la ubicación, pide las fuentes consultadas y no guarda la respuesta', async () => {
  const f = red({ model: 'gpt-6.3-astra-2026-12-11', status: 'completed', output: [
    { type: 'web_search_call', status: 'completed', action: { type: 'search', queries: ['consultor seo sabadell'], sources: [{ type: 'url', url: 'https://a.com' }, { type: 'url', url: 'https://b.com' }] } },
    { type: 'message', content: [{ type: 'output_text', text: 'Hola', annotations: [{ type: 'url_citation', url: 'https://a.com', title: 'A' }] }] }
  ] });
  const r = await IA.proveedores.openai('q', { fetch: f, pais: 'ES', ciudad: 'Sabadell' });
  const c = f.pedidas[0].cuerpo;
  assert.deepEqual(c.tools, [{ type: 'web_search', user_location: { type: 'approximate', country: 'ES', city: 'Sabadell' } }]);
  assert.deepEqual([c.include, c.store], [['web_search_call.action.sources'], false]);
  assert.deepEqual([r.texto, r.citas.map(x => x.url), r.consultadas.map(x => x.url), r.busquedas, r.modelo], ['Hola', ['https://a.com'], ['https://a.com', 'https://b.com'], ['consultor seo sabadell'], 'gpt-6.3-astra-2026-12-11']);
});

test('ia: sin país, OpenAI no busca como si el cliente estuviera en Estados Unidos', async () => {
  const f = red({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'x' }] }] });
  await IA.proveedores.openai('q', { fetch: f });
  assert.deepEqual(f.pedidas[0].cuerpo.tools[0].user_location, { type: 'approximate' });
});

test('ia: ningún proveedor usa por defecto un modelo o una dirección retirados', async () => {
  const f = red({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: 'x' }] }] });
  await IA.proveedores.openai('q', { fetch: f });
  assert.notEqual(f.pedidas[0].cuerpo.model, 'gpt-5');
  await IA.proveedores.perplexity('q', { fetch: f });
  assert.match(f.pedidas[1].url, /\/v1\/responses$/);
  const g = red({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'x' }] } }] });
  await IA.proveedores.gemini('q', { fetch: g });
  assert.match(g.pedidas[0].url, /models\/gemini-flash-latest:generateContent$/);
});

test('ia: Perplexity separa lo citado de lo consultado, con anotaciones o con marcas [n]', async () => {
  const f = red(pplx('Hola', ['https://a.com', 'https://b.com'], ['https://b.com']));
  const r = await IA.proveedores.perplexity('q', { fetch: f, pais: 'ES' });
  assert.deepEqual(f.pedidas[0].cuerpo.tools, [{ type: 'web_search', user_location: { country: 'ES' } }]);
  assert.deepEqual([r.citas.map(c => c.url), r.consultadas.map(c => c.url), r.busquedas], [['https://b.com'], ['https://a.com', 'https://b.com'], ['consultor seo sabadell']]);
  const marcas = await IA.proveedores.perplexity('q', { fetch: red(pplx('La mejor es B [2].', ['https://a.com', 'https://b.com'])) });
  assert.deepEqual(marcas.citas.map(c => c.url), ['https://b.com']);
});

test('ia: Gemini cuenta como citadas las fuentes que sostienen alguna frase', async () => {
  const chunk = (uri, title) => ({ web: { uri, title } });
  const r = await IA.proveedores.gemini('q', { fetch: red({ modelVersion: 'gemini-3.8-flash', candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'pensando', thought: true }, { text: 'Ho' }, { text: 'la' }] },
    groundingMetadata: { webSearchQueries: ['seo sabadell'], groundingChunks: [chunk('https://r/1', 'c.com'), chunk('https://r/2', 'd.com')], groundingSupports: [{ groundingChunkIndices: [1] }] } }] }) });
  assert.deepEqual([r.texto, r.citas.map(c => c.titulo), r.consultadas.map(c => c.titulo), r.busquedas, r.modelo], ['Hola', ['d.com'], ['c.com', 'd.com'], ['seo sabadell'], 'gemini-3.8-flash']);
});

const claudeFalso = (...rs) => { const pedidas = []; return { pedidas, beta: { messages: { create: async (req) => { pedidas.push(structuredClone(req)); return rs[Math.min(pedidas.length, rs.length) - 1]; } } } }; };
const buscar = (q, ...urls) => [{ type: 'server_tool_use', name: 'web_search', input: { query: q } }, { type: 'web_search_tool_result', content: urls.map(url => ({ type: 'web_search_result', url, title: '' })) }];
const frase = (text, ...urls) => ({ type: 'text', text, citations: urls.map(url => ({ type: 'web_search_result_location', url, title: '' })) });

test('ia: Claude conserva lo que leyó y escribió antes de una pausa', async () => {
  const cliente = claudeFalso(
    { stop_reason: 'pause_turn', model: 'claude-opus-5-6', container: { id: 'c1' }, content: [...buscar('seo sabadell', 'https://a.com', 'https://b.com'), frase('Primera parte. ', 'https://a.com')] },
    { stop_reason: 'end_turn', model: 'claude-opus-5-6', content: [...buscar('opiniones', 'https://d.com'), frase('Segunda.', 'https://d.com')] });
  const r = await IA.proveedores.claude('q', { cliente, pais: 'ES', ciudad: 'Sabadell' });
  assert.equal(r.texto, 'Primera parte. Segunda.');
  assert.deepEqual([r.citas.map(c => c.url), r.consultadas.map(c => c.url), r.busquedas], [['https://a.com', 'https://d.com'], ['https://a.com', 'https://b.com', 'https://d.com'], ['seo sabadell', 'opiniones']]);
  const [una, dos] = cliente.pedidas;
  assert.equal(una.model, 'claude-opus-5-6');
  assert.deepEqual([una.tools[0].type, una.tools[0].user_location], ['web_search_20260318', { type: 'approximate', country: 'ES', city: 'Sabadell' }]);
  assert.deepEqual([dos.messages.length, dos.messages[1].role, dos.container], [2, 'assistant', 'c1']);
});

test('ia: Claude no da por buena una búsqueda fallida, un rechazo ni un turno sin acabar', async () => {
  const con = (...rs) => IA.proveedores.claude('q', { cliente: claudeFalso(...rs) });
  await assert.rejects(con({ stop_reason: 'end_turn', content: [{ type: 'server_tool_use', name: 'web_search', input: { query: 'x' } }, { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } }, frase('De memoria.')] }), /búsqueda.*unavailable/i);
  await assert.rejects(con({ stop_reason: 'refusal', stop_details: { category: 'cyber' }, content: [] }), /declin/i);
  await assert.rejects(con({ stop_reason: 'pause_turn', content: buscar('x', 'https://a.com') }), /sin terminar/i);
  await assert.rejects(con({ stop_reason: 'max_tokens', content: [frase('A medias')] }), /cortada/i);
});

test('ia: una respuesta cortada o bloqueada no entra en la muestra', async () => {
  const mensaje = { type: 'message', content: [{ type: 'output_text', text: 'A medias' }] };
  await assert.rejects(IA.proveedores.openai('q', { fetch: red({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [mensaje] }) }), /cortada.*max_output_tokens/i);
  await assert.rejects(IA.proveedores.openai('q', { fetch: red({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No puedo' }] }] }) }), /declin/i);
  await assert.rejects(IA.proveedores.perplexity('q', { fetch: red({ status: 'failed', error: { message: 'sin saldo' }, output: [] }) }), /sin saldo/);
  await assert.rejects(IA.proveedores.gemini('q', { fetch: red({ candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: 'A med' }] } }] }) }), /cortada/i);
  await assert.rejects(IA.proveedores.gemini('q', { fetch: red({ promptFeedback: { blockReason: 'SAFETY' } }) }), /declin.*SAFETY/i);
});

test('ia: reintenta cuando el servicio está saturado y no cuando la clave es mala', async () => {
  const f = red(() => respuesta('lleno', 429, { 'retry-after': '0' }), pplx('Hola'));
  assert.equal((await IA.proveedores.perplexity('q', { fetch: f })).texto, 'Hola');
  const mala = red(() => respuesta('clave incorrecta', 401));
  await assert.rejects(IA.proveedores.perplexity('q', { fetch: mala }), /401/);
  assert.equal(mala.pedidas.length, 1);
});

/* ── Medición ── */
const ids = (r) => r.hallazgos.map(h => h.id);
const de = (r, id) => r.hallazgos.filter(h => h.id === id);
/** Mide con Perplexity simulado: `segun(consulta, n)` devuelve la respuesta. */
function medir(segun, op = {}) {
  const veces = {};
  const f = async (url, o) => { const q = JSON.parse(o.body).input; veces[q] = (veces[q] || 0) + 1; const r = segun(q, veces[q]); return r instanceof Response ? r : respuesta(r); };
  return IA.visibilidadIA({ marca: 'Alex Vendrell', dominio: 'alexvendrell.com', consultas: ['a', 'b'], proveedores: ['perplexity'], forzar: true, fetch: f, ...op });
}
const temporal = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ia-')), 'ia.jsonl');

test('ia: sin claves no consulta nada y explica qué configurar', async () => {
  const claves = ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'ANTHROPIC_PROFILE', 'PERPLEXITY_API_KEY', 'GEMINI_API_KEY'];
  const guardadas = Object.fromEntries(claves.map(k => [k, process.env[k]]));
  claves.forEach(k => delete process.env[k]);
  try {
    const r = await IA.visibilidadIA({ marca: 'X', categoria: 'consultor SEO', proveedores: ['chatgpt', 'perplexity', 'gemini'] });
    assert.deepEqual(ids(r), ['ia-sin-proveedores']);
  } finally { claves.forEach(k => { if (guardadas[k] !== undefined) process.env[k] = guardadas[k]; }); }
});

test('ia: repetir el nombre que se le acaba de preguntar no cuenta como mención', async () => {
  const r = await medir(q => pplx(q.includes('Alex') ? 'No he encontrado información sobre Alex Vendrell.' : 'Te recomiendo SEO Bros.'), { consultas: ['¿Quién es Alex Vendrell?', 'Recomiéndame un consultor SEO'] });
  assert.ok(ids(r).includes('ia-sin-menciones'), JSON.stringify(r.hallazgos));
  assert.deepEqual([r.datos.total.n, r.datos.total.menciones.k], [1, 0]);
  const p = r.datos.proveedores[0];
  assert.deepEqual([p.marca.n, p.marca.sinInformacion], [1, 1]);
});

test('ia: con pocas respuestas avisa del margen y no lo da por urgente', async () => {
  const corta = await medir(() => pplx('SEO Bros.'), { repeticiones: 2 });
  assert.equal(de(corta, 'ia-sin-menciones')[0].severidad, 'medio');
  assert.match(de(corta, 'ia-sin-menciones')[0].detalle, /0 de 4 .*49 %/);
  assert.ok(ids(corta).includes('ia-muestra-corta'));
  const larga = await medir(() => pplx('SEO Bros.'), { repeticiones: 20 });
  assert.equal(de(larga, 'ia-sin-menciones')[0].severidad, 'alto');
  assert.ok(!ids(larga).includes('ia-muestra-corta'));
});

test('ia: la frecuencia se da con su margen', async () => {
  const r = await medir((q, n) => pplx(n <= 2 ? 'Prueba con Alex Vendrell.' : 'Prueba con otro.'), { repeticiones: 10 });
  const d = de(r, 'ia-visibilidad')[0].detalle;
  assert.match(d, /4 de 20/); assert.match(d, /20 %/); assert.match(d, /entre el 8 % y el 42 %/);
});

test('ia: avisa si al preguntar por la marca nadie usa su web', async () => {
  const mal = await medir(() => pplx('Alex Vendrell es un consultor.', ['https://linkedin.com/in/x'], ['https://linkedin.com/in/x']), { consultas: ['¿Quién es Alex Vendrell?'] });
  assert.equal(de(mal, 'ia-marca-sin-web').length, 1);
  assert.ok(!ids(mal).includes('ia-sin-menciones'), 'sin consultas de descubrimiento no hay nada que decir sobre menciones');
  const bien = await medir(() => pplx('Alex Vendrell es un consultor.', ['https://alexvendrell.com/'], ['https://alexvendrell.com/']), { consultas: ['¿Quién es Alex Vendrell?'] });
  assert.ok(!ids(bien).includes('ia-marca-sin-web'));
});

test('ia: detecta que leen la web y no la citan', async () => {
  const r = await medir(() => pplx('SEO Bros.', ['https://alexvendrell.com/seo/', 'https://a.com'], ['https://a.com']));
  assert.match(de(r, 'ia-leida-no-citada')[0].detalle, /2 de 2/);
  assert.match(de(r, 'ia-leida-no-citada')[0].detalle, /alexvendrell\.com\/seo\//);
});

test('ia: un competidor solo va por delante si la diferencia no cabe en el azar', async () => {
  const claro = await medir(() => pplx('SEO Bros.'), { repeticiones: 6, competidores: ['SEO Bros'] });
  assert.equal(de(claro, 'ia-competidores-delante')[0].severidad, 'medio');
  const dudoso = await medir((q, n) => pplx(n === 1 ? 'SEO Bros.' : 'Otro.'), { repeticiones: 2, competidores: ['SEO Bros'] });
  assert.equal(de(dudoso, 'ia-competidores-delante')[0].severidad, 'info');
  assert.match(de(dudoso, 'ia-competidores-delante')[0].detalle, /azar/);
});

test('ia: recoge las búsquedas que hace el asistente por dentro', async () => {
  const r = await medir(() => pplx('SEO Bros.', ['https://a.com']));
  assert.deepEqual(r.datos.busquedas, [{ texto: 'consultor seo sabadell', n: 2 }]);
  assert.equal(de(r, 'ia-busquedas-internas').length, 1);
});

test('ia: si la clave falla deja de preguntar a ese asistente y sigue con los demás', async () => {
  let intentos = 0;
  const f = async (url) => {
    if (url.includes('openai')) { intentos++; return respuesta('clave incorrecta', 401); }
    return respuesta(pplx('Alex Vendrell'));
  };
  const r = await IA.visibilidadIA({ marca: 'Alex Vendrell', dominio: 'alexvendrell.com', consultas: ['a', 'b', 'c'], repeticiones: 3, concurrencia: 1, proveedores: ['chatgpt', 'perplexity'], forzar: true, fetch: f });
  assert.equal(intentos, 1);
  assert.equal(r.datos.total.n, 9);
  assert.equal(de(r, 'ia-error').length, 1);
});

test('ia: guarda cada respuesta en cuanto llega, porque ya está pagada', async () => {
  const historial = temporal();
  const lineas = [];
  await medir(() => { lineas.push(fs.existsSync(historial) ? fs.readFileSync(historial, 'utf8').trim().split('\n').length : 0); return pplx('Alex Vendrell'); }, { historial, concurrencia: 1, consultas: ['a', 'b', 'c'] });
  assert.deepEqual(lineas, [0, 1, 2]);
  const guardada = JSON.parse(fs.readFileSync(historial, 'utf8').split('\n')[0]);
  assert.deepEqual([guardada.consulta, guardada.mencionada, guardada.respuesta], ['a', true, 'Alex Vendrell']);
});

test('ia: compara con la medición anterior sin llamar tendencia al ruido', async () => {
  const con = async (antes, ahora, modelo = 'perplexity/sonar') => {
    const historial = temporal();
    fs.writeFileSync(historial, Array.from({ length: 20 }, (_, i) => JSON.stringify({ fecha: '2026-11-01T10:00:00Z', proveedor: 'perplexity', modelo, consulta: i % 2 ? 'a' : 'b', conMarca: false, mencionada: i < antes })).join('\n') + '\n');
    let n = 0;
    return medir(() => pplx(n++ < ahora ? 'Alex Vendrell' : 'Otro'), { historial, repeticiones: 10 });
  };
  const baja = de(await con(16, 3), 'ia-tendencia')[0];
  assert.equal(baja.severidad, 'medio');
  assert.match(baja.detalle, /80 % al 15 %/);
  const igual = de(await con(10, 8), 'ia-tendencia')[0];
  assert.equal(igual.severidad, 'info');
  assert.match(igual.detalle, /azar/);
  assert.match(de(await con(16, 3, 'sonar-antiguo'), 'ia-tendencia')[0].detalle, /modelo/);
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
  const segun = (q, n) => q.includes('Alex') ? pplx('Alex Vendrell es <b>consultor</b>.', ['https://linkedin.com/in/x'], ['https://linkedin.com/in/x'])
    : pplx(n <= 2 ? 'Prueba con Alex Vendrell o con SEO Bros.' : 'Prueba con SEO Bros.', ['https://alexvendrell.com/seo/', 'https://a.com'], ['https://a.com']);
  const { hallazgos, datos } = await medir(segun, { consultas: ['a', 'b', '¿Quién es Alex Vendrell?'], repeticiones: 10, competidores: ['SEO Bros'], pais: 'ES', ciudad: 'Sabadell' });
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
  assert.match(seccion, /Sabadell, ES/);
  assert.match(seccion, /perplexity\/sonar/);
  assert.match(seccion, /consultor seo sabadell/);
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
  assert.ok(!md.includes('No consulta a los asistentes'), 'acaba de consultarlos');
  const t = require('../src/report/terminal').terminal(inf, { color: false });
  assert.match(t, /Alex Vendrell.*4 de 20.*8–42 %/);
});

test('ia: el informe no se rompe si solo se pregunta por la marca o si todo falla', async () => {
  const { construir } = require('../src/informe');
  const base = { meta: { titulo: 'x', fecha: '2026-12-24T10:00:00Z', duracionS: 1, version: '0', modulos: { ia: true }, opciones: {} }, paginas: [], sitio: {}, avisos: [] };
  for (const r of [await medir(() => pplx('Alex Vendrell'), { consultas: ['¿Quién es Alex Vendrell?'] }), await medir(() => respuesta('no', 401))]) {
    const inf = construir({ ...base, hallazgos: r.hallazgos.map(h => ({ ...h, area: 'ia' })), ia: r.datos });
    for (const [f, n] of [['html', 'html'], ['markdown', 'markdown'], ['terminal', 'terminal']]) {
      const s = require('../src/report/' + f)[n](inf, {});
      assert.ok(!/undefined|NaN|\[object/.test(s), `${f}: ${(/.{60}(undefined|NaN|\[object).{30}/.exec(s) || [''])[0]}`);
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
