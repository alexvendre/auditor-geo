'use strict';
/**
 * Cada aviso dice en qué se apoya y con qué solidez. Así quien recibe el informe
 * distingue lo que exige una norma de lo que es un criterio de la herramienta.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { CATALOGO } = require('../src/catalogo');
const { construir } = require('../src/informe');

const R = () => require('../src/respaldo');
const informe = (hallazgos) => construir({
  meta: { url: 'https://ejemplo.es/', origen: 'https://ejemplo.es', titulo: 'ejemplo.es', fecha: '2026-12-24T10:00:00Z', duracionS: 1, version: '0', modo: 'pagina', modulos: { web: true }, opciones: {} },
  hallazgos: hallazgos.map(h => ({ url: 'https://ejemplo.es/', detalle: '', ...h })), paginas: [], sitio: {}, avisos: []
});

test('respaldo: todo aviso que señala algo dice en qué se apoya', () => {
  const { respaldo, NIVELES } = R();
  const sinRespaldo = Object.keys(CATALOGO).filter(id => CATALOGO[id].porque && !respaldo(id));
  assert.deepEqual(sinRespaldo, []);
  for (const id of Object.keys(CATALOGO).filter(x => CATALOGO[x].porque)) assert.ok(NIVELES[respaldo(id).nivel], id);
});

test('respaldo: una norma, una documentación o un estudio siempre llevan su enlace', () => {
  const { respaldo } = R();
  const mudos = Object.keys(CATALOGO).filter(id => CATALOGO[id].porque && ['norma', 'oficial', 'estudio'].includes(respaldo(id).nivel) && !respaldo(id).fuentes.length);
  assert.deepEqual(mudos, []);
});

test('respaldo: cada fuente tiene título, autor y dirección segura, y se usa', () => {
  const { FUENTES, respaldo } = R();
  const usadas = new Set(Object.keys(CATALOGO).flatMap(id => (respaldo(id) || { fuentes: [] }).fuentes.map(f => f.clave)));
  for (const [clave, f] of Object.entries(FUENTES)) {
    assert.ok(f.titulo && f.autor, clave);
    assert.match(f.url, /^https:\/\//, clave);
    assert.ok(usadas.has(clave), `la fuente ${clave} no respalda ningún aviso`);
  }
  const urls = Object.values(FUENTES).map(f => f.url);
  assert.equal(new Set(urls).size, urls.length, 'hay fuentes repetidas');
});

test('respaldo: no quedan claves que no existan en el catálogo', () => {
  assert.deepEqual(R().identificadores().filter(id => !CATALOGO[id]), []);
});

test('respaldo: un criterio propio nunca pasa de «bajo» ni una práctica de «medio»', () => {
  const g = Object.fromEntries(informe([
    { id: 'contenido-escaso', severidad: 'alto' }, { id: 'h1-falta', severidad: 'critico' }, { id: 'noindex', severidad: 'critico' }
  ]).grupos.map(x => [x.id, x]));
  assert.equal(g['contenido-escaso'].severidad, 'bajo');
  assert.equal(g['contenido-escaso'].casos[0].severidad, 'bajo');
  assert.equal(g['h1-falta'].severidad, 'medio');
  assert.equal(g['noindex'].severidad, 'critico');
});

test('respaldo: el informe lo enseña en los cuatro formatos', () => {
  const inf = informe([{ id: 'snippet-restringido', severidad: 'alto', detalle: 'Directivas: nosnippet' }]);
  const g = inf.grupos[0];
  assert.equal(g.respaldo.nivel, 'oficial');
  const url = g.respaldo.fuentes[0].url;
  const { terminal } = require('../src/report/terminal'), { html } = require('../src/report/html'), { markdown } = require('../src/report/markdown');
  assert.match(terminal(inf, { color: false }), /documentación oficial/i);
  assert.ok(terminal(inf, { color: false, detalle: true }).includes(url), 'con --detalle salen las direcciones');
  assert.ok(html(inf).includes(`href="${url}"`), 'el HTML enlaza la fuente');
  assert.ok(markdown(inf).includes(`](${url})`), 'el Markdown enlaza la fuente');
});

/* ── Gravedades que la documentación oficial no justifica más altas ── */
const http = require('node:http');
const { auditar } = require('../src/auditoria');
const { limpiarCache } = require('../src/http');
async function ver(html) {
  limpiarCache();
  const s = http.createServer((req, res) => {
    if (req.url !== '/') { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(html);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  try {
    const r = await auditar(`http://127.0.0.1:${s.address().port}/`, { bots: false });
    return (id) => r.hallazgos.find(h => h.id === id);
  } finally { s.close(); }
}
const pagina = (title, resto = '') => `<!doctype html><html lang="es"><head><title>${title}</title></head><body><main><h1>Inicio</h1><p>${'texto de prueba '.repeat(60)}</p>${resto}</main></body></html>`;

test('gravedad: canónica, sitemap y marcado son recomendaciones, no fallos', async () => {
  const de = await ver(pagina('Página de prueba para la auditoría'));
  for (const id of ['canonical-falta', 'sitemap-falta', 'jsonld-falta']) assert.equal(de(id).severidad, 'bajo', id);
});

test('gravedad: Googlebot solo lee los primeros 2 MB del HTML', async () => {
  const de = await ver(pagina('Página de prueba para la auditoría', `<!--${'x'.repeat(2.1 * 1024 * 1024)}-->`));
  assert.equal(de('html-pesado').severidad, 'alto');
  assert.match(de('html-pesado').detalle, /2 MB/);
});

test('title: se mide en píxeles, como lo corta Google, y no en letras', async () => {
  // 72 letras estrechas: caben. 57 mayúsculas anchas: no caben.
  assert.equal((await ver(pagina('Fiabilidad fiscal: límites, tributos y litigios | Filial Lliria i Fills')))('title-largo'), undefined);
  const ancho = (await ver(pagina('DISEÑO WEB PARA EMPRESAS EN SABADELL, TERRASSA Y BARCELONA')))('title-largo');
  assert.equal(ancho.severidad, 'bajo');
  assert.match(ancho.detalle, /px/);
});

test('title: dice qué parte se perdería', async () => {
  const x = (await ver(pagina('Cómo elegir la asesoría adecuada para tu empresa cuando cambias de forma jurídica | Alex Vendrell')))('title-largo');
  assert.match(x.detalle, /Se perdería: «.*jurídica/);
});

test('texto: el ancho estimado coincide con Arial', () => {
  const { anchoPx } = require('../src/util/texto');
  // Medido en Chromium con Arial a 20 px
  assert.ok(Math.abs(anchoPx('Auditoría SEO, GEO y AEO para despachos', 20) - ANCHO_CHROMIUM) < 2);
});
const ANCHO_CHROMIUM = 394.64;

test('catálogo: todo aviso que emite el código tiene su ficha, y no sobra ninguna', () => {
  const fs = require('node:fs'), path = require('node:path');
  const raiz = path.join(__dirname, '..', 'src');
  const codigo = fs.readdirSync(raiz, { recursive: true }).filter(f => /\.js$/.test(f) && !/^(catalogo|respaldo)\.js$/.test(f)).map(f => fs.readFileSync(path.join(raiz, f), 'utf8')).join('\n');
  const emitidos = new Set([...codigo.matchAll(/\bh\(\s*'([a-z0-9-]+)'/g)].map(m => m[1]));
  assert.ok(emitidos.size > 150, `solo se han localizado ${emitidos.size}`);
  assert.deepEqual([...emitidos].filter(id => !CATALOGO[id]).sort(), [], 'avisos sin ficha');
  assert.deepEqual(Object.keys(CATALOGO).filter(id => !codigo.includes(`'${id}'`)).sort(), [], 'fichas que nadie usa');
});

test('respaldo: docs/comprobaciones.md está al día con el código', () => {
  const { documento } = require('../scripts/comprobaciones');
  const archivo = require('node:path').join(__dirname, '..', 'docs', 'comprobaciones.md');
  const texto = documento();
  for (const id of R().identificadores()) assert.ok(texto.includes('`' + id + '`'), id);
  assert.equal(require('node:fs').readFileSync(archivo, 'utf8'), texto, 'actualízalo con: node scripts/comprobaciones.js');
});
