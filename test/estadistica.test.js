'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/util/estadistica');

const cerca = (real, esperado, d = 0.00006) => assert.ok(Math.abs(real - esperado) <= d, `${real} no es ${esperado}`);

/* Valores de referencia: R. G. Newcombe, Statistics in Medicine 17 (1998), 857-872 y 873-890 */
test('estadística: intervalo de Wilson con los ejemplos publicados', () => {
  for (const [k, n, inf, sup] of [[81, 263, 0.2553, 0.3662], [15, 148, 0.0624, 0.1605], [0, 20, 0, 0.1611], [1, 29, 0.0061, 0.1718]]) {
    const w = E.wilson(k, n);
    cerca(w.inf, inf); cerca(w.sup, sup);
  }
});

test('estadística: el intervalo nunca se sale de 0 a 1 ni inventa un dato sin muestra', () => {
  assert.equal(E.wilson(0, 5).inf, 0);
  assert.equal(E.wilson(5, 5).sup, 1);
  assert.equal(E.wilson(0, 0), null);
});

test('estadística: diferencia entre dos muestras con el ejemplo publicado', () => {
  const d = E.diferencia(56, 70, 48, 80);
  cerca(d.dif, 0.2); cerca(d.inf, 0.0524); cerca(d.sup, 0.3339);
  assert.equal(d.clara, true);
  assert.equal(E.diferencia(3, 10, 2, 10).clara, false);
});

test('estadística: prueba exacta de los signos para respuestas emparejadas', () => {
  cerca(E.signos(0, 5), 0.0625, 1e-12);
  cerca(E.signos(6, 0), 0.03125, 1e-12);
  cerca(E.signos(1, 8), 0.0390625, 1e-12);
  assert.equal(E.signos(0, 0), 1);
  assert.equal(E.signos(4, 4), 1);
});

test('estadística: cuántas respuestas hacen falta para un margen dado', () => {
  const n = E.muestraPara(0.15);
  const ancho = (m) => { const w = E.wilson(m / 2, m); return (w.sup - w.inf) / 2; };
  assert.ok(ancho(n) <= 0.15 && ancho(n - 1) > 0.15, `n = ${n}`);
});

test('estadística: con muchas respuestas la prueba de los signos sigue dando valores válidos', () => {
  assert.equal(E.signos(1000, 1000), 1);
  assert.ok(E.signos(1000, 1010) > 0.5);
});
