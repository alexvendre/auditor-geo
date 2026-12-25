'use strict';
/**
 * Panel local: auditar desde el navegador, sin usar la terminal.
 *
 * Es un servidor que solo escucha en este ordenador. Aun así, cualquier web abierta en el mismo
 * navegador podría intentar hablarle, así que se comprueba el Host (un dominio ajeno puede apuntar
 * a 127.0.0.1) y cada petición lleva una clave que solo conoce la página del panel.
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { randomBytes } = require('crypto');
const { auditoriaCompleta } = require('./completa');
const { construir, aJSON } = require('./informe');
const { html } = require('./report/html');
const { markdown } = require('./report/markdown');
const { comparar } = require('./comparar');
const { BOTS_IA } = require('./robots');
const { identificadores } = require('./respaldo');
const { version } = require('../package.json');

const azar = () => randomBytes(18).toString('base64url');
const MAX_CUERPO = 16 * 1024;

function leerJSON(req) {
  return new Promise((ok, mal) => {
    let s = '';
    req.setEncoding('utf8');
    req.on('data', d => { s += d; if (s.length > MAX_CUERPO) { mal(new Error('Petición demasiado grande')); req.destroy(); } });
    req.on('end', () => { try { ok(JSON.parse(s || '{}')); } catch { mal(new Error('Petición no válida')); } });
    req.on('error', mal);
  });
}

/** Qué bots de IA pueden entrar: true, false o null si no se puede saber desde fuera. */
function bots({ bots: lista = [], acceso }) {
  return lista.filter(b => b.tipo !== 'token').map(b => {
    const prueba = acceso && acceso.pruebas.find(x => x.token === b.token);
    const base = { nombre: b.token, empresa: b.empresa, tipo: b.tipo };
    if (!b.permitido) return { ...base, entra: false, motivo: 'robots.txt' };
    if (!prueba || !prueba.bloqueado) return { ...base, entra: true, motivo: b.bloqueadoEn.length ? 'robots.txt cierra una parte' : '' };
    // Si tampoco deja pasar al Googlebot simulado, comprueba la IP: no dice nada sobre la IA
    if (!acceso.googlebotPasa) return { ...base, entra: null, motivo: 'robots.txt lo permite, pero el servidor comprueba la IP' };
    return { ...base, entra: false, motivo: `el servidor responde ${prueba.status}` };
  });
}

/** Lo que necesita la página para pintar el resultado; el detalle está en el informe. */
function resultado(inf, informe) {
  return {
    t: 'fin', informe, titulo: inf.meta.titulo, paginas: inf.meta.paginas, segundos: inf.meta.duracionS,
    resumen: inf.resumen.porSev, avisos: inf.avisos, bots: bots(inf.sitio), comparacion: inf.comparacion || null,
    areas: inf.resumen.areas.map(a => ({ nombre: a.nombre, estado: a.estado, problemas: a.problemas })),
    prioridades: inf.grupos.filter(g => !['ok', 'info'].includes(g.severidad)).map(g => ({ id: g.id, severidad: g.severidad, titulo: g.titulo, area: g.areaNombre, casos: g.casos.length }))
  };
}

