'use strict';
/**
 * La estadística justa para no confundir una casualidad con un resultado.
 *
 * Con pocas respuestas, «0 de 5» no demuestra que nunca te nombren: solo que, si lo
 * hacen, será en menos de la mitad. Estas funciones ponen número a ese margen.
 */

const Z95 = 1.959963984540054;

/** Intervalo de Wilson al 95 % para k aciertos en n intentos. */
function wilson(k, n) {
  if (!n) return null;
  const p = k / n, z2 = Z95 * Z95, base = 1 + z2 / n;
  const centro = (p + z2 / (2 * n)) / base;
  const medio = Z95 * Math.sqrt(p * (1 - p) / n + z2 / (4 * n * n)) / base;
  return { k, n, p, inf: k === 0 ? 0 : Math.max(0, centro - medio), sup: k === n ? 1 : Math.min(1, centro + medio) };
}

/** Diferencia entre dos muestras independientes (Newcombe, 1998). `clara` si el intervalo no incluye el cero. */
function diferencia(k1, n1, k2, n2) {
  const a = wilson(k1, n1), b = wilson(k2, n2);
  if (!a || !b) return null;
  const dif = a.p - b.p;
  const inf = dif - Math.hypot(a.p - a.inf, b.sup - b.p);
  const sup = dif + Math.hypot(a.sup - a.p, b.p - b.inf);
  return { dif, inf, sup, clara: inf > 0 || sup < 0 };
}

/**
 * Prueba exacta de los signos (McNemar): probabilidad de ver un reparto así de desigual
 * por azar cuando `a` y `b` cuentan las respuestas en las que solo aparece uno de los dos.
 */
function signos(a, b) {
  const n = a + b;
  let log = n * Math.log(0.5), suma = 0; // en logaritmos: 0,5 elevado a más de mil se quedaría en cero
  for (let i = 0; i <= Math.min(a, b); i++) {
    suma += Math.exp(log);
    log += Math.log(n - i) - Math.log(i + 1);
  }
  return Math.min(1, 2 * suma);
}

/** Respuestas necesarias para que el margen no pase de ± `margen` en el peor caso (50 %). */
const muestraPara = (margen) => Math.ceil(Math.pow(Z95 / (2 * margen), 2) - Z95 * Z95);

module.exports = { wilson, diferencia, signos, muestraPara };
