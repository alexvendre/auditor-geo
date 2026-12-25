'use strict';
const { rango, n100 } = require('./ia');
const { NOMBRE_SEV } = require('../informe');

function terminal(inf, { color = true, detalle = false } = {}) {
  const c = color
    ? { critico: '\x1b[41m\x1b[97m', alto: '\x1b[31m', medio: '\x1b[33m', bajo: '\x1b[36m', info: '\x1b[2m', ok: '\x1b[32m', neg: '\x1b[1m', dim: '\x1b[2m', off: '\x1b[0m' }
    : { critico: '', alto: '', medio: '', bajo: '', info: '', ok: '', neg: '', dim: '', off: '' };
  const L = [];
  const m = inf.meta;
  const ruta = (u) => { try { const x = new URL(u); return x.origin === m.origen ? (x.pathname + x.search) : u; } catch { return u; } };
  const etiqueta = (s) => `${c[s]}${(' ' + NOMBRE_SEV[s].toUpperCase() + ' ').padEnd(10)}${c.off}`;

  L.push('');
  L.push(`${c.neg}${titulo(m)}${c.off}  ${m.url || (m.titulo !== 'LinkedIn' ? m.titulo : '')}`);
  L.push(`${c.dim}${alcance(m)} · ${new Date(m.fecha).toLocaleString('es-ES')} · ${m.duracionS} s · auditor-geo ${m.version}${c.off}`);

  const s = inf.resumen.porSev;
  L.push('');
  L.push(`${c.neg}Resumen${c.off}  ${c.critico} ${s.critico} críticos ${c.off}  ${c.alto}${s.alto} altos${c.off} · ${c.medio}${s.medio} medios${c.off} · ${c.bajo}${s.bajo} bajos${c.off} · ${c.ok}${s.ok} correctos${c.off}`);
  for (const a of inf.resumen.areas) {
    const icono = a.estado === 'mal' ? `${c.alto}●${c.off}` : a.estado === 'mejorable' ? `${c.medio}●${c.off}` : `${c.ok}●${c.off}`;
    L.push(`  ${icono} ${a.nombre.padEnd(34)} ${c.dim}${a.problemas} a revisar · ${a.correctos} correctos${c.off}`);
  }

  modulos(inf, L, c);

  const problemas = inf.grupos.filter(g => !['ok', 'info'].includes(g.severidad));
  const info = inf.grupos.filter(g => g.severidad === 'info');
  const oks = inf.grupos.filter(g => g.severidad === 'ok');

  L.push('');
  L.push(`${c.neg}Hallazgos por prioridad${c.off}`);
  if (!problemas.length) L.push(`  ${c.ok}No se han encontrado problemas.${c.off}`);
  for (const g of problemas) {
    const n = g.casos.length;
    L.push('');
    L.push(`${etiqueta(g.severidad)} ${c.neg}${g.titulo}${c.off}${n > 1 ? `  ${c.dim}${n} casos${c.off}` : ''}  ${c.dim}[${g.areaNombre}${g.respaldo ? ' · ' + g.respaldo.nombre.toLowerCase() : ''}]${c.off}`);
    const max = detalle ? Infinity : 4;
    g.variantes.slice(0, max).forEach(v => {
      let linea = v.detalle || '';
      if (m.modo === 'sitio') {
        const rutas = v.urls.map(ruta);
        linea = v.urls.length === 1 ? rutas[0] + (linea ? ' — ' + linea : '')
          : (linea ? linea + ' — ' : '') + `${v.urls.length} páginas: ${rutas.slice(0, detalle ? rutas.length : 3).join(', ')}${!detalle && rutas.length > 3 ? '…' : ''}`;
      }
      if (linea) L.push(`           ${c.dim}${linea.slice(0, detalle ? 100000 : 400)}${c.off}`);
    });
    if (g.variantes.length > max) L.push(`           ${c.dim}… y ${g.variantes.length - max} más (usa --detalle o el informe HTML)${c.off}`);
    if (g.arreglo) L.push(`           → ${g.arreglo}`);
    if (detalle && g.respaldo) g.respaldo.fuentes.forEach(x => L.push(`           ${c.dim}${x.autor}: ${x.titulo} · ${x.url}${c.off}`));
  }

  if (info.length) {
    L.push('');
    L.push(`${c.neg}Para tener en cuenta${c.off}`);
    info.forEach(g => L.push(`  ${c.dim}·${c.off} ${g.titulo}${g.casos[0].detalle ? ` ${c.dim}— ${g.casos[0].detalle.slice(0, 160)}${c.off}` : ''}`));
  }

  if (oks.length) {
    L.push('');
    L.push(`${c.neg}Correcto${c.off}`);
    oks.forEach(g => L.push(`  ${c.ok}✓${c.off} ${g.titulo}${g.casos.length > 1 ? ` ${c.dim}(${g.casos.length} páginas)${c.off}` : g.casos[0].detalle ? ` ${c.dim}— ${g.casos[0].detalle.slice(0, 140)}${c.off}` : ''}`));
  }

  (inf.avisos || []).forEach(a => L.push(`\n${c.medio}Aviso:${c.off} ${a}`));
  L.push('');
  return L.join('\n');
}

