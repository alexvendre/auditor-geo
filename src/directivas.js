'use strict';
/**
 * Directivas de meta robots y X-Robots-Tag, separadas por agente.
 * «X-Robots-Tag: Bingbot: noindex» solo afecta a Bing: leerlo como un noindex
 * general daba por desindexada una página que Google sí puede mostrar.
 */

const CON_VALOR = ['max-snippet', 'max-image-preview', 'max-video-preview', 'unavailable_after', 'ai-grounding', 'ai-training'];
const normalizar = (d) => d.trim().toLowerCase().replace(/\s*:\s*/, ':');

/**
 * @param {{name: string, content: string}[]} metas etiquetas meta de rastreadores (robots, googlebot, bingbot…)
 * @param {string} cabecera valor de X-Robots-Tag. Si llega repetida, el cliente HTTP la une con comas:
 *   lo que sigue a «agente:» se atribuye a ese agente hasta que aparezca otro.
 */
function leer(metas, cabecera) {
  const porAgente = { '*': [] };
  const anotar = (agente, d) => { if (d.trim()) (porAgente[agente] = porAgente[agente] || []).push(normalizar(d)); };
  for (const m of metas) {
    const agente = m.name.toLowerCase() === 'robots' ? '*' : m.name.toLowerCase();
    (m.content || '').split(',').forEach(d => anotar(agente, d));
  }
  let agente = '*';
  for (const trozo of (cabecera || '').split(',')) {
    const m = trozo.trim().match(/^([a-z][\w.-]*)\s*:\s*(.*)$/i);
    const nombraAgente = m && !CON_VALOR.includes(m[1].toLowerCase());
    if (nombraAgente) agente = m[1].toLowerCase();
    anotar(agente, nombraAgente ? m[2] : trozo);
  }
  return porAgente;
}

/** Lo que aplica a un agente: las directivas generales más las suyas. Si chocan, manda la más restrictiva. */
const para = (porAgente, agente) => [...porAgente['*'], ...(porAgente[agente] || [])];

module.exports = { leer, para };
