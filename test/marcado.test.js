'use strict';
/** Datos estructurados contra el vocabulario real de schema.org, no contra una lista escrita de memoria. */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const J = require('../src/jsonld');
const { auditar } = require('../src/auditoria');
const { limpiarCache } = require('../src/http');

const problemas = (datos) => J.validar(J.nodos(datos));
const desconocidos = (datos) => J.desconocidos([datos]);
async function ver(ld) {
  limpiarCache();
  const s = http.createServer((req, res) => {
    if (req.url !== '/') { res.writeHead(404); return res.end('no'); }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(`<!doctype html><html lang="es"><head><title>Página de prueba de marcado</title><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><main><h1>Inicio</h1><p>${'texto de prueba '.repeat(60)}</p></main></body></html>`);
  });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  try {
    const r = await auditar(`http://127.0.0.1:${s.address().port}/`, { bots: false });
    return (id) => r.hallazgos.filter(h => h.id === id);
  } finally { s.close(); }
}

test('marcado: cualquier subtipo de LocalBusiness se valida como negocio local', () => {
  for (const tipo of ['Dentist', 'TattooParlor', 'Winery', 'AccountingService']) {
    assert.ok(problemas({ '@context': 'https://schema.org', '@type': tipo, name: 'X' }).some(p => p.prop === 'address' && p.nivel === 'req'), tipo);
  }
});

test('marcado: un centro educativo o una administración son organizaciones, no negocios locales', () => {
  for (const tipo of ['EducationalOrganization', 'GovernmentOffice', 'LibrarySystem']) {
    const p = problemas({ '@context': 'https://schema.org', '@type': tipo, name: 'X' });
    if (tipo === 'EducationalOrganization') assert.ok(!p.some(x => x.prop === 'address'), 'no exige dirección');
    assert.ok(p.some(x => x.prop === 'sameAs'), `${tipo} se revisa como organización`);
  }
});

test('marcado: avisa de los tipos que no existen y propone el parecido', () => {
  assert.deepEqual(desconocidos({ '@context': 'https://schema.org', '@type': 'ArchitectureFirm', name: 'X' }).tipos, [{ nombre: 'ArchitectureFirm', parecido: null }]);
  assert.deepEqual(desconocidos({ '@context': 'https://schema.org', '@type': 'Organisation', name: 'X' }).tipos, [{ nombre: 'Organisation', parecido: 'Organization' }]);
});

test('marcado: avisa de las propiedades mal escritas y propone la correcta', () => {
  const d = desconocidos({ '@context': 'https://schema.org', '@type': 'Organization', name: 'X', sameas: ['https://x.es'], telefono: '1' });
  assert.deepEqual(d.propiedades, [{ nombre: 'sameas', tipo: 'Organization', parecido: 'sameAs' }, { nombre: 'telefono', tipo: 'Organization', parecido: null }]);
});

