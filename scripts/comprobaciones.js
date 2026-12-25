#!/usr/bin/env node
'use strict';
/** Escribe docs/comprobaciones.md: qué comprueba el auditor y en qué se apoya cada cosa. */
const fs = require('fs'), path = require('path');
const { CATALOGO, AREAS } = require('../src/catalogo');
const { NIVELES, CONSULTADAS, respaldo, identificadores } = require('../src/respaldo');

function documento() {
  const ids = identificadores();
  const cuantas = (nivel) => ids.filter(id => respaldo(id).nivel === nivel).length;
  const fila = (id) => {
    const r = respaldo(id);
    return `| ${CATALOGO[id].titulo}<br>\`${id}\` | ${r.nombre} | ${r.fuentes.map(f => `[${f.autor}: ${f.titulo}](${f.url})`).join('<br>') || '—'} |`;
  };
  return `<!-- Generado con «node scripts/comprobaciones.js». No se edita a mano. -->
# Qué comprueba auditor-geo y en qué se apoya

${ids.length} comprobaciones. No todo lo que se dice del SEO o del GEO tiene la misma solidez, así que cada
una declara de dónde sale. Fuentes consultadas el ${CONSULTADAS}, en parte a través de los extractos del
buscador. Si alguna ya no dice lo mismo, abre una incidencia.

| En qué se apoya | Qué significa | Comprobaciones |
|---|---|---|
${Object.entries(NIVELES).map(([k, n]) => `| **${n.nombre}** | ${n.explica} | ${cuantas(k)} |`).join('\n')}

El texto entre comillas de código es el identificador que aparece en el informe JSON. La explicación y
el arreglo de cada una están en [\`src/catalogo.js\`](../src/catalogo.js).
${Object.entries(AREAS).map(([k, nombre]) => {
    const suyas = ids.filter(id => CATALOGO[id].area === k);
    return suyas.length ? `\n## ${nombre}\n\n| Comprobación | En qué se apoya | Fuente |\n|---|---|---|\n${suyas.map(fila).join('\n')}\n` : '';
  }).join('')}`;
}

module.exports = { documento };
if (require.main === module) {
  const archivo = path.join(__dirname, '..', 'docs', 'comprobaciones.md');
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, documento());
  console.log(`Actualizado ${path.relative(process.cwd(), archivo)}`);
}
