'use strict';
/**
 * Análisis de registros de acceso del servidor: qué rastreadores (de IA y de
 * buscadores) visitan la web de verdad, qué páginas, con qué respuesta, y si
 * son quien dicen ser.
 *
 * Es la única prueba directa de rastreo. Todo lo demás (robots.txt, simular un
 * user-agent) dice si un bot PODRÍA entrar; los registros dicen si ENTRA.
 *
 * Formatos admitidos (también comprimidos en .gz):
 *  - Combined / Common Log Format (Apache, Nginx, la mayoría de alojamientos)
 *  - JSON por línea, con nombres de campo habituales (ip/remote_addr/user_ip,
 *    user_agent/ua, request_url/path/uri, status, date/timestamp/time)
 *
 * Privacidad: las IP se usan solo para verificar bots y nunca aparecen en el informe.
 */

const fs = require('fs');
const zlib = require('zlib');
const net = require('net');
const dnsPromesas = require('dns').promises;
const R = require('./robots');
const { pedir } = require('./http');

/** Agentes a contar: los de IA del catálogo, los que navegan por encargo y los buscadores clásicos como referencia. */
const AGENTES = [
  ...R.BOTS_IA.filter(b => b.tipo !== 'token').map(b => ({ token: b.token, tipo: b.tipo, empresa: b.empresa })),
  { token: 'Claude-Agent', tipo: 'usuario', empresa: 'Anthropic' },
  { token: 'Google-Agent', tipo: 'usuario', empresa: 'Google' },
  { token: 'OAI-AdsBot', tipo: 'otro', empresa: 'OpenAI' },
  { token: 'Googlebot', tipo: 'buscador', empresa: 'Google' },
  { token: 'GoogleOther', tipo: 'buscador', empresa: 'Google' },
  { token: 'YandexBot', tipo: 'buscador', empresa: 'Yandex' },
  { token: 'DuckDuckBot', tipo: 'buscador', empresa: 'DuckDuckGo' }
];

/**
 * Rangos de IP que publica cada empresa, para distinguir el bot real del que lo suplanta.
 * Si hay varias direcciones se usa la primera que responda (las empresas las cambian de sitio).
 */
const GOOGLE = ['https://developers.google.com/static/crawling/ipranges/', 'https://developers.google.com/crawling/ipranges/'];
const RASTREADORES_GOOGLE = [...GOOGLE.map(u => u + 'common-crawlers.json'), 'https://developers.google.com/static/search/apis/ipranges/googlebot.json'];
const ANTHROPIC = ['https://claude.com/crawling/bots.json'];
const RANGOS = {
  'GPTBot': ['https://openai.com/gptbot.json'],
  'OAI-SearchBot': ['https://openai.com/searchbot.json'],
  'ChatGPT-User': ['https://openai.com/chatgpt-user.json'],
  'OAI-AdsBot': ['https://openai.com/adsbot.json'],
  'ClaudeBot': ANTHROPIC,
  'Claude-User': ANTHROPIC,
  'Claude-SearchBot': ANTHROPIC,
  'PerplexityBot': ['https://www.perplexity.ai/perplexitybot.json', 'https://www.perplexity.com/perplexitybot.json'],
  'Perplexity-User': ['https://www.perplexity.ai/perplexity-user.json', 'https://www.perplexity.com/perplexity-user.json'],
  'Googlebot': RASTREADORES_GOOGLE,
  'GoogleOther': RASTREADORES_GOOGLE,
  'Google-Agent': GOOGLE.map(u => u + 'user-triggered-agents.json'),
  'Bingbot': ['https://www.bing.com/toolbox/bingbot.json'],
  'MistralAI-User': ['https://mistral.ai/mistralai-user-ips.json'],
  'Amazonbot': ['https://amzndevresources.com/amazonbot/amazonbot-ip-addresses.json'],
  'Amzn-SearchBot': ['https://amzndevresources.com/amazonbot/searchbot-ip-addresses.json'],
  'Amzn-User': ['https://amzndevresources.com/amazonbot/amznuser-ip-addresses.json'],
  'DuckAssistBot': ['https://duckduckgo.com/duckassistbot.json'],
  'CCBot': ['https://index.commoncrawl.org/ccbot.json']
};
/** Verificación por DNS inverso y directo, el método que documentan Google, Bing, Apple y Common Crawl. */
const DNS = {
  'Googlebot': /\.(googlebot|google)\.com$/, 'GoogleOther': /\.(googlebot|google)\.com$/, 'Bingbot': /\.search\.msn\.com$/,
  'Applebot': /\.applebot\.apple\.com$/, 'CCBot': /\.crawl\.commoncrawl\.org$/
};