/** @returns {Promise<{url: string, token: string, cerrar: Function}>} */
function crearPanel({ puerto = 7357 } = {}) {
  const sinComprobar = BOTS_IA.filter(b => b.tipo !== 'token').map(b => ({ nombre: b.token, empresa: b.empresa, tipo: b.tipo }));
  const pagina = fs.readFileSync(path.join(__dirname, 'panel.html'), 'utf8')
    .replaceAll('__VERSION__', version).replace('__BOTS__', JSON.stringify(sinComprobar)).replace('__IDS__', JSON.stringify(identificadores()));
  const token = azar();
  const informes = new Map(), anteriores = new Map();
  let ocupado = false, propios = [];

  const responder = (res, estado, cuerpo, cabeceras = {}) => {
    res.writeHead(estado, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...cabeceras });
    res.end(cuerpo);
  };

  async function auditar(req, res) {
    let p;
    try { p = await leerJSON(req); } catch (e) { return responder(res, 400, e.message); }
    const url = String(p.url || '').trim();
    if (!url) return responder(res, 400, 'Escribe la dirección de la web');
    if (ocupado) return responder(res, 409, 'Ya hay una auditoría en marcha');
    ocupado = true;
    // Una línea de JSON por suceso: la página las pinta según llegan
    res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
    const mandar = (m) => { if (!res.destroyed) res.write(JSON.stringify(m) + '\n'); };
    try {
      const max = Math.min(Math.max(1, Math.floor(Number(p.max)) || 100), 2000);
      mandar({ t: 'progreso', x: `Conectando con ${url}` });
      const inf = construir(await auditoriaCompleta({
        web: { url, sitio: !!p.sitio, max, concurrencia: 4, bots: true },
        marca: { nombre: String(p.marca || '').trim() || undefined }
      }, (x) => {
        if (res.destroyed) throw new Error('Auditoría parada'); // se ha cerrado la página o pulsado Parar
        mandar({ t: 'progreso', x: String(x) });
      }));
      // Si ya se auditó esta web con el mismo alcance, se compara: arreglar, repetir y ver qué se ha resuelto
      const clave = `${inf.meta.url} ${inf.meta.modo}`;
      if (anteriores.has(clave)) inf.comparacion = comparar(inf, anteriores.get(clave));
      anteriores.set(clave, inf);
      const id = azar();
      const nombre = `auditoria-${String(inf.meta.titulo).replace(/^www\./, '').replace(/[^\w.-]+/g, '-').toLowerCase()}-${inf.meta.fecha.slice(0, 10)}`;
      informes.set(id, { inf, nombre });
      mandar(resultado(inf, `/informe/${id}`));
    } catch (e) {
      mandar({ t: 'error', x: e.message || String(e) });
    } finally {
      ocupado = false;
      res.end();
    }
  }

  function informe(res, id, formato, descargar) {
    const g = informes.get(id);
    if (!g) return responder(res, 404, 'Ese informe ya no está. Los informes se guardan mientras el panel está abierto.');
    const [tipo, cuerpo] = formato === 'json' ? ['application/json', JSON.stringify(aJSON(g.inf), null, 2)]
      : formato === 'md' ? ['text/markdown', markdown(g.inf)]
        : ['text/html', html(g.inf, {})];
    responder(res, 200, cuerpo, {
      'content-type': `${tipo}; charset=utf-8`,
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'none'",
      ...(descargar ? { 'content-disposition': `attachment; filename="${g.nombre}.${formato}"` } : {})
    });
  }

  const servidor = http.createServer((req, res) => {
    const origen = req.headers.origin;
    if (!propios.includes(`http://${req.headers.host}`) || (origen && !propios.includes(origen))) return responder(res, 403, 'Este panel solo se puede usar desde este ordenador');
    const u = new URL(req.url, propios[0]);
    if (req.method === 'POST' && u.pathname === '/auditar') {
      if (req.headers['x-panel'] !== token) return responder(res, 403, 'Vuelve a cargar la página del panel');
      return auditar(req, res);
    }
    if (req.method !== 'GET') return responder(res, 405, 'Método no permitido');
    if (u.pathname === '/') {
      const nonce = azar();
      return responder(res, 200, pagina.replaceAll('__NONCE__', nonce).replace('__TOKEN__', token), {
        'content-type': 'text/html; charset=utf-8',
        'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`
      });
    }
    const m = /^\/informe\/([\w-]+)\.(html|json|md)$/.exec(u.pathname);
    if (m) return informe(res, m[1], m[2], u.searchParams.has('descargar'));
    responder(res, 404, 'No existe');
  });

  return new Promise((ok, mal) => {
    servidor.once('error', mal);
    servidor.listen(puerto, '127.0.0.1', () => {
      const n = servidor.address().port;
      propios = [`http://127.0.0.1:${n}`, `http://localhost:${n}`];
      ok({ url: propios[0], token, cerrar: () => { servidor.close(); if (servidor.closeAllConnections) servidor.closeAllConnections(); } });
    });
  });
}

module.exports = { crearPanel };