test('marcado: un grafo normal de WordPress no da ningún desconocido', () => {
  const grafo = { '@context': 'https://schema.org', '@graph': [
    { '@type': ['WebPage', 'AboutPage'], '@id': 'https://x.es/#webpage', url: 'https://x.es/', name: 'X', isPartOf: { '@id': 'https://x.es/#website' }, primaryImageOfPage: { '@id': 'https://x.es/#img' }, breadcrumb: { '@id': 'https://x.es/#b' }, inLanguage: 'es', potentialAction: [{ '@type': 'ReadAction', target: ['https://x.es/'] }] },
    { '@type': 'WebSite', '@id': 'https://x.es/#website', url: 'https://x.es/', name: 'X', potentialAction: [{ '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: 'https://x.es/?s={search_term_string}' }, 'query-input': { '@type': 'PropertyValueSpecification', valueRequired: true, valueName: 'search_term_string' } }] },
    { '@type': 'ImageObject', '@id': 'https://x.es/#img', url: 'https://x.es/a.jpg', contentUrl: 'https://x.es/a.jpg', width: 10, height: 10, caption: 'X' },
    { '@type': 'https://schema.org/BreadcrumbList', '@id': 'https://x.es/#b', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Inicio' }] },
    { '@type': 'schema:Person', 'schema:name': 'X', knowsAbout: ['SEO'] }
  ] };
  assert.deepEqual(desconocidos(grafo), { tipos: [], propiedades: [] });
});

test('marcado: no opina sobre vocabularios propios ni sobre otros contextos', () => {
  const vacio = { tipos: [], propiedades: [] };
  assert.deepEqual(desconocidos({ '@context': ['https://schema.org', { ex: 'https://ejemplo.org/', miDato: 'ex:miDato' }], '@type': 'Organization', name: 'X', miDato: 1, 'ex:otro': 2 }), vacio);
  assert.deepEqual(desconocidos({ '@context': 'https://www.w3.org/ns/activitystreams', '@type': 'Note', contenido: 'X' }), vacio);
});

test('marcado: los desconocidos llegan al informe', async () => {
  const de = await ver({ '@context': 'https://schema.org', '@type': 'EngineeringFirm', name: 'X', Url: 'https://x.es' });
  assert.equal(de('jsonld-tipo-desconocido')[0].severidad, 'medio');
  assert.match(de('jsonld-tipo-desconocido')[0].detalle, /EngineeringFirm/);
  assert.equal(de('jsonld-prop-desconocida')[0].severidad, 'bajo');
  assert.match(de('jsonld-prop-desconocida')[0].detalle, /Url.*url/);
});

/* ── De quién es la web ── */
const { analizar } = require('../src/html');
const { auditarMarca } = require('../src/marca');
const marca = async (grafo, nombreSitio) => {
  const ld = { '@context': 'https://schema.org', '@graph': grafo };
  const doc = analizar(`<html><head><title>Inicio</title><meta property="og:site_name" content="${nombreSitio}"><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><p>${nombreSitio}</p></body></html>`, 'https://midominio.com/');
  const r = await auditarMarca({ doc, nodosLD: doc.jsonld.flatMap(b => J.nodos(b.datos)), origen: 'https://midominio.com' });
  return { r, ids: r.hallazgos.map(h => h.id) };
};

test('marca: la universidad o la empresa de una persona no son la marca de su web', async () => {
  const { r, ids } = await marca([
    { '@type': 'WebSite', '@id': '#web', name: 'Ana Pérez Gil', url: 'https://midominio.com/', publisher: { '@id': '#ana' } },
    { '@type': 'Person', '@id': '#ana', name: 'Ana Pérez Gil', alumniOf: { '@type': 'CollegeOrUniversity', name: 'Universidad X' }, worksFor: { '@id': '#empleo' } },
    { '@type': 'Organization', '@id': '#empleo', name: 'Empresa Y' }
  ], 'Ana Pérez Gil');
  assert.equal(r.datos.nombre, 'Ana Pérez Gil');
  assert.ok(!ids.includes('marca-nombre-incoherente'));
  assert.ok(!ids.includes('marca-org-incompleta'));
});

test('marca: quien firma en la web de una empresa no es otro nombre de marca', async () => {
  const { r, ids } = await marca([
    { '@type': 'WebSite', '@id': '#web', name: 'Asesoría Prat', url: 'https://midominio.com/', publisher: { '@id': '#org' } },
    { '@type': 'Organization', '@id': '#org', name: 'Asesoría Prat', url: 'https://midominio.com/' },
    { '@type': 'Person', '@id': '#autora', name: 'Laura Soler' }
  ], 'Asesoría Prat');
  assert.equal(r.datos.nombre, 'Asesoría Prat');
  assert.ok(!ids.includes('marca-nombre-incoherente'));
});

test('entidad: los perfiles de la universidad no cuentan como los de la persona', async () => {
  const de = await ver({ '@context': 'https://schema.org', '@type': 'Person', name: 'Ana Pérez Gil', alumniOf: { '@type': 'CollegeOrUniversity', name: 'Universidad X', sameAs: ['https://es.wikipedia.org/wiki/X'] } });
  assert.equal(de('entidad-ok').length, 0);
  assert.equal(de('entidad-sin-sameas').length, 1);
});

test('generar: el JSON-LD parte de quien publica la web, no de la primera entidad que aparece', async () => {
  limpiarCache();
  const ld = { '@context': 'https://schema.org', '@graph': [
    { '@type': 'Person', '@id': '#autora', name: 'Laura Soler' },
    { '@type': 'WebSite', '@id': '#web', name: 'Asesoría Prat', publisher: { '@id': '#org' } },
    { '@type': 'Organization', '@id': '#org', name: 'Asesoría Prat', logo: 'https://midominio.com/logo.png' }] };
  const s = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<html><head><title>Inicio</title><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><p>Hola</p></body></html>`); });
  await new Promise(ok => s.listen(0, '127.0.0.1', ok));
  try {
    const { texto } = await require('../src/generar').generarSchema(`http://127.0.0.1:${s.address().port}/`, 'negocio');
    assert.match(texto, /"name": "Asesoría Prat"/);
    assert.match(texto, /logo\.png/);
  } finally { s.close(); }
});
