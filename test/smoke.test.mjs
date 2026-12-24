// Test de humo: comprueba que los dos auditores arrancan, leen una web y devuelven un informe.
// No sale a internet: levanta una web de prueba en 127.0.0.1 y audita esa.
//
//   npm test      (o)      node --test

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let servidor;
let base;

const pagina = (titulo, enlaces = '') => `<!doctype html>
<html lang="es"><head>
<meta charset="utf-8"><title>${titulo}</title>
<meta name="description" content="Página de prueba para el test de humo de auditor-geo.">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Person","name":"Prueba"}</script>
</head><body>
<main><h1>${titulo}</h1>
<p>Texto de prueba con una respuesta clara en el primer párrafo. ${enlaces}</p>
<p><a href="tel:+34900000000">Teléfono</a> · <a href="mailto:hola@example.com">Email</a></p>
</main><footer>Pie</footer></body></html>`;

before(async () => {
  servidor = http.createServer((req, res) => {
    const ruta = req.url.split('?')[0];
    const html = (b) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(b); };
    if (ruta === '/robots.txt') { res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('User-agent: *\nAllow: /\n'); }
    if (ruta === '/sitemap.xml') {
      res.writeHead(200, { 'Content-Type': 'application/xml' });
      return res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${base}/</loc></url><url><loc>${base}/otra/</loc></url></urlset>`);
    }
    if (ruta === '/') return html(pagina('Inicio de prueba', `<a href="${base}/otra/">Otra página</a>`));
    if (ruta === '/otra/') return html(pagina('Otra página de prueba', `<a href="${base}/">Inicio</a>`));
    res.writeHead(404); res.end('no');
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});

after(() => servidor.close());

function ejecuta(script, args) {
  return new Promise((ok) => {
    execFile(process.execPath, [path.join(raiz, script), ...args], { timeout: 60000 }, (error, stdout, stderr) => {
      ok({ code: error ? (error.code ?? 1) : 0, stdout, stderr });
    });
  });
}

test('auditor-geo sin URL muestra el uso y sale con error', async () => {
  const r = await ejecuta('auditor-geo.js', []);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /Uso:/);
});

test('auditor-geo audita una web y devuelve un informe JSON', async () => {
  const r = await ejecuta('auditor-geo.js', [base + '/', '--json']);
  assert.equal(r.code, 0, r.stderr);
  const informe = JSON.parse(r.stdout);
  assert.equal(informe.url, base + '/');
  assert.ok(Array.isArray(informe.resultados) && informe.resultados.length > 5, 'debería haber varias comprobaciones');
  for (const x of informe.resultados) assert.ok(['ok', 'mal', 'avi', 'dim'].includes(x.estado), `estado raro: ${x.estado}`);
  const categorias = new Set(informe.resultados.map((x) => x.categoria));
  for (const c of ['Acceso', 'Auxiliares']) assert.ok(categorias.has(c), `falta la categoría ${c}`);
});

test('auditor-web sin URL muestra el uso y sale con error', async () => {
  const r = await ejecuta('auditor-web.js', []);
  assert.equal(r.code, 1);
  assert.match(r.stderr, /Uso:/);
});

test('auditor-web recorre el sitemap y devuelve un informe JSON', async () => {
  const r = await ejecuta('auditor-web.js', [base, '--json']);
  assert.ok(r.code === 0 || r.code === 1, `terminó de forma inesperada (${r.code}): ${r.stderr}`);
  const informe = JSON.parse(r.stdout);
  assert.equal(informe.urls, 2);
  assert.ok(Array.isArray(informe.fallos) && Array.isArray(informe.avisos));
});
