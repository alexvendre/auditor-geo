'use strict';
/**
 * Estudio de LinkedIn sin depender del SSI, que ya no está al alcance de todas las cuentas.
 * Formatos: https://www.linkedin.com/help/linkedin/answer/50191
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../src/linkedin');

const AHORA = new Date(2026, 11, 24, 12).getTime();
const ids = (r) => r.hallazgos.map(h => h.id);
const de = (r, id) => r.hallazgos.find(h => h.id === id);
const PERFIL = 'First Name,Last Name,Headline,Summary,Industry,Websites\nAna,Pi,"Ayudo a despachos a captar clientes",Hola,Marketing,https://x.es\n';
const CONTACTOS = 'Notes:\n"Aviso de LinkedIn."\n\nFirst Name,Last Name,URL,Connected On\nA,B,u,10 Dec 2026\nC,D,u,01 Dec 2026\nE,F,u,30 Nov 2026\nG,H,u,02 Jan 2025\n';

test('linkedin: lee los contactos sin correo, empresa ni cargo (formato desde el 20-12-2026)', () => {
  assert.deepEqual(L.analizarExportacion({ 'Connections.csv': CONTACTOS }, AHORA).datos.red, { contactos: 4, nuevos90: 3 });
});

test('linkedin: actividad mes a mes, con los meses vacíos y lo que no está en la exportación', () => {
  const { meses, series } = L.analizarExportacion({
    'Connections.csv': CONTACTOS,
    'Shares.csv': 'Date,ShareLink,ShareCommentary\n2026-12-02 10:00:00,u,x\n2026-10-31 23:00:00,u,x\n2026-10-01 00:30:00,u,x\n2026-06-30 10:00:00,u,x\n',
    'Comments.csv': 'Date,Link,Message\n2026-11-05 10:00:00,u,x\n',
    'Invitations.csv': 'From,To,Sent At,Message,Direction\nyo,A,"12/18/26, 9:12 AM",,OUTGOING\nB,yo,"12/18/26, 9:12 AM",,INCOMING\n',
    'SearchQueries.csv': 'Time,Search Query\n2026/12/20 10:00:00 UTC,gerente asesoría\n'
  }, AHORA).datos.actividadMensual;
  assert.deepEqual(meses, ['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  const valores = (n) => (series.find(s => s.nombre === n) || {}).valores;
  assert.deepEqual(valores('Publicaciones'), [0, 0, 0, 2, 0, 1]);
  assert.deepEqual(valores('Comentarios'), [0, 0, 0, 0, 1, 0]);
  assert.deepEqual(valores('Contactos nuevos'), [0, 0, 0, 0, 1, 2]);
  assert.deepEqual(valores('Invitaciones enviadas'), [0, 0, 0, 0, 0, 1]);
  assert.deepEqual(valores('Búsquedas'), [0, 0, 0, 0, 0, 1]);
  assert.equal(valores('Reacciones'), undefined, 'sin archivo no hay cero');
  assert.ok(!JSON.stringify(series).includes('gerente'), 'lo que se buscó no sale en los datos');
});

test('linkedin: si solo ha llegado la primera entrega lo explica y no habla de inactividad', () => {
  const r = L.analizarExportacion({ 'Profile.csv': PERFIL, 'Skills.csv': 'Name\nSEO\n' }, AHORA);
  assert.match(de(r, 'li-export-incompleta').detalle, /Shares\.csv.*Connections\.csv/);
  assert.match(de(r, 'li-export-incompleta').detalle, /48 horas/);
  assert.ok(!ids(r).some(i => /publicar|comenta|estancada/.test(i)));
});

test('linkedin: sin el archivo de recomendaciones ni el del perfil no dice que falten', () => {
  assert.ok(!ids(L.analizarExportacion({ 'Connections.csv': CONTACTOS }, AHORA)).includes('li-recomendaciones'));
  assert.ok(ids(L.analizarExportacion({ 'Profile.csv': PERFIL }, AHORA)).includes('li-recomendaciones'));
});

test('linkedin: la lista de comprobación no pide funciones retiradas ni falla con listas antiguas', () => {
  assert.ok(!('modoCreadorTemas' in L.CHECKLIST), 'LinkedIn retiró los temas del perfil en 2024');
  const ejemplo = require('../ejemplos/linkedin-checklist.json');
  assert.deepEqual(Object.keys(ejemplo).filter(k => !k.startsWith('_')).sort(), Object.keys(L.CHECKLIST).sort());
  assert.ok(!ids(L.estudioLinkedIn({ checklist: { modoCreadorTemas: false } })).includes('li-checklist-pendiente'));
});

test('linkedin: el proyecto de ejemplo no lleva puntuaciones inventadas', () => {
  assert.equal(require('../ejemplos/proyecto.ejemplo.json').linkedin.ssi, null);
});

test('linkedin: el informe enseña la evolución mensual sin necesitar el SSI', () => {
  const { construir } = require('../src/informe');
  const r = L.analizarExportacion({ 'Connections.csv': CONTACTOS }, AHORA);
  const html = require('../src/report/html').html(construir({
    meta: { titulo: 'x', fecha: '2026-12-24T10:00:00Z', duracionS: 1, version: '0', modulos: { linkedin: true }, opciones: {} },
    hallazgos: r.hallazgos.map(h => ({ ...h, area: 'linkedin' })), paginas: [], sitio: {}, avisos: [], linkedin: { exportacion: r.datos }
  }));
  const seccion = html.slice(html.indexOf('id="linkedin-actividad"'), html.indexOf('</section>', html.indexOf('id="linkedin-actividad"')));
  assert.match(seccion, /jul[\s\S]*dic/);
  assert.match(seccion, /Contactos nuevos[\s\S]*Relaciones/);
  assert.ok(!/undefined|NaN/.test(seccion));
});