function titulo(m) {
  const mod = m.modulos || {};
  if (mod.web) return 'Auditoría SEO · GEO · AEO';
  if (mod.registros && !mod.ia && !mod.linkedin) return 'Rastreo real de la web';
  if (mod.linkedin && !mod.ia) return 'Estudio de LinkedIn';
  if (mod.ia && !mod.linkedin) return 'Visibilidad en asistentes de IA';
  return 'Auditoría de marca';
}

function alcance(m) {
  const partes = [];
  if (m.modo === 'sitio') partes.push(`${m.paginasHtml} páginas analizadas`);
  else if (m.modo === 'pagina') partes.push('Una página');
  const mod = m.modulos || {};
  if (mod.marca) partes.push('marca');
  if (mod.ia) partes.push('visibilidad en IA');
  if (mod.linkedin) partes.push('LinkedIn');
  if (mod.registros) partes.push('registros del servidor');
  return partes.join(' + ') || 'Auditoría';
}

const barra = (v, max, ancho = 20) => '█'.repeat(Math.round(v / max * ancho)).padEnd(ancho, '·');

function modulos(inf, L, c) {
  const cmp = inf.comparacion;
  if (cmp) {
    L.push('');
    L.push(`${c.neg}Evolución desde ${cmp.fechaAnterior ? new Date(cmp.fechaAnterior).toLocaleDateString('es-ES') : 'la auditoría anterior'}${c.off}  ${c.dim}casos a revisar: ${cmp.casosAntes} → ${cmp.casosAhora}${c.off}`);
    cmp.resueltos.forEach(x => L.push(`  ${c.ok}✓ Resuelto${c.off}  ${x.titulo} ${c.dim}(${x.antes})${c.off}`));
    cmp.mejoran.forEach(x => L.push(`  ${c.ok}↓ Mejora${c.off}    ${x.titulo} ${c.dim}${x.antes} → ${x.ahora}${c.off}`));
    cmp.empeoran.forEach(x => L.push(`  ${c.alto}↑ Empeora${c.off}   ${x.titulo} ${c.dim}${x.antes} → ${x.ahora}${c.off}`));
    cmp.nuevos.forEach(x => L.push(`  ${c.alto}+ Nuevo${c.off}     ${x.titulo} ${c.dim}(${x.ahora})${c.off}`));
    if (!cmp.resueltos.length && !cmp.mejoran.length && !cmp.empeoran.length && !cmp.nuevos.length) L.push(`  ${c.dim}Sin cambios.${c.off}`);
    (cmp.avisos || []).forEach(a => L.push(`  ${c.medio}Ojo:${c.off} ${a}`));
  }
  const li = inf.linkedin;
  if (li && li.ssi) {
    const s = li.ssi;
    L.push('');
    L.push(`${c.neg}LinkedIn · Social Selling Index${c.off}  ${c.neg}${s.total}${c.off}/100${s.sector != null ? `  ${c.dim}top ${s.sector} % sector${s.red != null ? ` · top ${s.red} % red` : ''}${c.off}` : ''}${s.tendencia ? `  ${s.tendencia.delta >= 0 ? c.ok + '+' : c.alto}${s.tendencia.delta}${c.off} ${c.dim}desde ${s.tendencia.fechaPrevia.slice(0, 10)}${c.off}` : ''}`);
    s.pilares.forEach(p => {
      const col = p.banda === 'débil' ? c.alto : p.banda === 'mejorable' ? c.medio : c.ok;
      L.push(`  ${p.nombre.padEnd(36)} ${col}${barra(p.valor, 25)}${c.off} ${String(p.valor).padStart(5)}/25  ${c.dim}${p.banda}${c.off}`);
    });
    if (s.plan.length) {
      L.push(`  ${c.neg}Plan para las próximas semanas${c.off}`);
      s.plan.forEach(pl => { L.push(`  ${pl.pilar} (${pl.valor}/25)`); pl.acciones.forEach(a => L.push(`    ${c.dim}·${c.off} ${a}`)); });
    }
  }
  if (li && li.exportacion) {
    const e = li.exportacion;
    const act = e.actividad || {};
    L.push('');
    L.push(`${c.neg}LinkedIn · actividad (últimos 90 días)${c.off}`);
    L.push(`  ${[e.red ? `${e.red.contactos} contactos (+${e.red.nuevos90})` : null, `${act.publicaciones90 ?? '—'} publicaciones (~${act.porSemana ?? 0}/sem.)`, act.comentarios90 != null ? `${act.comentarios90} comentarios` : null, `${e.recomendaciones ?? 0} recomendaciones`, e.aptitudes != null ? `${e.aptitudes} aptitudes` : null].filter(Boolean).join(' · ')}`);
  }
  const rg = inf.registros;
  if (rg) {
    L.push('');
    L.push(`${c.neg}Rastreo real · registros del servidor${c.off}  ${c.dim}${rg.validas} peticiones${rg.dias ? ` en ${rg.dias} días` : ''}${rg.verificado ? ' · IP verificadas' : ''}${c.off}`);
    if (!rg.bots.length) L.push(`  ${c.dim}Ningún rastreador conocido en el periodo.${c.off}`);
    if (rg.otros && rg.otros.length) L.push(`  ${c.dim}Otros bots: ${rg.otros.map(o => `${o.nombre} (${o.visitas})`).join(', ')}${c.off}`);
    rg.bots.forEach(b => {
      const lim = (b.codigos || {})[429] || 0; const err = (b.estados['4xx'] || 0) + (b.estados['5xx'] || 0) - lim;
      const ver = b.verificadas != null ? `  ${c.dim}${b.verificadas} verificadas · ${b.falsas} falsas${c.off}` : '';
      L.push(`  ${b.token.padEnd(18)} ${String(b.visitas).padStart(6)} visitas  ${String(b.paginas).padStart(4)} páginas  ${err ? c.alto : c.dim}${err} con error${c.off}${lim ? `, ${lim} con 429` : ''}${ver}  ${c.dim}${b.ultima ? 'última ' + b.ultima.slice(0, 10) : ''}${c.off}`);
    });
  }
  const ia = inf.ia;
  if (ia && ia.asistentes && ia.asistentes.length) {
    L.push('');
    L.push(`${c.neg}Visibilidad en asistentes de IA${c.off}  ${c.dim}${ia.registros.length} respuestas a ${ia.consultas.length} consultas${c.off}`);
    const ancho = Math.max(...ia.frecuencias.map(f => f.nombre.length), 12) + 2;
    ia.frecuencias.forEach(f => L.push(`  ${f.propia ? c.neg : ''}${f.nombre.padEnd(ancho)}${c.off}${`${f.k} de ${f.n}`.padStart(11)}  ${`${n100(f.p)} %`.padStart(5)}  ${c.dim}margen ${rango(f)}${c.off}`));
    ia.asistentes.filter(p => p.n).forEach(p => L.push(`  ${c.dim}${p.nombre}: te nombra ${p.menciones.k} de ${p.n} · cita tu web ${p.citas ? `${p.citas.k} de ${p.citas.n}` : 'sin fuentes anotadas'}${c.off}`));
    ia.asistentes.filter(p => p.marca.conFuentes).forEach(p => L.push(`  ${c.dim}${p.nombre}, al preguntar por la marca: cita tu web en ${p.marca.citas} de ${p.marca.conFuentes}${c.off}`));
  }
  const mc = inf.marca;
  if (mc && mc.perfiles && mc.perfiles.length) {
    L.push('');
    L.push(`${c.neg}Marca · perfiles externos${c.off}  ${c.dim}${mc.nombre || ''}${c.off}`);
    mc.perfiles.forEach(p => L.push(`  ${p.plataforma.padEnd(24)} ${p.estado === 'no existe' ? c.alto : p.estado === 'enlaza a la web' ? c.ok : c.dim}${p.estado}${c.off}  ${c.dim}${p.url}${c.off}`));
  }
}

module.exports = { terminal, alcance, titulo };
