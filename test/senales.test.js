'use strict';
/**
 * Señales con las que una web dice qué permite: robots.txt, meta robots y X-Robots-Tag.
 * Revisadas en diciembre de 2026 contra la documentación de cada buscador.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { auditar } = require('../src/auditoria');
const { limpiarCache } = require('../src/http');
const D = require('../src/directivas');
const R = require('../src/robots');

const parrafo = Array.from({ length: 90 }, (_, i) => `palabra${i}`).join(' ');
function servidor({ robots = 'User-agent: *\nAllow: /\n', head = '', cabeceras = {} } = {}) {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      if (req.url === '/robots.txt') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(robots); }
      if (req.url !== '/') { res.writeHead(404); return res.end('no'); }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...cabeceras });
      res.end(`<!doctype html><html lang="es"><head><title>Página de prueba</title>${head}</head><body><main><h1>Inicio</h1><p>${parrafo}</p></main></body></html>`);
    });
    s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, cerrar: () => s.close() }));
  });
}
async function ver(op) {
  limpiarCache();
  const s = await servidor(op);
  try {
    const r = await auditar(s.url, { bots: false });
    const de = (id) => r.hallazgos.filter(h => h.id === id);
    return { r, de, hay: (id) => de(id).length > 0 };
  } finally { s.cerrar(); }
}

/* ── Lectura de directivas ── */
test('directivas: separa las que son para un agente concreto', () => {
  const d = D.leer([{ name: 'robots', content: 'index, max-snippet:-1' }, { name: 'bingbot', content: 'NOARCHIVE' }], 'googlebot: nofollow, otherbot: noindex, nofollow');
  assert.deepEqual(D.para(d, 'googlebot'), ['index', 'max-snippet:-1', 'nofollow']);
  assert.deepEqual(D.para(d, 'bingbot'), ['index', 'max-snippet:-1', 'noarchive']);
});

test('directivas: los valores con dos puntos no se confunden con un agente', () => {
  const d = D.leer([], 'max-image-preview: large, unavailable_after: 25 Jun 2030 15:00:00 PST, ai-grounding:disallow');
  assert.deepEqual(D.para(d, 'googlebot'), ['max-image-preview:large', 'unavailable_after:25 jun 2030 15:00:00 pst', 'ai-grounding:disallow']);
});

test('noindex solo para Bing: Google sigue pudiendo indexar, y se avisa de Bing', async () => {
  for (const op of [{ cabeceras: { 'x-robots-tag': 'Bingbot: noindex' } }, { head: '<meta name="bingbot" content="noindex">' }]) {
    const v = await ver(op);
    assert.ok(!v.hay('noindex'));
    assert.equal(v.r.paginas[0].indexable, true);
    assert.equal(v.de('noindex-bing').length, 1);
  }
});

test('noindex solo para otro bot no afecta a los buscadores', async () => {
  const v = await ver({ cabeceras: { 'x-robots-tag': 'otherbot: noindex, nofollow' } });
  assert.ok(!v.hay('noindex') && !v.hay('noindex-bing') && !v.hay('nofollow-pagina'));
});

test('noindex para Googlebot sí es noindex', async () => {
  const v = await ver({ cabeceras: { 'x-robots-tag': 'googlebot: noindex' } });
  assert.ok(v.hay('noindex'));
});

/* ── Preferencias de IA de Bing ── */
test('bing: ai-grounding:disallow saca la página de las respuestas de Copilot', async () => {
  assert.equal((await ver({ cabeceras: { 'x-robots-tag': 'Bingbot: ai-grounding:disallow' } })).de('bing-ai-grounding')[0]?.severidad, 'alto');
  assert.equal((await ver({ cabeceras: { 'x-robots-tag': 'Bingbot: ai-grounding:disallowextended' } })).de('bing-ai-grounding')[0]?.severidad, 'bajo');
  assert.ok(!(await ver({ cabeceras: { 'x-robots-tag': 'Bingbot: ai-grounding:allow' } })).hay('bing-ai-grounding'));
});

test('bing: avisa de que noarchive deja de gobernar el uso en IA', async () => {
  assert.equal((await ver({ head: '<meta name="robots" content="noarchive">' })).de('bing-noarchive').length, 1);
  assert.ok(!(await ver({ head: '<meta name="robots" content="index, follow">' })).hay('bing-noarchive'));
});

