'use strict';
/**
 * Sección de visibilidad en IA del informe HTML.
 *
 * Cada fila lleva el dato escrito y su dibujo: un punto para la frecuencia observada y una
 * línea para el margen. La marca va en color y el resto en gris: la pregunta es dónde estás
 * tú. No se informa de posiciones, porque el orden cambia en casi todas las respuestas.
 */

const n100 = (x) => Math.round(x * 100);
const rango = (w) => `${n100(w.inf)}–${n100(w.sup)} %`;

/* Las marcas son bordes, no fondos: así también salen al imprimir. */
const CSS = `
.margenes{--marca:#008a7a;--resto:#8a939b}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .margenes{--marca:#1fa89c;--resto:#6f7982}}
:root[data-theme=dark] .margenes{--marca:#1fa89c;--resto:#6f7982}
.apilable tbody th{color:var(--txt);font-size:14px;font-weight:400}.margenes .propia th{font-weight:600}
.margenes td{vertical-align:middle}.num{white-space:nowrap;font-variant-numeric:tabular-nums}
.eje{position:relative;height:20px;min-width:190px;background:linear-gradient(90deg,var(--borde) 1px,transparent 1px) 0 0/25% 100%;border-right:1px solid var(--borde)}
.eje i{position:absolute;top:50%;box-sizing:border-box}
.eje-margen{border-top:2px solid var(--resto);transform:translateY(-50%);min-width:2px}
.eje-valor{width:14px;height:14px;border:7px solid var(--resto);border-radius:50%;transform:translate(-50%,-50%);box-shadow:0 0 0 2px var(--panel)}
.propia .eje-margen,.propia .eje-valor{border-color:var(--marca)}
.eje-escala{position:relative;height:1.5em;min-width:190px;font-weight:400}
.eje-escala span{position:absolute;white-space:nowrap;transform:translateX(-50%)}.eje-escala span:first-child{transform:none}.eje-escala span:last-child{transform:translateX(-100%)}
.doscol{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:0 28px}
.respuestas details{background:var(--panel);border:1px solid var(--borde);border-radius:10px;margin:10px 0}
.respuestas summary::before{content:"+";width:1ch;color:var(--dim);font-weight:600}.respuestas details[open]>summary::before{content:"–"}
.respuesta{border-top:1px solid var(--borde);padding:12px 16px}.respuesta p{margin:0}
.respuesta pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:14px;margin:6px 0}
@media (max-width:640px){
.apilable thead{display:none}.apilable tr{display:grid;grid-template-columns:1fr auto;border-bottom:1px solid var(--borde);padding:8px 0}.apilable tr:last-child{border-bottom:0}
.apilable th,.apilable td{border-bottom:0;padding:5px 12px}.apilable .ancho{grid-column:1/-1}
.apilable td[data-t]::before{content:attr(data-t) ": ";color:var(--dim)}
}
@media print{.respuestas{display:none}}
`;

function eje(w) {
  if (!w) return '—';
  return `<div class="eje" role="img" aria-label="${n100(w.p)} %, entre el ${n100(w.inf)} % y el ${n100(w.sup)} %"><i class="eje-margen" style="left:${(w.inf * 100).toFixed(1)}%;width:${((w.sup - w.inf) * 100).toFixed(1)}%"></i><i class="eje-valor" style="left:${(w.p * 100).toFixed(1)}%"></i></div>`;
}
const escala = `<div class="eje-escala dim" aria-hidden="true">${[0, 25, 50, 75, 100].map(x => `<span style="left:${x}%">${x}${x % 100 ? '' : ' %'}</span>`).join('')}</div>`;
const numero = (w) => `<td class="num ancho"><strong>${n100(w.p)} %</strong> <span class="dim">${rango(w)}</span></td>`;

