'use strict';
/** Panel local: una web en tu propio ordenador para auditar sin usar la terminal. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { crearPanel } = require('../src/panel');

const PAGINA = (extra = '') => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Asesoría de prueba en Sabadell</title>${extra}</head><body><main><h1>Asesoría de prueba</h1><p>Texto.</p></main></body></html>`;
async function web(responder) {
  const visitas = [];
  const s = http.createServer((q, r) => { visitas.push(q.url); responder(q, r); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${s.address().port}`, visitas, cerrar: () => { s.close(); s.closeAllConnections(); } };
}
const normal = (q, r) => { r.statusCode = q.url === '/' ? 200 : 404; r.setHeader('content-type', 'text/html'); r.end(PAGINA()); };
async function conPanel(t, responder = normal) {
  const p = await crearPanel({ puerto: 0 });
  const w = await web(responder);
  t.after(() => { p.cerrar(); w.cerrar(); });
  const auditar = (cuerpo = {}, cabeceras = {}) => fetch(p.url + '/auditar', { method: 'POST', headers: { 'content-type': 'application/json', 'x-panel': p.token, ...cabeceras }, body: JSON.stringify({ url: w.url, ...cuerpo }) });
  const lineas = async (r) => (await r.text()).trim().split('\n').map(l => JSON.parse(l));
  return { p, w, auditar, lineas };
}

test('panel: la página no carga nada de fuera y limita lo que puede ejecutar', async (t) => {
  const { p } = await conPanel(t);
  const r = await fetch(p.url + '/');
  const html = await r.text();
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'.*script-src 'nonce-/);
  assert.ok(!/(src|href)="https?:|@import|url\(http/.test(html.replace(/<a [^>]*>/g, '')), 'sin recursos externos');
  assert.ok(html.includes(p.token));
  assert.match(p.url, /^http:\/\/127\.0\.0\.1:/, 'solo en este ordenador');
});

test('panel: otra web abierta en el navegador no puede usarlo', async (t) => {
  const { p, w, auditar } = await conPanel(t);
  const { hostname, port } = new URL(p.url);
  const conHost = (host) => new Promise(ok => http.get({ hostname, port, path: '/', headers: { host } }, r => { r.resume(); ok(r.statusCode); }));
  assert.equal(await conHost('malo.example'), 403, 'dominio ajeno que apunta a este ordenador');
  assert.equal(await conHost(`localhost:${port}`), 200);
  assert.equal((await auditar({}, { 'x-panel': 'otro' })).status, 403, 'sin la clave de la página');
  assert.equal((await auditar({}, { origin: 'https://malo.example' })).status, 403);
  assert.equal(w.visitas.length, 0);
});

test('panel: audita, cuenta lo que va haciendo y entrega el informe', async (t) => {
  const { p, auditar, lineas } = await conPanel(t);
  const l = await lineas(await auditar());
  assert.ok(l.filter(x => x.t === 'progreso').length > 3);
  const fin = l.at(-1);
  assert.equal(fin.t, 'fin');
  assert.ok(fin.areas.length && fin.prioridades.length);
  assert.equal(typeof fin.resumen.alto, 'number');
  const informe = await fetch(p.url + fin.informe + '.html');
  assert.match(await informe.text(), /Asesoría de prueba/);
  assert.equal((await (await fetch(p.url + fin.informe + '.json')).json()).meta.paginas, 1);
  assert.match(await (await fetch(p.url + fin.informe + '.md')).text(), /^# /);
  assert.equal((await fetch(p.url + '/informe/inventado.html')).status, 404);
});

test('panel: si la web no responde, lo dice', async (t) => {
  const { auditar, lineas } = await conPanel(t);
  const l = await lineas(await auditar({ url: 'http://127.0.0.1:9' }));
  assert.equal(l.at(-1).t, 'error');
  assert.ok(l.at(-1).x.length > 10);
  assert.equal((await auditar({ url: '   ' })).status, 400);
});

test('panel: una auditoría cada vez', async (t) => {
  let soltar;
  const espera = new Promise(ok => { soltar = ok; });
  const { auditar } = await conPanel(t, async (q, r) => { await espera; normal(q, r); });
  const primera = await auditar();
  assert.equal((await auditar()).status, 409);
  soltar();
  await primera.text();
  assert.equal((await auditar()).status, 200);
});

test('panel: enseña qué bots de IA pueden entrar de verdad', async (t) => {
  const { auditar, lineas } = await conPanel(t, (q, r) => {
    if (q.url === '/robots.txt') { r.setHeader('content-type', 'text/plain'); return r.end('User-agent: GPTBot\nDisallow: /\n'); }
    if (/PerplexityBot/.test(q.headers['user-agent'])) { r.statusCode = 403; return r.end('no'); }
    normal(q, r);
  });
  const l = await lineas(await auditar());
  assert.ok(l.some(x => x.t === 'progreso' && x.x === 'PerplexityBot: 403'), 'cuenta cada prueba según la hace');
  const { bots } = l.at(-1);
  const de = (n) => bots.find(b => b.nombre === n);
  assert.deepEqual([de('GPTBot').entra, de('GPTBot').motivo], [false, 'robots.txt']);
  assert.deepEqual([de('PerplexityBot').entra, de('PerplexityBot').motivo], [false, 'el servidor responde 403']);
  assert.equal(de('ClaudeBot').entra, true);
  assert.ok(bots.every(b => ['busqueda', 'usuario', 'entrenamiento'].includes(b.tipo)), JSON.stringify(bots.map(b => b.tipo)));
});

test('panel: si el servidor rechaza también a Googlebot, no afirma que la IA esté bloqueada', async (t) => {
  const { auditar, lineas } = await conPanel(t, (q, r) => {
    if (/bot|claude|gpt|perplexity|meta-|mistral|amzn|spider/i.test(q.headers['user-agent'])) { r.statusCode = 403; return r.end('no'); }
    normal(q, r);
  });
  const { bots } = (await lineas(await auditar())).at(-1);
  const p = bots.find(b => b.nombre === 'PerplexityBot');
  assert.deepEqual([p.entra, p.motivo], [null, 'robots.txt lo permite, pero el servidor comprueba la IP']);
});

test('panel: repetir la auditoría relee la web y dice qué se ha resuelto', async (t) => {
  let arreglada = false;
  const { p, auditar, lineas } = await conPanel(t, (q, r) => { r.statusCode = q.url === '/' ? 200 : 404; r.setHeader('content-type', 'text/html'); r.end(PAGINA(arreglada ? '<meta name="description" content="Asesoría para empresas de Sabadell: fiscal, laboral y contable.">' : '')); });
  const una = async (c) => (await lineas(await auditar(c))).at(-1);
  const primera = await una();
  assert.ok(primera.prioridades.some(x => x.id === 'meta-falta'));
  assert.equal(primera.comparacion, null);
  arreglada = true;
  const segunda = await una();
  assert.ok(!segunda.prioridades.some(x => x.id === 'meta-falta'));
  assert.ok(segunda.comparacion.resueltos.some(x => x.id === 'meta-falta'));
  assert.match(await (await fetch(p.url + segunda.informe + '.md')).text(), /## Evolución/);
});

test('panel: si cierras la página o pulsas Parar, el rastreo se detiene', async (t) => {
  const n = 40;
  const { p, w, auditar } = await conPanel(t, (q, r) => {
    const base = `http://${q.headers.host}`;
    if (q.url === '/sitemap.xml') return r.end(`<urlset>${Array.from({ length: n }, (_, i) => `<url><loc>${base}/p${i}/</loc></url>`).join('')}</urlset>`);
    setTimeout(() => { r.statusCode = /^\/(p\d+\/)?$/.test(q.url) ? 200 : 404; r.setHeader('content-type', 'text/html'); r.end(PAGINA()); }, 25);
  });
  const paginas = () => w.visitas.filter(v => /^\/p\d+\/$/.test(v)).length;
  const control = new AbortController();
  const r = await fetch(p.url + '/auditar', { method: 'POST', signal: control.signal, headers: { 'x-panel': p.token }, body: JSON.stringify({ url: w.url, sitio: true }) });
  await assert.rejects(async () => { for await (const _ of r.body) if (paginas() > 3) control.abort(); });
  let estado = 409;
  for (let i = 0; i < 40 && estado === 409; i++) { await new Promise(ok => setTimeout(ok, 25)); const x = await auditar({ url: 'http://127.0.0.1:9' }); estado = x.status; await x.text(); }
  assert.equal(estado, 200, 'libre para otra auditoría');
  assert.ok(paginas() < n / 2, `leyó ${paginas()} páginas de ${n}`);
});