/* ── robots.txt ── */
test('robots: las señales nuevas de IA no son errores de sintaxis', async () => {
  const v = await ver({ robots: 'License: https://x.es/licencia.xml\nUser-agent: *\nContent-Usage: train-ai=n, search=y\nAllow: /\nCrawl-delay: 1\nHost: x.es\n\nUser-agent: __usage_ai-training\nDisallow: /\n' });
  assert.ok(!v.hay('robots-sintaxis'), JSON.stringify(v.de('robots-sintaxis')));
  assert.equal(v.de('ia-senal-entrenamiento').length, 1);
  assert.equal(v.de('ia-content-usage').length, 1);
  assert.equal(v.de('ia-licencia-rsl').length, 1);
});

test('robots: la señal de entrenamiento solo cuenta si bloquea algo', async () => {
  assert.ok(!(await ver({ robots: 'User-agent: __usage_ai-training\nAllow: /\n' })).hay('ia-senal-entrenamiento'));
  assert.match((await ver({ robots: 'User-agent: __usage_ai-training\nDisallow: /privado/\n' })).de('ia-senal-entrenamiento')[0].detalle, /\/privado\//);
});

test('robots: sin nombrar Google-Extended, la señal de entrenamiento también afecta a Gemini', async () => {
  const sola = (await ver({ robots: 'User-agent: __usage_ai-training\nDisallow: /\n' })).de('ia-senal-entrenamiento')[0];
  assert.equal(sola.severidad, 'bajo');
  assert.match(sola.detalle, /Gemini/);
  const nombrada = (await ver({ robots: 'User-agent: __usage_ai-training\nDisallow: /\n\nUser-agent: Google-Extended\nAllow: /\n' })).de('ia-senal-entrenamiento')[0];
  assert.equal(nombrada.severidad, 'info');
  assert.doesNotMatch(nombrada.detalle, /Gemini/);
});

test('robots: un campo mal escrito sí se avisa', async () => {
  const v = await ver({ robots: 'User-agent: *\nDisalow: /privado/\n' });
  assert.match(v.de('robots-sintaxis')[0].detalle, /Disalow/);
});

test('robots: Noindex dentro de robots.txt no hace nada desde 2019', async () => {
  const v = await ver({ robots: 'User-agent: *\nNoindex: /privado/\n' });
  assert.equal(v.de('robots-noindex')[0].severidad, 'medio');
  assert.ok(!v.hay('robots-sintaxis'));
});

/* ── Bots ── */
test('bots: bloquear Google-Extended afecta a las respuestas de Gemini, no solo al entrenamiento', async () => {
  const v = await ver({ robots: 'User-agent: Google-Extended\nDisallow: /\n' });
  assert.equal(v.de('ia-robots-gemini')[0].severidad, 'medio');
  assert.ok(!v.hay('ia-robots-entrenamiento-bloqueado'));
  assert.ok(!v.hay('ia-robots-busqueda-bloqueado'));
});

test('bots: cada empresa con buscador de IA tiene su rastreador de búsqueda en la lista', () => {
  const tipo = Object.fromEntries(R.BOTS_IA.map(b => [b.token, b.tipo]));
  for (const t of ['OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'Bingbot', 'Meta-WebIndexer', 'Amzn-SearchBot', 'MistralAI-Index', 'Applebot', 'DuckAssistBot']) assert.equal(tipo[t], 'busqueda', t);
  for (const t of ['ChatGPT-User', 'Claude-User', 'Perplexity-User', 'Meta-ExternalFetcher', 'Amzn-User', 'MistralAI-User']) assert.equal(tipo[t], 'usuario', t);
  for (const t of ['GPTBot', 'ClaudeBot', 'CCBot', 'Meta-ExternalAgent', 'Amazonbot', 'Bytespider', 'MistralAI-Training']) assert.equal(tipo[t], 'entrenamiento', t);
  assert.equal(new Set(R.BOTS_IA.map(b => b.token.toLowerCase())).size, R.BOTS_IA.length);
  for (const b of R.BOTS_IA) assert.match(b.doc || '', /^https:\/\//, `${b.token} sin documentación`);
});