const MESES = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
const RE_COMBINED = /^(\S+) \S+ \S+ \[(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-]\d{4})\] "(?:(\S+) (\S+)(?: \S+)?|[^"]*)" (\d{3}) (\S+)(?: "([^"]*)" "([^"]*)")?/;

function parsearLinea(linea) {
  const l = linea.trim();
  if (!l) return null;
  if (l[0] === '{') {
    let o;
    try { o = JSON.parse(l); } catch { return null; }
    const v = (...ks) => { for (const k of ks) if (o[k] != null && o[k] !== '') return o[k]; return null; };
    const url = v('request_url', 'request_path', 'url', 'path', 'uri', 'request_uri', 'request');
    let ruta = url ? String(url).replace(/^[A-Z]+ /, '').replace(/ HTTP\/[\d.]+$/, '') : null;
    try { if (ruta && /^https?:\/\//.test(ruta)) ruta = new URL(ruta).pathname + new URL(ruta).search; } catch { /* nada */ }
    const fechaBruta = v('date', 'timestamp', 'time', '@timestamp', 'datetime');
    const fecha = typeof fechaBruta === 'number' ? new Date(fechaBruta < 1e12 ? fechaBruta * 1000 : fechaBruta) : new Date(fechaBruta);
    return { ip: v('user_ip', 'ip', 'remote_addr', 'client_ip', 'remote_ip', 'clientip'), fecha: isNaN(fecha) ? null : fecha, metodo: v('request_type', 'method', 'request_method'), ruta, status: Number(v('status', 'status_code', 'response_code', 'code')) || null, ua: v('user_agent', 'ua', 'http_user_agent', 'useragent', 'agent') || '' };
  }
  const m = l.match(RE_COMBINED);
  if (!m) return null;
  const [, ip, d, mes, a, h, mi, s, tz, metodo, ruta, status, , , ua] = m;
  const off = (tz[0] === '-' ? -1 : 1) * (Number(tz.slice(1, 3)) * 60 + Number(tz.slice(3)));
  const fecha = new Date(Date.UTC(+a, MESES[mes], +d, +h, +mi, +s) - off * 60000);
  return { ip, fecha, metodo: metodo || null, ruta: ruta || null, status: Number(status), ua: ua || '' };
}

function leerArchivo(ruta) {
  const buf = fs.readFileSync(ruta);
  const texto = (ruta.endsWith('.gz') || (buf[0] === 0x1f && buf[1] === 0x8b)) ? zlib.gunzipSync(buf).toString('utf8') : buf.toString('utf8');
  // Algunas exportaciones son un único array JSON en vez de una línea por registro
  const t = texto.trimStart();
  if (t[0] === '[') { try { return JSON.parse(t).map(o => JSON.stringify(o)); } catch { /* sigue como texto */ } }
  return texto.split(/\r?\n/);
}

/** Direcciones pensadas para programas, no para leer contenido: API REST, oEmbed, XML-RPC y feeds. */
const RE_TECNICA = /^\/(?:wp-json|xmlrpc\.php)(?:[/?]|$)|[?&]rest_route=|\/feed\/?(?:\?|$)/i;
const RE_RECURSO = /\.(?:jpe?g|png|gif|webp|avif|svg|ico|css|js|woff2?|ttf|mp4|webm|pdf)(?:\?|$)/i;

const agenteDe = (ua) => {
  const u = (ua || '').toLowerCase();
  // El token más largo primero: «Claude-SearchBot» antes que «ClaudeBot», «GoogleOther» antes que «Googlebot»
  return [...AGENTES].sort((a, b) => b.token.length - a.token.length).find(x => u.includes(x.token.toLowerCase())) || null;
};

/* ── Verificación de IP ── */
/** Una IP como { bits, n }, o null si no lo es. Las IPv4 escritas como IPv6 (::ffff:1.2.3.4) cuentan como IPv4. */
function leerIP(ip) {
  const t = String(ip).trim().replace(/^::ffff:(?=\d+\.)/i, '');
  if (net.isIPv4(t)) return { bits: 32, n: t.split('.').reduce((n, x) => n * 256n + BigInt(x), 0n) };
  if (!net.isIPv6(t)) return null;
  const [izq, der] = t.split('::');
  const grupos = (x) => (x ? x.split(':') : []);
  const a = grupos(izq), b = grupos(der);
  const todos = der === undefined ? a : [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b];
  return todos.length === 8 && todos.every(g => /^[0-9a-f]{1,4}$/i.test(g)) ? { bits: 128, n: todos.reduce((n, g) => n * 65536n + BigInt('0x' + g), 0n) } : null;
}
function enRango(ip, cidr) {
  const [base, prefijo] = cidr.split('/');
  const a = leerIP(ip), b = leerIP(base);
  if (!a || !b || a.bits !== b.bits) return false;
  const resto = BigInt(a.bits - Number(prefijo ?? a.bits));
  return a.n >> resto === b.n >> resto;
}
/** true o false si se puede saber; null si la empresa no publica rangos para ese tipo de IP. */
function enRangos(ip, cidrs) {
  const x = leerIP(ip);
  const comparables = x ? cidrs.filter(c => (leerIP(c.split('/')[0]) || {}).bits === x.bits) : [];
  return comparables.length ? comparables.some(c => enRango(ip, c)) : null;
}
async function cargarRangos(tokens, rangos) {
  const out = {};
  for (const t of tokens) {
    for (const url of rangos[t] || []) {
      const r = await pedir(url, { timeoutMs: 15000, esTexto: true });
      if (r.status !== 200) continue;
      try {
        const cidrs = (JSON.parse(r.body).prefixes || []).map(p => p.ipv4Prefix || p.ipv6Prefix).filter(Boolean);
        if (cidrs.length) { out[t] = cidrs; break; }
      } catch { /* no es el archivo esperado: se prueba la siguiente dirección */ }
    }
  }
  return out;
}
async function verificarDNS(ip, re, dns = dnsPromesas) {
  const x = leerIP(ip);
  if (!x) return null;
  try {
    const nombre = (await dns.reverse(ip)).find(n => re.test(n));
    if (!nombre) return false;
    const directas = await (x.bits === 128 ? dns.resolve6(nombre) : dns.resolve4(nombre));
    return directas.some(d => { const y = leerIP(d); return y && y.bits === x.bits && y.n === x.n; });
  } catch { return null; }
}

/**
 * @param {string[]} archivos rutas de registros
 * @param {object} op { verificar: bool, sitemap: [url], dominio, ahora, rangos: { token: [url] } }
 */
async function analizarLogs(archivos, op = {}) {
  const hallazgos = [];
  const h = (id, severidad, detalle = '') => hallazgos.push({ id, severidad, detalle, url: 'Registros del servidor' });
  const porBot = new Map();
  let lineas = 0, validas = 0, desde = null, hasta = null, conIP = 0;
  const otros = new Map();
  const diasVistos = new Set();

  for (const a of archivos) {
    for (const linea of leerArchivo(a)) {
      if (!linea.trim()) continue;
      lineas++;
      const r = parsearLinea(linea);
      if (!r) continue;
      validas++;
      if (r.ip) conIP++;
      if (r.fecha) diasVistos.add(Math.floor(r.fecha / 864e5));
      if (r.fecha) { if (!desde || r.fecha < desde) desde = r.fecha; if (!hasta || r.fecha > hasta) hasta = r.fecha; }
      const ag = agenteDe(r.ua);
      if (!ag) {
        const m = /([A-Za-z][\w.-]*(?:bot|crawler|spider|scraper|fetcher))[\/ ;]/i.exec(r.ua + ' ');
        if (m) otros.set(m[1], (otros.get(m[1]) || 0) + 1);
        continue;
      }
      if (!porBot.has(ag.token)) porBot.set(ag.token, { ...ag, visitas: 0, rutas: new Map(), estados: { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0 }, codigos: {}, ips: new Map(), primera: null, ultima: null });
      const b = porBot.get(ag.token);
      b.visitas++;
      if (r.ruta) { const k = r.ruta.split('#')[0]; b.rutas.set(k, (b.rutas.get(k) || 0) + 1); }
      if (r.status) { b.estados[`${String(r.status)[0]}xx`] = (b.estados[`${String(r.status)[0]}xx`] || 0) + 1; b.codigos[r.status] = (b.codigos[r.status] || 0) + 1; }
      if (r.status === 429 && /^\/robots\.txt(?:\?|$)/.test(r.ruta || '')) b.limitadasRobots = (b.limitadasRobots || 0) + 1;
      if (r.ip) b.ips.set(r.ip, (b.ips.get(r.ip) || 0) + 1);
      if (r.fecha) { if (!b.primera || r.fecha < b.primera) b.primera = r.fecha; if (!b.ultima || r.fecha > b.ultima) b.ultima = r.fecha; }
    }
  }
  if (!validas) throw new Error('No se ha reconocido ninguna línea. Formatos admitidos: Combined Log Format o JSON por línea.');

  // Verificación: ¿las visitas vienen de las IP de la empresa?
  if (op.verificar) {
    const rangos = await cargarRangos([...porBot.keys()], op.rangos || RANGOS);
    for (const b of porBot.values()) {
      b.verificadas = 0; b.falsas = 0; b.sinVerificar = 0;
      const ipsUnicas = [...b.ips.keys()].slice(0, 200);
      for (const ip of ipsUnicas) {
        const n = b.ips.get(ip);
        let ok = rangos[b.token] ? enRangos(ip, rangos[b.token]) : null;
        // Antes de decir que alguien suplanta al bot, segunda opinión por DNS si la empresa lo admite
        if (ok !== true && DNS[b.token]) { const d = await verificarDNS(ip, DNS[b.token]); if (d !== null) ok = d; }
        if (ok === true) b.verificadas += n; else if (ok === false) b.falsas += n; else b.sinVerificar += n;
      }
    }
  }

  const dias = desde && hasta ? Math.max(1, Math.round((hasta - desde) / 864e5)) : null;
  const bots = [...porBot.values()].sort((a, b) => b.visitas - a.visitas).map(b => ({
    token: b.token, tipo: b.tipo, empresa: b.empresa, visitas: b.visitas, paginas: b.rutas.size, estados: b.estados, codigos: b.codigos, limitadasRobots: b.limitadasRobots || 0,
    primera: b.primera && b.primera.toISOString(), ultima: b.ultima && b.ultima.toISOString(),
    top: [...b.rutas.entries()].sort((x, y) => y[1] - x[1]).slice(0, 5).map(([ruta, n]) => ({ ruta, n })),
    verificadas: b.verificadas ?? null, falsas: b.falsas ?? null, sinVerificar: b.sinVerificar ?? null, rutas: b.rutas
  }));

  // Hallazgos
  const ia = bots.filter(b => ['busqueda', 'usuario', 'entrenamiento'].includes(b.tipo) && b.empresa !== 'Microsoft' && b.empresa !== 'Apple');
  const busquedaIA = bots.filter(b => b.tipo === 'busqueda' || b.tipo === 'usuario');
  const periodo = dias ? `${dias} días (${desde.toISOString().slice(0, 10)} a ${hasta.toISOString().slice(0, 10)})` : 'periodo desconocido';
  if (!ia.length) h('logs-sin-bots-ia', dias && dias >= 7 ? 'medio' : 'info', `Ninguna visita de rastreadores de IA en ${periodo}, sobre ${validas} peticiones.`);
  else h('logs-bots-ia', 'ok', ia.map(b => `${b.token}: ${b.visitas} visitas a ${b.paginas} páginas`).join(' · ') + ` (${periodo})`);

  for (const b of bots) {
    const limitadas = b.codigos[429] || 0; // aparte: con una caché delante puede no haberlas recibido el bot
    const errores = (b.estados['4xx'] || 0) + (b.estados['5xx'] || 0) - limitadas;
    const reales = b.falsas != null ? b.visitas - b.falsas : b.visitas;
    if (reales >= 5 && errores / b.visitas >= 0.1) {
      const cods = Object.entries(b.codigos).filter(([c]) => c >= 400 && c !== '429').map(([c, n]) => `${c}×${n}`).join(', ');
      h('logs-bot-errores', ['busqueda', 'usuario', 'buscador'].includes(b.tipo) ? 'alto' : 'medio', `${b.token}: ${Math.round(errores / b.visitas * 100)} % de respuestas con error (${cods})${b.falsas ? ` — ojo: ${b.falsas} de sus visitas vienen de IP que no son de ${b.empresa}` : ''}`);
    }
    if (reales >= 5 && limitadas / b.visitas >= 0.1) {
      const enRobots = b.limitadasRobots ? ` ${b.limitadasRobots} de ellas en robots.txt.` : '';
      h('logs-bot-limitado', ['busqueda', 'usuario', 'buscador'].includes(b.tipo) ? 'medio' : 'bajo', `${b.token}: ${limitadas} de ${b.visitas} peticiones figuran con 429.${enRobots}`);
    }
    const lecturas = [...b.rutas].filter(([ruta]) => !RE_RECURSO.test(ruta));
    const total = lecturas.reduce((n, [, v]) => n + v, 0);
    const tecnicas = lecturas.filter(([ruta]) => RE_TECNICA.test(ruta)).reduce((n, [, v]) => n + v, 0);
    if (tecnicas >= 5 && tecnicas / total >= 0.3) h('logs-urls-tecnicas', 'info', `${b.token}: ${tecnicas} de ${total} peticiones, sin contar imágenes ni otros recursos.`);
    if (b.falsas && b.falsas / b.visitas > 0.2) h('logs-suplantacion', 'info', `${b.token}: ${b.falsas} de ${b.visitas} visitas desde IP que no pertenecen a ${b.empresa}. Son otros que se hacen pasar por él.`);
  }

  // Páginas del sitemap que ningún bot de búsqueda (IA o Google/Bing) ha visitado
  if (op.sitemap && op.sitemap.length) {
    const visitadas = new Set();
    bots.filter(b => ['busqueda', 'usuario', 'buscador'].includes(b.tipo)).forEach(b => b.rutas.forEach((_, r) => visitadas.add(r.replace(/\/+$/, '') || '/')));
    const sinVisitar = op.sitemap.map(u => { try { return new URL(u).pathname.replace(/\/+$/, '') || '/'; } catch { return null; } }).filter(r => r && !visitadas.has(r));
    // Con menos de una semana de registros, que una página no tenga visitas no dice nada:
    // los bots no pasan por todas las páginas cada día. Se informa, pero no se marca como problema.
    // Lo mismo si al registro le faltan días enteros: la visita pudo caer en uno de los que no están.
    const abarca = diasVistos.size ? Math.max(...diasVistos) - Math.min(...diasVistos) + 1 : 0;
    const conHuecos = diasVistos.size < abarca * 0.8;
    const corta = !dias || dias < 7 || conHuecos;
    if (sinVisitar.length) h('logs-paginas-sin-visitar', corta ? 'info' : sinVisitar.length / op.sitemap.length > 0.5 ? 'medio' : 'bajo', `${sinVisitar.length} de ${op.sitemap.length} URLs del sitemap sin ninguna visita de bots de búsqueda en ${dias || '<1'} día(s)${conHuecos ? ` (el registro solo tiene datos de ${diasVistos.size} de ${abarca} días: no permite sacar conclusiones)` : corta ? ' (muestra demasiado corta para sacar conclusiones: usa al menos 7 días)' : ''}: ${sinVisitar.slice(0, 6).join(', ')}${sinVisitar.length > 6 ? '…' : ''}`);
    else h('logs-sitemap-cubierto', 'ok', `Las ${op.sitemap.length} URLs del sitemap han recibido visitas de bots de búsqueda`);
  }
  if (!busquedaIA.length && bots.some(b => b.tipo === 'entrenamiento')) h('logs-solo-entrenamiento', 'info', 'Solo llegan bots de entrenamiento; ninguno de búsqueda ni de petición de usuario.');

  bots.forEach(b => delete b.rutas);
  return { hallazgos, datos: { archivos: archivos.length, lineas, validas, desde: desde && desde.toISOString(), hasta: hasta && hasta.toISOString(), dias, bots, otros: [...otros.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15).map(([nombre, visitas]) => ({ nombre, visitas })), verificado: !!op.verificar && conIP > 0, conIP: conIP > 0 } };
}

module.exports = { analizarLogs, parsearLinea, agenteDe, enRango, verificarDNS, AGENTES, RANGOS };
