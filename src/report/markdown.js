'use strict';
const { rango, n100 } = require('./ia');
const { NOMBRE_SEV } = require('../informe');
const { alcance, titulo } = require('./terminal');

function markdown(inf) {
  const m = inf.meta;
  const ruta = (u) => { try { const x = new URL(u); return x.origin === m.origen ? (decodeURI(x.pathname) + x.search) : u; } catch { return u; } };
  const s = inf.resumen.porSev;
  const L = [];
  L.push(`# ${titulo(m)}${m.titulo && m.titulo !== 'LinkedIn' ? ` · ${m.titulo}` : ''}`, '');
  L.push(`${new Date(m.fecha).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })} · ${alcance(m)}`, '');
  L.push('## Resumen', '');
  L.push(`| Críticos | Altos | Medios | Bajos | Correctos |`, `|---|---|---|---|---|`, `| ${s.critico} | ${s.alto} | ${s.medio} | ${s.bajo} | ${s.ok} |`, '');
  const est = { mal: 'Requiere atención', mejorable: 'Mejorable', bien: 'Correcto' };
  L.push('| Área | Estado | A revisar |', '|---|---|---|');
  inf.resumen.areas.forEach(a => L.push(`| ${a.nombre} | ${est[a.estado]} | ${a.problemas} |`));
  L.push('');
  if (inf.comparacion) {
    const x = inf.comparacion;
    L.push('## Evolución', '', `Casos a revisar: ${x.casosAntes} → ${x.casosAhora}`, '');
    x.resueltos.forEach(r => L.push(`- ✓ Resuelto: ${r.titulo} (${r.antes} → 0)`));
    x.mejoran.forEach(r => L.push(`- Mejora: ${r.titulo} (${r.antes} → ${r.ahora})`));
    x.empeoran.forEach(r => L.push(`- Empeora: ${r.titulo} (${r.antes} → ${r.ahora})`));
    x.nuevos.forEach(r => L.push(`- Nuevo: ${r.titulo} (${r.ahora})`));
    L.push('');
  }
  if (inf.linkedin && inf.linkedin.ssi) {
    const x = inf.linkedin.ssi;
    L.push('## LinkedIn · Social Selling Index', '', `**${x.total}/100**${x.sector != null ? ` · top ${x.sector} % de tu sector` : ''}${x.red != null ? ` · top ${x.red} % de tu red` : ''}`, '', '| Pilar | Puntuación | Estado |', '|---|---|---|');
    x.pilares.forEach(p => L.push(`| ${p.nombre} | ${p.valor}/25 | ${p.banda} |`));
    L.push('', '### Plan de acción', '');
    x.plan.forEach(pl => { L.push(`**${pl.pilar}** (${pl.valor}/25)`, ''); pl.acciones.forEach(a => L.push(`- ${a}`)); L.push(''); });
  }
  const am = inf.linkedin && inf.linkedin.exportacion && inf.linkedin.exportacion.actividadMensual;
  if (am) {
    L.push('## LinkedIn · actividad mes a mes', '', `| Actividad | Pilar | ${am.meses.join(' | ')} |`, `|---|---|${'---|'.repeat(am.meses.length)}`);
    am.series.forEach(x => L.push(`| ${x.nombre} | ${x.pilar} | ${x.valores.join(' | ')} |`));
    L.push('', 'El último mes está sin terminar. Datos de la exportación oficial de la cuenta: solo recuentos.', '');
  }
  if (inf.registros) {
    const rg = inf.registros;
    L.push('## Rastreo real · registros del servidor', '', `${rg.validas} peticiones${rg.dias ? ` en ${rg.dias} días` : ''}.`, '', '| Agente | Visitas | Páginas | Con error | Última |', '|---|---|---|---|---|');
    rg.bots.forEach(b => L.push(`| ${b.token} | ${b.visitas} | ${b.paginas} | ${(b.estados['4xx'] || 0) + (b.estados['5xx'] || 0) - ((b.codigos || {})[429] || 0)}${(b.codigos || {})[429] ? ` (+${b.codigos[429]} con 429)` : ''} | ${(b.ultima || '').slice(0, 10)} |`));
    L.push('');
  }
  const ia = inf.ia;
  if (ia && ia.proveedores && ia.proveedores.length) {
    L.push('## Visibilidad en asistentes de IA', '');
    if (ia.frecuencias.length) {
      L.push('| Nombre | Respuestas | Frecuencia | Margen (95 %) |', '|---|---|---|---|');
      ia.frecuencias.forEach(f => L.push(`| ${f.nombre}${f.propia ? ' (tu marca)' : ''} | ${f.k} de ${f.n} | ${n100(f.p)} % | ${rango(f)} |`));
      L.push('', '| Asistente | Te nombra | Lee tu web | La cita |', '|---|---|---|---|');
      ia.proveedores.filter(p => p.n).forEach(p => L.push(`| ${p.proveedor} | ${p.menciones.k} de ${p.n} | ${p.leidas.k} de ${p.n} | ${p.citas.k} de ${p.n} |`));
      L.push('');
    }
    ia.proveedores.filter(p => p.marca.n).forEach(p => L.push(`- ${p.proveedor}, al preguntar por la marca: cita la web en ${p.marca.citas} de ${p.marca.n} respuestas.`));
    L.push('');
  }
  const problemas = inf.grupos.filter(g => !['ok', 'info'].includes(g.severidad));
  L.push('## Hallazgos por prioridad', '');
  for (const g of problemas) {
    L.push(`### ${NOMBRE_SEV[g.severidad]} · ${g.titulo}`, '');
    L.push(`*${g.areaNombre}${g.casos.length > 1 ? ` · ${g.casos.length} casos` : ''}*`, '');
    if (g.porque) L.push(`**Por qué importa.** ${g.porque}`, '');
    if (g.arreglo) L.push(`**Cómo se arregla.** ${g.arreglo}`, '');
    if (g.respaldo) L.push(`**En qué se apoya.** ${g.respaldo.nombre}${g.respaldo.fuentes.length ? ': ' + g.respaldo.fuentes.map(x => `[${x.autor}, ${x.titulo}](${x.url})`).join('; ') : ''}.`, '');
    g.variantes.slice(0, 25).forEach(v => {
      const urls = m.modo === 'sitio' ? (v.urls.length > 1 ? `${v.urls.length} páginas: ` : '') + v.urls.slice(0, 10).map(u => `\`${ruta(u)}\``).join(', ') + (v.urls.length > 10 ? '…' : '') : '';
      L.push(`- ${[(v.detalle || '').replace(/\|/g, '\\|'), urls].filter(Boolean).join(' — ')}`);
    });
    if (g.variantes.length > 25) L.push(`- … y ${g.variantes.length - 25} más`);
    L.push('');
  }
  const info = inf.grupos.filter(g => g.severidad === 'info');
  if (info.length) { L.push('## Para tener en cuenta', ''); info.forEach(g => L.push(`- **${g.titulo}**${g.casos[0].detalle ? ` — ${g.casos[0].detalle}` : ''}`)); L.push(''); }
  const oks = inf.grupos.filter(g => g.severidad === 'ok');
  if (oks.length) { L.push('## Lo que está bien', ''); oks.forEach(g => L.push(`- ${g.titulo}${g.casos.length > 1 ? ` (${g.casos.length} páginas)` : g.casos[0].detalle ? ` — ${g.casos[0].detalle}` : ''}`)); L.push(''); }
  L.push('---', '', `Generado con auditor-geo ${m.version}. ${ia ? 'La visibilidad en IA es una muestra de las API con fecha, no lo que verá cada usuario. ' : 'No consulta a los asistentes de IA. '}No sustituye a Search Console; las comprobaciones de contenido son heurísticas.`);
  return L.join('\n');
}

module.exports = { markdown };
