'use strict';
/** Los dos programas originales deben leer robots.txt como lo leen los bots: por grupos (RFC 9309). */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { execFile } = require('node:child_process');

const PAGINA = '<!doctype html><html lang="es"><head><title>Prueba</title><meta name="description" content="x"></head><body><main><h1>Prueba</h1><p>Texto.</p></main></body></html>';
async function correr(script, robots) {
  const s = http.createServer((q, r) => {
    if (q.url === '/robots.txt') { r.setHeader('content-type', 'text/plain'); return r.end(robots); }
    if (q.url === '/sitemap.xml') return r.end(`<urlset><url><loc>http://127.0.0.1:${s.address().port}/</loc></url></urlset>`);
    r.statusCode = q.url === '/' ? 200 : 404; r.setHeader('content-type', 'text/html'); r.end(PAGINA);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  try {
    const salida = await new Promise(ok => execFile(process.execPath, [path.join(__dirname, '..', script), `http://127.0.0.1:${s.address().port}/`, '--json'], { timeout: 20000 }, (e, out) => ok(out)));
    return JSON.parse(salida);
  } finally { s.close(); s.closeAllConnections && s.closeAllConnections(); }
}
const permiso = async (robots) => (await correr('auditor-geo.js', robots)).resultados.find(r => /^robots\.txt/.test(r.titulo || r.nombre || r.msg || ''));
const bloqueoGlobal = async (robots) => (await correr('auditor-web.js', robots)).fallos.some(f => /BLOQUEO GLOBAL/.test(f.msg));

test('auditor-geo: un grupo con varios bots seguidos los bloquea a todos', async () => {
  const r = await permiso('User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n');
  assert.equal(r.estado, 'mal');
  assert.match(JSON.stringify(r), /GPTBot.*ClaudeBot/);
});

test('auditor-geo: cerrar la web a todos también cierra a los bots de IA', async () => {
  assert.equal((await permiso('User-agent: *\nDisallow: /\n')).estado, 'mal');
});

test('auditor-geo: un bot con grupo propio no sigue las reglas de los demás', async () => {
  const r = await permiso('User-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nAllow: /\n');
  assert.ok(!/GPTBot/.test(JSON.stringify(r)), JSON.stringify(r));
});

test('auditor-web: cerrar la web a un solo bot no es un bloqueo global', async () => {
  assert.equal(await bloqueoGlobal('User-agent: *\nAllow: /\n\nUser-agent: CCBot\nDisallow: /\n'), false);
  assert.equal(await bloqueoGlobal('User-agent: *\nDisallow: /\n'), true);
});
