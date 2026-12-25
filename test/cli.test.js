'use strict';
/** La línea de comandos no debe ignorar en silencio lo que no entiende. */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const BIN = path.join(__dirname, '..', 'bin', 'auditor.js');
const SIN_CLAVES = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/_API_KEY$|^ANTHROPIC_/.test(k)));
const correr = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', env: SIN_CLAVES });
const IA = ['ia', '--hoja', 'no-se-crea.txt', '--marca', 'Nexo', '--dominio', 'nexo.example', '--categoria', 'asesoría'];

test('cli: una opción mal escrita se avisa, con la que se parece', () => {
  const r = correr(...IA, '--repeticion', '10');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--repeticion\b.*--repeticiones/);
});

test('cli: una opción sin su valor se avisa', () => {
  const r = correr('ia', '--marca', '--html');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /[Ff]alta el valor de --marca/);
});

test('cli: un nivel que no existe no desactiva --falla-en', () => {
  const r = correr(...IA, '--falla-en', 'altoo');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /altoo.*critico.*alto.*medio/s);
});

test('cli: un número que no lo es se avisa', () => {
  const r = correr(...IA, '--repeticiones', 'muchas');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--repeticiones.*muchas/);
});

test('cli: un proyecto de cuando la medición de IA era de pago no se ignora en silencio', () => {
  const f = path.join(require('node:fs').mkdtempSync(path.join(require('node:os').tmpdir(), 'p-')), 'p.json');
  const con = (ia) => { require('node:fs').writeFileSync(f, JSON.stringify({ marca: false, ia })); return correr('completa', '--proyecto', f); };
  const viejo = con({ activar: true, consultas: ['a'] });
  assert.equal(viejo.status, 2);
  assert.match(viejo.stderr, /hoja/);
  const falta = con({ hoja: 'no-existe.txt' });
  assert.equal(falta.status, 2);
  assert.match(falta.stderr, /Configuración no válida.*no-existe\.txt/);
});

test('cli: la ayuda nombra todas las opciones que se aceptan, y ninguna más', () => {
  const ayuda = correr('--help').stdout;
  const { OPCIONES } = require('../src/opciones');
  const nombradas = new Set([...ayuda.matchAll(/--([a-z][a-z-]*)/g)].map(m => m[1]));
  assert.deepEqual(Object.keys(OPCIONES).filter(o => !nombradas.has(o)), [], 'sin documentar');
  assert.deepEqual([...nombradas].filter(o => !OPCIONES[o]), [], 'documentadas y no aceptadas');
});

test('cli: si se dan dos webs avisa de que solo audita una', () => {
  const r = correr('uno.example', 'dos.example');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /dos\.example/);
});
