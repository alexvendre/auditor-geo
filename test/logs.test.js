'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const L = require('../src/logs');

const UA = {
  oai: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot',
  claudeSearch: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; Claude-SearchBot/1.0; +https://www.anthropic.com',
  claudeBot: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0; +claudebot@anthropic.com',
  google: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  persona: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0 Safari/537.36'
};
const linea = (ip, dia, ruta, status, ua) => `${ip} - - [${String(dia).padStart(2, '0')}/Nov/2026:10:00:00 +0100] "GET ${ruta} HTTP/1.1" ${status} 1234 "-" "${ua}"`;

test('logs: interpreta Combined Log Format con zona horaria', () => {
  const r = L.parsearLinea(linea('1.2.3.4', 5, '/blog/?a=1', 200, UA.google));
  assert.equal(r.ip, '1.2.3.4');
  assert.equal(r.ruta, '/blog/?a=1');
  assert.equal(r.status, 200);
  assert.equal(r.fecha.toISOString(), '2026-11-05T09:00:00.000Z');
});

test('logs: interpreta JSON por línea con nombres de campo variados', () => {
  const r = L.parsearLinea(JSON.stringify({ date: '2026-11-10T08:00:00Z', request_url: 'https://dominio.com/servicios/', status: '301', user_agent: UA.oai, user_ip: '9.9.9.9' }));
  assert.deepEqual([r.ruta, r.status, r.ip], ['/servicios/', 301, '9.9.9.9']);
});

test('logs: distingue Claude-SearchBot de ClaudeBot y no confunde personas con bots', () => {
  assert.equal(L.agenteDe(UA.claudeSearch).token, 'Claude-SearchBot');
  assert.equal(L.agenteDe(UA.claudeBot).token, 'ClaudeBot');
  assert.equal(L.agenteDe(UA.persona), null);
});

test('logs: rangos CIDR', () => {
  assert.equal(L.enRango('20.171.207.5', '20.171.206.0/23'), true);
  assert.equal(L.enRango('20.171.208.5', '20.171.206.0/23'), false);
  assert.equal(L.enRango('::1', '20.171.206.0/23'), false);
});

test('logs: errores de un bot, páginas sin visitar y archivo comprimido', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'logs-'));
  const lineas = [
    ...Array.from({ length: 10 }, (_, i) => linea('20.171.207.5', 1 + i, '/', 200, UA.oai)),
    ...Array.from({ length: 8 }, (_, i) => linea('3.3.3.3', 2 + i, '/servicios/', 403, UA.claudeSearch)),
    ...Array.from({ length: 2 }, (_, i) => linea('3.3.3.3', 3 + i, '/', 200, UA.claudeSearch)),
    linea('66.249.66.1', 20, '/blog/', 200, UA.google),
    ...Array.from({ length: 50 }, (_, i) => linea('5.5.5.5', 1 + (i % 25), '/', 200, UA.persona)),
    'línea que no es un registro'
  ];
  const f = path.join(dir, 'access.log.gz');
  fs.writeFileSync(f, zlib.gzipSync(lineas.join('\n')));
  const r = await L.analizarLogs([f], { sitemap: ['https://d.com/', 'https://d.com/servicios/', 'https://d.com/blog/', 'https://d.com/contacto/'] });
  const ids = r.hallazgos.map(h => h.id);
  assert.equal(r.datos.validas, 71);
  assert.equal(r.datos.bots.find(b => b.token === 'OAI-SearchBot').visitas, 10);
  const err = r.hallazgos.find(h => h.id === 'logs-bot-errores');
  assert.equal(err.severidad, 'alto');
  assert.match(err.detalle, /Claude-SearchBot: 80 %.*403×8/);
  assert.ok(ids.includes('logs-bots-ia'));
  const sin = r.hallazgos.find(h => h.id === 'logs-paginas-sin-visitar');
  assert.match(sin.detalle, /^1 de 4 .*\/contacto/);
  assert.ok(!JSON.stringify(r).includes('20.171.207.5'), 'las IP no deben aparecer en el resultado');
});

test('logs: sin bots de IA durante una semana es un aviso', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'logs-')), 'a.log');
  fs.writeFileSync(f, [linea('1.1.1.1', 1, '/', 200, UA.persona), linea('1.1.1.1', 15, '/', 200, UA.google)].join('\n'));
  const r = await L.analizarLogs([f]);
  assert.equal(r.hallazgos.find(h => h.id === 'logs-sin-bots-ia').severidad, 'medio');
});

