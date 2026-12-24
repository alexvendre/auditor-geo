#!/usr/bin/env node
'use strict';
/**
 * Regenera src/vocabulario.json con los tipos y propiedades de schema.org.
 *   npm pack schema-dts && tar xzf schema-dts-*.tgz
 *   node scripts/vocabulario.js package/dist/schema.d.ts package/package.json
 */
const fs = require('fs'), path = require('path');
const [dts, pkg] = process.argv.slice(2);
if (!dts || !pkg) { console.error('Uso: node scripts/vocabulario.js <schema.d.ts> <package.json>'); process.exit(1); }
const t = fs.readFileSync(dts, 'utf8');
const padresBase = {}, propiedades = new Set();
for (const m of t.matchAll(/interface (\w+)Base extends ([^{]+)\{([\s\S]*?)\n\}/g)) {
  padresBase[m[1]] = [...m[2].matchAll(/(\w+)Base\b/g)].map(x => x[1]);
  for (const p of m[3].matchAll(/^\s+"([a-zA-Z]\w*)"\??:/gm)) propiedades.add(p[1]);
}
const tipos = {};
for (const m of t.matchAll(/interface \w+Leaf extends (\w+)Base[^{]*\{\s*"@type": "(\w+)"/g)) {
  tipos[m[2]] = m[1] === m[2] ? padresBase[m[2]] : [m[1]];
}
for (const [n, p] of Object.entries(padresBase)) if (!tipos[n]) tipos[n] = p;
// Los tipos de otros vocabularios (GS1, FIBO) aparecen con el nombre de su dominio: no son de schema.org
for (const n of Object.keys(tipos)) {
  if (/^(ref|spec)_/.test(n)) delete tipos[n];
  else tipos[n] = [...new Set(tipos[n])].filter(p => !/^(ref|spec)_/.test(p));
}
const version = JSON.parse(fs.readFileSync(pkg, 'utf8')).version;
const orden = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
fs.writeFileSync(path.join(__dirname, '../src/vocabulario.json'), JSON.stringify({
  fuente: `Vocabulario de schema.org (CC BY-SA 3.0), extraído de schema-dts ${version}`,
  tipos: orden(tipos), propiedades: [...propiedades].sort()
}) + '\n');
console.log(`${Object.keys(tipos).length} tipos y ${propiedades.size} propiedades`);
