'use strict';
/** La acción de GitHub: se ejecuta el guion de action.yml tal cual, como lo haría el corredor. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawn } = require('node:child_process');

const RAIZ = path.join(__dirname, '..');
const yml = () => fs.readFileSync(path.join(RAIZ, 'action.yml'), 'utf8');
/** El bloque «run: |» del único paso, sin su sangría. */
function guion() {
  const lineas = yml().split('\n'), i = lineas.findIndex(l => /^\s+run: \|$/.test(l)), sangria = lineas[i].search(/\S/) + 2;
  const fin = lineas.findIndex((l, k) => k > i && l.trim() && l.search(/\S/) < sangria);
  return lineas.slice(i + 1, fin < 0 ? undefined : fin).map(l => l.slice(sangria)).join('\n');
}
/** Valor por defecto de cada entrada. */
const porDefecto = (nombre) => { const m = new RegExp(`^  ${nombre}:\\n(?:    .*\\n)*?    default: '?([^'\\n]*)'?`, 'm').exec(yml()); return m ? m[1] : ''; };

async function ejecutar(t, entradas = {}) {
  const s = http.createServer((q, r) => { r.statusCode = q.url === '/' ? 200 : 404; r.setHeader('content-type', 'text/html'); r.end('<!doctype html><html lang="es"><head><title>Taller de prueba</title></head><body><h1>Taller</h1></body></html>'); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'accion-'));
  t.after(() => { s.close(); s.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); });
  const env = { ...process.env, GITHUB_ACTION_PATH: RAIZ, GITHUB_OUTPUT: path.join(dir, 'salidas'), GITHUB_STEP_SUMMARY: path.join(dir, 'resumen') };
  for (const [, variable, entrada] of yml().matchAll(/^\s+(\w+): \$\{\{ inputs\.([\w-]+) \}\}$/gm)) env[variable] = entradas[entrada] ?? (entrada === 'url' ? `http://127.0.0.1:${s.address().port}/` : porDefecto(entrada));
  const p = spawn('bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', guion()], { cwd: dir, env });
  let texto = ''; p.stdout.on('data', d => { texto += d; }); p.stderr.on('data', d => { texto += d; });
  const codigo = await new Promise(ok => p.on('close', ok));
  const leer = (f) => fs.existsSync(path.join(dir, f)) ? fs.readFileSync(path.join(dir, f), 'utf8') : '';
  return { codigo, texto, dir, resumen: leer('resumen'), salidas: Object.fromEntries(leer('salidas').trim().split('\n').filter(Boolean).map(l => l.split(/=(.*)/s))) };
}
const opciones = { skip: process.platform === 'win32' };

test('acción: deja el informe en el resumen y sus rutas como salida', opciones, async (t) => {
  const r = await ejecutar(t, { 'falla-en': 'nunca' });
  assert.equal(r.codigo, 0, r.texto);
  assert.match(r.resumen, /^# .*\n/);
  for (const k of ['html', 'md', 'json']) assert.ok(fs.statSync(path.join(r.dir, r.salidas[k])).size > 500, k);
});

test('acción: falla cuando hay algo del nivel indicado, y aun así deja el informe', opciones, async (t) => {
  const r = await ejecutar(t, { 'falla-en': 'medio' });
  assert.equal(r.codigo, 1);
  assert.match(r.resumen, /^# /);
});

test('acción: si la web no responde falla y lo explica', opciones, async (t) => {
  const r = await ejecutar(t, { url: 'http://127.0.0.1:9/', 'falla-en': 'nunca' });
  assert.equal(r.codigo, 2);
  assert.match(r.resumen, /No se pudo leer/);
});

test('acción: las entradas llegan como variables, nunca pegadas dentro del guion', opciones, async (t) => {
  assert.ok(!guion().includes('${{'));
  const r = await ejecutar(t, { marca: '$(touch colado) `touch colado`', 'falla-en': 'nunca' });
  assert.equal(r.codigo, 0, r.texto);
  assert.ok(!fs.existsSync(path.join(r.dir, 'colado')));
});