function seccionIA(ia, esc) {
  if (!ia || !ia.registros || !ia.registros.length) return '';
  const buenas = ia.registros.filter(r => !r.error);
  const libres = buenas.filter(r => !r.conMarca);
  const lugar = ia.lugar ? [ia.lugar.ciudad, ia.lugar.pais].filter(Boolean).join(', ') : '';
  const partes = [`<p class="dim">${buenas.length} respuestas a ${ia.consultas.length} consultas · ${esc(new Date(ia.registros[0].fecha).toLocaleDateString('es-ES'))} · ${lugar ? `buscando como alguien en ${esc(lugar)}` : 'sin indicar ubicación (se puede con --pais y --ciudad)'}.</p>`];

  if (ia.frecuencias && ia.frecuencias.length) {
    partes.push(`<h3>¿Te nombran cuando no preguntan por ti?</h3>
<p>El punto es la proporción de respuestas en las que sale cada nombre. La línea es el margen: con esta muestra, el valor real está casi seguro (95 %) dentro de ella. Si dos líneas se pisan mucho, no hay diferencia que contar.</p>
<div class="tabla"><table class="margenes apilable"><thead><tr><th>Nombre</th><th>Respuestas</th><th>Frecuencia y margen${escala}</th><th>Valor</th></tr></thead><tbody>
${ia.frecuencias.map(f => `<tr${f.propia ? ' class="propia"' : ''}><th scope="row">${esc(f.nombre)}${f.propia ? ' <span class="dim">(tu marca)</span>' : ''}</th><td class="num">${f.k} de ${f.n}</td><td class="ancho">${eje(f)}</td>${numero(f)}</tr>`).join('')}
</tbody></table></div>`);
  }

  if (ia.proveedores.length) {
    const conLibres = ia.proveedores.some(p => p.n), conMarca = ia.proveedores.some(p => p.marca.n);
    partes.push(`<h3>Asistente por asistente</h3>
<div class="tabla"><table class="margenes apilable"><thead><tr><th>Asistente</th>${conLibres ? `<th>Te nombra</th><th>Frecuencia y margen${escala}</th><th>Lee tu web</th><th>La cita</th>` : ''}${conMarca ? '<th>Al preguntar por ti</th>' : ''}</tr></thead><tbody>
${ia.proveedores.map(p => `<tr class="propia"><th scope="row">${esc(p.proveedor)}<br><span class="dim">${esc(p.modelos.join(', '))}</span></th>${conLibres ? (p.n ? `<td class="num">${p.menciones.k} de ${p.n}</td><td class="ancho">${eje(p.menciones)}</td><td class="num ancho" data-t="Lee tu web">${p.leidas.k} de ${p.n}</td><td class="num ancho" data-t="La cita">${p.citas.k} de ${p.n}</td>` : '<td>—</td><td class="ancho">—</td><td class="ancho" data-t="Lee tu web">—</td><td class="ancho" data-t="La cita">—</td>') : ''}${conMarca ? `<td class="ancho" data-t="Al preguntar por ti">${p.marca.n ? `cita tu web en ${p.marca.citas} de ${p.marca.n}${p.marca.sinInformacion ? `; en ${p.marca.sinInformacion} dice que no encuentra información` : ''}` : '—'}</td>` : ''}</tr>`).join('')}
</tbody></table></div>`);
  }

  if (libres.length) {
    const filas = ia.consultas.filter(c => !c.conMarca).map(c => {
      const rs = libres.filter(r => r.consulta === c.texto);
      const otros = {};
      rs.forEach(r => r.competidores.forEach(x => { otros[x] = (otros[x] || 0) + 1; }));
      return `<tr><th scope="row" class="ancho">${esc(c.texto)}</th><td class="num" data-t="Te nombran">${rs.filter(r => r.mencionada).length} de ${rs.length}</td><td class="num" data-t="Te citan">${rs.filter(r => r.citada).length} de ${rs.length}</td><td class="ancho" data-t="Competidores">${esc(Object.entries(otros).sort((a, b) => b[1] - a[1]).map(([x, n]) => `${x} (${n})`).join(', ') || '—')}</td></tr>`;
    });
    partes.push(`<h3>Consulta por consulta</h3>
<div class="tabla"><table class="apilable"><thead><tr><th>Consulta</th><th class="num">Te nombran</th><th class="num">Te citan</th><th>Competidores que salen</th></tr></thead><tbody>${filas.join('')}</tbody></table></div>`);
    const lista = (titulo, texto, items) => items.length ? `<div><h3>${titulo}</h3><p class="dim">${texto}</p><ul class="lista">${items.join('')}</ul></div>` : '';
    partes.push(`<div class="doscol">
${lista('En qué webs se apoyan', 'Respuestas en las que se cita cada una.', (ia.fuentes || []).slice(0, 10).map(f => `<li>${f.propia ? `<strong>${esc(f.dominio)}</strong>` : esc(f.dominio)} <span class="dim">(${f.n})</span></li>`))}
${lista('Qué buscan antes de contestar', 'Las búsquedas que hace el asistente por dentro.', (ia.busquedas || []).slice(0, 10).map(b => `<li>${esc(b.texto)} <span class="dim">(${b.n})</span></li>`))}
</div>`);
  }

  if (buenas.length) {
    const resultado = (r) => [r.mencionada && !r.conMarca ? 'te nombra' : '', r.citada ? 'cita tu web' : r.leida ? 'leyó tu web y no la cita' : r.conMarca ? 'no cita tu web' : '', r.busco ? '' : 'sin buscar en la web'].filter(Boolean).join(', ') || 'no sales';
    partes.push(`<div class="respuestas"><h3>Las respuestas, completas</h3>
${ia.consultas.map(c => [c, buenas.filter(r => r.consulta === c.texto)]).filter(([, rs]) => rs.length).map(([c, rs]) => `<details><summary>${esc(c.texto)} <span class="dim">${rs.length === 1 ? '1 respuesta' : `${rs.length} respuestas`}</span></summary>
${rs.map(r => `<div class="respuesta"><p class="dim">${esc(r.herramienta)} · ${resultado(r)}</p><pre>${esc(r.respuesta)}</pre>${r.fuentes.length ? `<p class="dim">Fuentes: ${esc(r.fuentes.join(', '))}</p>` : ''}</div>`).join('')}</details>`).join('')}
</div>`);
  }
  return `<section id="visibilidad-ia"><h2>Visibilidad en asistentes de IA</h2>\n${partes.join('\n')}</section>`;
}

module.exports = { seccionIA, CSS, rango, n100 };
