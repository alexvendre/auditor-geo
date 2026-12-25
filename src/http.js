'use strict';
/**
 * Capa HTTP: peticiones con tiempo límite, seguimiento manual de redirecciones
 * (para poder informar de cadenas), medición de tiempo hasta cabeceras y caché
 * en memoria para no pedir dos veces lo mismo durante una auditoría.
 */

const zlib = require('node:zlib');

const UA_NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Safari/537.36';
const UA_AUDITOR = UA_NAVEGADOR + ' AuditorGEO/2.0 (+https://github.com/alexvendre/auditor-geo)';

const cache = new Map();
const estadisticas = { limitadas: 0, fallidas: 0 };
/** Espera base entre reintentos cuando el servidor limita peticiones. */
const ajustes = { esperaMs: 2000 };

/** Codificación declarada en el propio documento (meta charset, http-equiv o declaración XML). */
function charsetDelDocumento(buf) {
  const inicio = buf.subarray(0, 4096).toString('latin1');
  const m = inicio.match(/<meta[^>]+charset\s*=\s*["']?\s*([\w:.-]+)/i) || inicio.match(/^\s*<\?xml[^>]+encoding\s*=\s*["']([\w:.-]+)/i);
  return m ? m[1] : null;
}

/**
 * Convierte los bytes en texto como lo haría un navegador: marca de orden de bytes,
 * cabecera, declaración del documento y, si nada lo aclara, UTF-8 salvo que los bytes
 * no lo sean. Leer todo como UTF-8 rompía los acentos de las webs con codificación antigua.
 */
function decodificarCuerpo(buf, contentType) {
  if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder('utf-16le').decode(buf);
  if (buf[0] === 0xFE && buf[1] === 0xFF) return Buffer.from(buf).swap16().toString('utf16le').replace(/^\uFEFF/, '');
  if (buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF) return new TextDecoder('utf-8').decode(buf);
  const declarada = ((contentType || '').match(/charset\s*=\s*["']?\s*([\w:.-]+)/i) || [])[1] || charsetDelDocumento(buf);
  if (declarada) {
    try { return new TextDecoder(declarada).decode(buf); } catch { /* etiqueta desconocida: se sigue como si no estuviera */ }
  }
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}

/**
 * Pide una URL siguiendo redirecciones a mano.
 * Devuelve { url, finalUrl, status, headers, body, cadena:[{url,status}], ms, bytes, error }
 */
async function pedir(url, opciones = {}) {
  const {
    ua = UA_AUDITOR,
    timeoutMs = 20000,
    maxRedirecciones = 10,
    metodo = 'GET',
    leerCuerpo = true,
    usarCache = true,
    maxBytes = 8 * 1024 * 1024,
    cabeceras = {},
    reintentos = 2,
    esTexto = false // el servidor lo envía como binario, pero se sabe que es texto
  } = opciones;

  const clave = `${metodo} ${ua} ${url} ${leerCuerpo} ${JSON.stringify(cabeceras)} ${esTexto}`;
  if (usarCache && cache.has(clave)) return cache.get(clave);

  // Si el servidor limita peticiones (429) o está saturado (503), se espera y se reintenta:
  // sin esto, un alojamiento con límite de frecuencia daba «errores» que no eran de la web.
  const promesa = (async () => {
    let r;
    for (let intento = 0; intento <= reintentos; intento++) {
      r = await unaVez();
      if (![429, 503].includes(r.status) || intento === reintentos) break;
      estadisticas.limitadas++;
      const ra = Number(r.headers.get('retry-after'));
      await new Promise(ok => setTimeout(ok, Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : ajustes.esperaMs * (intento + 1) ** 2, 15000)));
    }
    if ([429, 503].includes(r.status)) estadisticas.fallidas++;
    return r;
  })();

  if (usarCache) cache.set(clave, promesa);
  return promesa;

  async function unaVez() {
    const cadena = [];
    let actual = url;
    const inicio = Date.now();
    for (let salto = 0; salto <= maxRedirecciones; salto++) {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), timeoutMs);
      const t0 = Date.now();
      let r;
      try {
        r = await fetch(actual, {
          method: metodo,
          headers: {
            'User-Agent': ua,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'es-ES,es;q=0.9,ca;q=0.8,en;q=0.7',
            ...cabeceras
          },
          redirect: 'manual',
          signal: ctrl.signal
        });
      } catch (e) {
        clearTimeout(t);
        const motivo = e.name === 'AbortError' ? `tiempo agotado (${timeoutMs / 1000}s)` : (e.cause && e.cause.code) || e.message;
        return { url, finalUrl: actual, status: 0, headers: new Headers(), body: '', cadena, ms: Date.now() - inicio, bytes: 0, error: String(motivo) };
      }
      const ttfb = Date.now() - t0;
      cadena.push({ url: actual, status: r.status });

      if (r.status >= 300 && r.status < 400 && r.headers.get('location')) {
        clearTimeout(t);
        try { await r.body?.cancel(); } catch { /* nada */ }
        actual = new URL(r.headers.get('location'), actual).href;
        if (cadena.some(c => c.url === actual)) {
          return { url, finalUrl: actual, status: r.status, headers: r.headers, body: '', cadena, ms: Date.now() - inicio, bytes: 0, error: 'bucle de redirecciones' };
        }
        continue;
      }

      let body = '';
      let bytes = 0;
      const ct = r.headers.get('content-type') || '';
      try {
        if (leerCuerpo && metodo !== 'HEAD') {
          let buf = Buffer.from(await r.arrayBuffer());
          bytes = buf.byteLength;
          // Un sitemap.xml.gz llega como archivo comprimido, no como respuesta comprimida
          const esGzip = buf[0] === 0x1F && buf[1] === 0x8B;
          if (esGzip) { try { buf = zlib.gunzipSync(buf, { maxOutputLength: 64 * 1024 * 1024 }); } catch { /* se deja como está */ } }
          if (esGzip || esTexto || (!/^(image|video|audio|font)\//i.test(ct) && !/pdf|zip|octet-stream/i.test(ct))) {
            body = decodificarCuerpo(buf.subarray(0, maxBytes), esGzip ? '' : ct);
          }
        } else {
          try { await r.body?.cancel(); } catch { /* nada */ }
          bytes = Number(r.headers.get('content-length') || 0);
        }
      } catch (e) {
        clearTimeout(t);
        return { url, finalUrl: actual, status: r.status, headers: r.headers, body: '', cadena, ms: Date.now() - inicio, ttfb, bytes, error: 'cuerpo interrumpido: ' + e.message };
      }
      clearTimeout(t);
      return { url, finalUrl: actual, status: r.status, headers: r.headers, body, cadena, ms: Date.now() - inicio, ttfb, bytes, contentType: ct };
    }
    return { url, finalUrl: actual, status: 0, headers: new Headers(), body: '', cadena, ms: Date.now() - inicio, bytes: 0, error: 'demasiadas redirecciones' };
  }
}

/** Ejecuta tareas con un máximo de N en paralelo. */
async function enParalelo(items, n, fn) {
  const resultados = new Array(items.length);
  let i = 0;
  const trabajadores = Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) {
      const k = i++;
      resultados[k] = await fn(items[k], k);
    }
  });
  await Promise.all(trabajadores);
  return resultados;
}

function limpiarCache() { cache.clear(); estadisticas.limitadas = 0; estadisticas.fallidas = 0; }

module.exports = { pedir, decodificarCuerpo, enParalelo, limpiarCache, estadisticas, ajustes, UA_NAVEGADOR, UA_AUDITOR };
