'use strict';
/**
 * Cómo se pregunta a cada asistente y cómo se lee lo que contesta.
 *
 * Todos devuelven lo mismo: el texto, las fuentes que cita, las que ha consultado aunque
 * no las cite, las búsquedas que ha lanzado por dentro y el modelo que ha respondido.
 * Una respuesta cortada, rechazada o con la búsqueda averiada lanza un error: contarla
 * como «no te menciona» falsearía la medición.
 *
 * Los formatos salen de los SDK oficiales de cada empresa (openai 7.82, @google/genai 3.12,
 * @perplexity-ai/perplexity_ai 0.47 y @anthropic-ai/sdk 1.25; diciembre de 2026).
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const dormir = (ms) => new Promise(ok => setTimeout(ok, ms));

/** Quita la marca de campaña que algunos asistentes añaden a los enlaces. */
function fuente(url, titulo) {
  return { url: String(url || '').replace(/([?&])utm_[a-z]+=[^&#]*&?/gi, '$1').replace(/[?&](?=#|$)/, ''), titulo: titulo || '' };
}
const unicas = (lista) => { const vistas = new Set(); return lista.filter(c => c.url && !vistas.has(c.url) && vistas.add(c.url)); };
const ubicacion = (op) => ({ ...(op.pais ? { country: op.pais } : {}), ...(op.ciudad ? { city: op.ciudad } : {}) });
const hayLugar = (op) => !!(op.pais || op.ciudad);

const declino = (motivo) => new Error('El modelo declinó responder' + (motivo ? ` (${motivo})` : ''));
const cortada = (motivo) => new Error(`Respuesta cortada (${motivo})`);

function resultado({ texto, citas, consultadas, busquedas, modelo }) {
  const c = unicas(citas), todas = unicas([...consultadas, ...c]);
  return { texto, citas: c, consultadas: todas, busquedas: [...new Set(busquedas.map(b => String(b).trim()).filter(Boolean))], busco: !!(busquedas.length || todas.length), modelo };
}

/* Solo se reintenta lo que el servicio ha rechazado antes de contestar: un corte a medias podría haberse cobrado ya. */
const REINTENTAR = new Set([429, 500, 502, 503, 504, 529]);

async function postJSON(url, cuerpo, cabeceras, fetchFn = fetch) {
  for (let intento = 0; ; intento++) {
    let r, txt;
    try {
      r = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/json', ...cabeceras }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(180000) });
      txt = await r.text();
    } catch (e) {
      throw new Error(e.name === 'TimeoutError' ? 'Sin respuesta en 3 minutos' : `Sin conexión (${(e.cause && e.cause.code) || e.message})`);
    }
    if (r.ok) return JSON.parse(txt);
    if (!REINTENTAR.has(r.status) || intento === 2) throw Object.assign(new Error(`HTTP ${r.status}: ${txt.slice(0, 200)}`), { status: r.status });
    const pedido = r.headers.get('retry-after');
    const segundos = pedido === null ? NaN : Number(pedido);
    await dormir(Number.isFinite(segundos) ? Math.min(segundos, 60) * 1000 : 2000 * 2 ** intento);
  }
}

/** OpenAI y Perplexity comparten el formato «responses». */
function comprobarEstado(d) {
  if (d.error || d.status === 'failed') throw new Error((d.error && d.error.message) || 'La API devolvió un fallo sin explicación');
  if (d.status && d.status !== 'completed') throw cortada((d.incomplete_details && d.incomplete_details.reason) || d.status);
}
function leerMensaje(item, citas) {
  let texto = '';
  for (const c of item.content || []) {
    if (c.type === 'refusal') throw declino();
    if (c.type !== 'output_text') continue;
    texto += c.text || '';
    (c.annotations || []).filter(a => a.url).forEach(a => citas.push(fuente(a.url, a.title)));
  }
  return texto;
}

/** OpenAI: API Responses con la herramienta web_search. */
async function openai(consulta, op = {}) {
  const modelo = op.modelo || process.env.OPENAI_MODEL || 'gpt-6.3-astra';
  const d = await postJSON((process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1') + '/responses', {
    model: modelo,
    input: consulta,
    store: false,
    include: ['web_search_call.action.sources'],
    // Si se omite user_location, OpenAI busca como si el usuario estuviera en Estados Unidos
    tools: [{ type: 'web_search', user_location: { type: 'approximate', ...ubicacion(op) } }]
  }, { authorization: `Bearer ${process.env.OPENAI_API_KEY}` }, op.fetch);
  comprobarEstado(d);
  const citas = [], consultadas = [], busquedas = [];
  let texto = '';
  for (const item of d.output || []) {
    if (item.type === 'message') texto += leerMensaje(item, citas);
    if (item.type === 'web_search_call' && item.action) {
      const a = item.action;
      if (a.type === 'search') busquedas.push(...(a.queries || (a.query ? [a.query] : [])));
      (a.sources || []).forEach(s => consultadas.push(fuente(s.url)));
      if (a.url) consultadas.push(fuente(a.url));
    }
  }
  return resultado({ texto, citas, consultadas, busquedas, modelo: d.model || modelo });
}

/** Perplexity: Agent API con el modelo Sonar (la antigua ruta /chat/completions perdió el soporte en septiembre de 2026). */
async function perplexity(consulta, op = {}) {
  const modelo = op.modelo || process.env.PERPLEXITY_MODEL || 'perplexity/sonar';
  const d = await postJSON((process.env.PERPLEXITY_BASE_URL || 'https://api.perplexity.ai') + '/v1/responses', {
    model: modelo,
    input: consulta,
    store: false,
    tools: [{ type: 'web_search', ...(hayLugar(op) ? { user_location: ubicacion(op) } : {}) }]
  }, { authorization: `Bearer ${process.env.PERPLEXITY_API_KEY}` }, op.fetch);
  comprobarEstado(d);
  const citas = [], consultadas = [], busquedas = [], porId = new Map();
  let texto = '';
  for (const item of d.output || []) {
    if (item.type === 'message') texto += leerMensaje(item, citas);
    if (item.type === 'search_results') {
      busquedas.push(...(item.queries || []));
      for (const s of item.results || []) {
        const x = fuente(s.url, s.title);
        consultadas.push(x);
        if (!porId.has(s.id)) porId.set(s.id, x);
      }
    }
  }
  // Sin anotaciones, las citas van en el texto como [1], [2]…
  if (!citas.length) for (const m of texto.matchAll(/\[(\d{1,3})\]/g)) if (porId.has(+m[1])) citas.push(porId.get(+m[1]));
  return resultado({ texto, citas, consultadas, busquedas, modelo: d.model || modelo });
}

/** Gemini con la Búsqueda de Google. El alias «latest» no caduca; el modelo real queda anotado en cada respuesta. */
async function gemini(consulta, op = {}) {
  const modelo = op.modelo || process.env.GEMINI_MODEL || 'gemini-flash-latest';
  const base = process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com/v1beta';
  const d = await postJSON(`${base}/models/${encodeURIComponent(modelo)}:generateContent`,
    { contents: [{ role: 'user', parts: [{ text: consulta }] }], tools: [{ google_search: {} }] },
    { 'x-goog-api-key': process.env.GEMINI_API_KEY }, op.fetch);
  const cand = (d.candidates || [])[0];
  if (!cand) throw declino((d.promptFeedback && d.promptFeedback.blockReason) || 'sin respuesta');
  if (cand.finishReason === 'MAX_TOKENS') throw cortada(cand.finishReason);
  if (cand.finishReason && cand.finishReason !== 'STOP') throw declino(cand.finishReason);
  const g = cand.groundingMetadata || {};
  // Las direcciones son redirecciones de Google: el dominio de la fuente viene en el título
  const trozos = (g.groundingChunks || []).map(c => c.web ? fuente(c.web.uri, c.web.title || c.web.domain) : null);
  const usados = new Set((g.groundingSupports || []).flatMap(s => s.groundingChunkIndices || []));
  return resultado({
    texto: ((cand.content && cand.content.parts) || []).filter(p => !p.thought).map(p => p.text || '').join(''),
    citas: trozos.filter((t, i) => t && usados.has(i)),
    consultadas: trozos.filter(Boolean),
    busquedas: g.webSearchQueries || [],
    modelo: d.modelVersion || modelo
  });
}

/** Claude con búsqueda web. Usa el SDK oficial, que se instala aparte. */
async function claude(consulta, op = {}) {
  let cliente = op.cliente;
  if (!cliente) {
    let Anthropic;
    try { Anthropic = require('@anthropic-ai/sdk'); } catch { throw Object.assign(new Error('Instala el SDK de Anthropic para usar Claude: npm install @anthropic-ai/sdk'), { status: 400 }); }
    cliente = new (Anthropic.default || Anthropic)();
  }
  const modelo = op.modelo || process.env.CLAUDE_MODEL || 'claude-opus-5-6';
  const peticion = {
    model: modelo,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium' },
    // «direct»: los resultados llegan enteros, sin filtrarlos antes con código, para ver todo lo que consulta
    tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: 5, allowed_callers: ['direct'], ...(hayLugar(op) ? { user_location: { type: 'approximate', ...ubicacion(op) } } : {}) }],
    messages: [{ role: 'user', content: consulta }]
  };
  // Con herramientas del servidor el turno puede pausarse: se reenvía tal cual para que siga, sin perder lo anterior
  const bloques = [];
  let r;
  for (let i = 0; i < 6; i++) {
    r = await cliente.beta.messages.create(peticion);
    bloques.push(...(r.content || []));
    if (r.stop_reason !== 'pause_turn') break;
    peticion.messages = [...peticion.messages, { role: 'assistant', content: r.content }];
    if (r.container) peticion.container = r.container.id;
  }
  if (r.stop_reason === 'refusal') throw declino(r.stop_details && r.stop_details.category);
  if (r.stop_reason === 'pause_turn') throw new Error('Respuesta sin terminar tras cinco reanudaciones');
  if (!['end_turn', 'stop_sequence'].includes(r.stop_reason)) throw cortada(r.stop_reason);

  const citas = [], consultadas = [], busquedas = [], fallos = [];
  let texto = '';
  for (const b of bloques) {
    if (b.type === 'text') {
      texto += b.text;
      (b.citations || []).forEach(c => c.url && citas.push(fuente(c.url, c.title)));
    }
    if (b.type === 'server_tool_use' && b.name === 'web_search' && b.input && b.input.query) busquedas.push(b.input.query);
    if (b.type === 'web_search_tool_result') {
      if (Array.isArray(b.content)) b.content.forEach(x => x.url && consultadas.push(fuente(x.url, x.title)));
      else if (b.content) fallos.push(b.content.error_code);
    }
  }
  if (fallos.length && !consultadas.length) throw new Error(`La búsqueda web falló (${fallos[0]})`);
  return resultado({ texto, citas, consultadas, busquedas, modelo: r.model || modelo });
}

/** El SDK de Anthropic también acepta la sesión que deja `ant auth login`. */
const sesionAnthropic = () => !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE)
  || fs.existsSync(path.join(os.homedir(), '.config', 'anthropic'));

const PROVEEDORES = {
  chatgpt: { nombre: 'ChatGPT (API de OpenAI)', fn: openai, disponible: () => !!process.env.OPENAI_API_KEY, requisito: 'OPENAI_API_KEY' },
  claude: { nombre: 'Claude (API de Anthropic)', fn: claude, disponible: sesionAnthropic, requisito: 'ANTHROPIC_API_KEY y npm install @anthropic-ai/sdk' },
  perplexity: { nombre: 'Perplexity (API)', fn: perplexity, disponible: () => !!process.env.PERPLEXITY_API_KEY, requisito: 'PERPLEXITY_API_KEY' },
  gemini: { nombre: 'Gemini (API de Google)', fn: gemini, disponible: () => !!process.env.GEMINI_API_KEY, requisito: 'GEMINI_API_KEY' }
};

module.exports = { PROVEEDORES, claude, openai, perplexity, gemini };