/* ── Verificación de quién es quién ── */
const http = require('node:http');
const { limpiarCache } = require('../src/http');
async function conRangos(archivos, lineas, rangos) {
  limpiarCache();
  const s = http.createServer((req, res) => {
    const d = archivos[req.url];
    res.writeHead(d ? 200 : 404, { 'content-type': 'application/json' }); res.end(d ? JSON.stringify(d) : 'no');
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  try {
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'logs-')), 'a.log');
    fs.writeFileSync(f, lineas.join('\n'));
    const base = `http://127.0.0.1:${s.address().port}`;
    const r = await L.analizarLogs([f], { verificar: true, rangos: Object.fromEntries(Object.entries(rangos).map(([t, us]) => [t, us.map(u => base + u)])) });
    return (token) => { const b = r.datos.bots.find(x => x.token === token); return [b.verificadas, b.falsas, b.sinVerificar]; };
  } finally { s.close(); }
}

test('logs: rangos IPv6 e IPv4 escritas como IPv6', () => {
  assert.equal(L.enRango('2001:4860:4801:10::1a', '2001:4860:4801:10::/64'), true);
  assert.equal(L.enRango('2001:4860:4801:11::1a', '2001:4860:4801:10::/64'), false);
  assert.equal(L.enRango('::ffff:20.171.207.5', '20.171.206.0/23'), true);
});

test('logs: una visita por IPv6 no es suplantación si la empresa solo publica IPv4', async () => {
  const de = await conRangos({ '/r.json': { prefixes: [{ ipv4Prefix: '216.73.216.0/22' }] } }, [
    linea('216.73.216.9', 1, '/', 200, UA.claudeBot), linea('9.9.9.9', 2, '/', 200, UA.claudeBot), linea('2a01:4f8::1', 3, '/', 200, UA.claudeBot)
  ], { ClaudeBot: ['/r.json'] });
  assert.deepEqual(de('ClaudeBot'), [1, 1, 1]);
});

test('logs: usa los rangos IPv6 publicados y prueba la dirección siguiente si una ya no existe', async () => {
  const de = await conRangos({ '/nueva.json': { prefixes: [{ ipv6Prefix: '2001:db8:1::/48' }] } }, [
    linea('2001:db8:1::5', 1, '/', 200, UA.claudeBot), linea('2001:db8:2::5', 2, '/', 200, UA.claudeBot)
  ], { ClaudeBot: ['/antigua.json', '/nueva.json'] });
  assert.deepEqual(de('ClaudeBot'), [1, 1, 0]);
});

test('logs: el DNS inverso también sirve para IPv6', async () => {
  const dns = { reverse: async () => ['crawl-1.googlebot.com'], resolve4: async () => [], resolve6: async () => ['2001:4860:4801:10:0:0:0:1'] };
  assert.equal(await L.verificarDNS('2001:4860:4801:10::1', /\.googlebot\.com$/, dns), true);
  assert.equal(await L.verificarDNS('2001:4860:4801:10::2', /\.googlebot\.com$/, dns), false);
});

test('logs: distingue los agentes que navegan por encargo', () => {
  assert.equal(L.agenteDe('Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36 (compatible; Google-Agent; +https://developers.google.com/crawling/docs/crawlers-fetchers/google-agent)').token, 'Google-Agent');
  assert.equal(L.agenteDe('Mozilla/5.0 (compatible; Claude-Agent/1.0)').tipo, 'usuario');
});

test('logs: Anthropic, Amazon y Common Crawl también publican sus rangos', () => {
  for (const t of ['ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'Amazonbot', 'CCBot', 'DuckAssistBot', 'Googlebot']) assert.ok(L.RANGOS[t] && L.RANGOS[t].length, t);
  assert.ok(L.RANGOS.Googlebot[0].includes('/crawling/ipranges/'), 'la dirección nueva va primero');
});

test('logs: el informe explica cada tipo de agente en lugar de enseñar el código interno', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'logs-')), 'a.log');
  const anuncios = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; OAI-AdsBot/1.0; +https://openai.com/adsbot';
  fs.writeFileSync(f, [linea('1.1.1.1', 1, '/', 200, anuncios), linea('1.1.1.1', 9, '/', 200, UA.google)].join('\n'));
  const { auditoriaCompleta } = require('../src/completa');
  const inf = require('../src/informe').construir(await auditoriaCompleta({ marca: false, logs: { archivos: [f] } }));
  const pagina = require('../src/report/html').html(inf);
  assert.match(pagina, /OAI-AdsBot<\/strong><br><span class="dim">Revisión de anuncios</);
});

const analizarLineas = async (lineas, op) => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'logs-')), 'access.log');
  fs.writeFileSync(f, lineas.join('\n'));
  return L.analizarLogs([f], op);
};
const hallazgo = (r, id) => r.hallazgos.find(x => x.id === id);

test('logs: con días sin datos, una página sin visitas no se marca como problema', async () => {
  const dias = [1, 2, 28];
  const r = await analizarLineas(dias.flatMap(d => [linea('1.1.1.1', d, '/', 200, UA.google), linea('5.5.5.5', d, '/', 200, UA.persona)]),
    { sitemap: ['https://d.com/', 'https://d.com/a/', 'https://d.com/b/', 'https://d.com/c/'] });
  const x = hallazgo(r, 'logs-paginas-sin-visitar');
  assert.equal(x.severidad, 'info');
  assert.match(x.detalle, /3 de 28 días/);
});

test('logs: los 429 van aparte de los errores y no se afirma que el bot los recibiera', async () => {
  const r = await analizarLineas([
    ...Array.from({ length: 6 }, (_, i) => linea('1.1.1.1', 1 + i, '/a/', 200, UA.google)),
    ...Array.from({ length: 4 }, (_, i) => linea('1.1.1.1', 1 + i, '/b/', 429, UA.google)),
    linea('1.1.1.1', 7, '/robots.txt', 429, UA.google)
  ]);
  const x = hallazgo(r, 'logs-bot-limitado');
  assert.equal(x.severidad, 'medio');
  assert.match(x.detalle, /Googlebot: 5 de 11/);
  assert.match(x.detalle, /robots\.txt/);
  assert.match(require('../src/catalogo').entrada('logs-bot-limitado').porque, /caché/);
  assert.equal(hallazgo(r, 'logs-bot-errores'), undefined);
});

test('logs: avisa si un bot gasta sus visitas en direcciones técnicas', async () => {
  const tecnicas = ['/wp-json/oembed/1.0/embed?url=x', '/wp-json/wp/v2/posts/1', '/blog/feed/', '/wp-json/wp/v2/posts/2', '/feed/'];
  const r = await analizarLineas([
    ...tecnicas.map((u, i) => linea('1.1.1.1', 1 + i, u, 200, UA.oai)),
    ...['/', '/a/', '/b/', '/c/', '/foto.jpg'].map((u, i) => linea('1.1.1.1', 1 + i, u, 200, UA.oai)),
    linea('2.2.2.2', 3, '/', 200, UA.google)
  ]);
  const x = r.hallazgos.filter(h => h.id === 'logs-urls-tecnicas');
  assert.equal(x.length, 1);
  assert.match(x[0].detalle, /OAI-SearchBot: 5 de 9/);
});

test('logs: los informes no suman los 429 a los errores del bot', async () => {
  const r = await analizarLineas([200, 200, 404, 429, 429].map((s, i) => linea('1.1.1.1', 1 + i, '/', s, UA.google)));
  const { construir } = require('../src/informe');
  const inf = construir({ meta: { titulo: 'd.com', fecha: new Date().toISOString(), version: '2.0.0', modulos: { registros: true }, opciones: {} }, hallazgos: [], paginas: [], sitio: {}, avisos: [], registros: r.datos });
  assert.match(require('../src/report/html').html(inf), />1<\/span><br><span class="dim">2 con 429<\/span>/);
  assert.match(require('../src/report/terminal').terminal(inf, { color: false }), /1 con error, 2 con 429/);
  assert.match(require('../src/report/markdown').markdown(inf), /\| 1 \(\+2 con 429\) \|/);
});

test('logs: lee la lista de IP aunque la empresa la sirva como archivo binario', async () => {
  const s = require('node:http').createServer((q, r) => { r.setHeader('content-type', 'application/octet-stream'); r.end(JSON.stringify({ prefixes: [{ ipv4Prefix: '20.171.206.0/23' }] })); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  try {
    const r = await analizarLineas([linea('20.171.207.5', 1, '/', 200, UA.oai)], { verificar: true, rangos: { 'OAI-SearchBot': [`http://127.0.0.1:${s.address().port}/x.json`] } });
    assert.equal(r.datos.bots[0].verificadas, 1);
  } finally { s.close(); }
});
