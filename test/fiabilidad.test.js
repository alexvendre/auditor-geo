'use strict';
/**
 * Fallos encontrados al revisar el propio auditor contra casos reales: cada prueba
 * reproduce una web que antes daba un resultado equivocado.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const zlib = require('node:zlib');
const { auditar, clave } = require('../src/auditoria');
const { pedir, limpiarCache, ajustes } = require('../src/http');
const { analizar } = require('../src/html');
const { esRutaLegal, esPregunta, esPaginacion } = require('../src/util/texto');
const R = require('../src/robots');

function servidor(manejar) {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const r = manejar(req, `http://${req.headers.host}`) || { status: 404, body: 'no' };
      res.writeHead(r.status || 200, { 'content-type': r.tipo || 'text/html; charset=utf-8', ...(r.headers || {}) });
      res.end(r.body || '');
    });
    s.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}`, cerrar: () => s.close() }));
  });
}
const ids = (r) => r.hallazgos.map(h => h.id);
const de = (r, id) => r.hallazgos.filter(h => h.id === id);
const latin1 = (s) => Buffer.from(s, 'latin1');
const parrafo = Array.from({ length: 90 }, (_, i) => `palabra${i}`).join(' ');
const doc = (cuerpo, { lang = 'es', head = '' } = {}) => `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>Página de prueba del auditor</title>${head}</head><body>${cuerpo}</body></html>`;

test.beforeEach(() => { limpiarCache(); ajustes.esperaMs = 5; });

/* ── Codificación ── */
test('codificación: respeta la que declara la cabecera', async () => {
  const s = await servidor(() => ({ tipo: 'text/html; charset=ISO-8859-1', body: latin1('<title>Asesoría en Cataluña</title>') }));
  try { assert.match((await pedir(s.url)).body, /Asesoría en Cataluña/); } finally { s.cerrar(); }
});

test('codificación: si la cabecera no dice nada, usa la del documento', async () => {
  const s = await servidor(() => ({ tipo: 'text/html', body: latin1('<html><head><meta charset="windows-1252"><title>Gestión</title>') }));
  try { assert.match((await pedir(s.url)).body, /Gestión/); } finally { s.cerrar(); }
});

test('codificación: sin declarar y con bytes que no son UTF-8, no rompe los acentos', async () => {
  const s = await servidor(() => ({ tipo: 'text/html', body: latin1('<title>Peluquería Muñoz</title>') }));
  try { assert.match((await pedir(s.url)).body, /Peluquería Muñoz/); } finally { s.cerrar(); }
});

test('codificación: avisa si los acentos se ven rotos en la propia web', async () => {
  const roto = Buffer.from('La asesoría está en Cataluña, con gestión y atención rápida', 'utf8').toString('latin1');
  const s = await servidor((req) => req.url === '/' ? { body: doc(`<main><h1>Prueba</h1><p>${roto}</p></main>`) } : null);
  try { assert.equal(de(await auditar(s.url, { bots: false }), 'texto-mojibake').length, 1); } finally { s.cerrar(); }
});

test('codificación: los acentos correctos no dan aviso', async () => {
  const s = await servidor((req) => req.url === '/' ? { body: doc('<main><h1>Asesoría</h1><p>Gestión, atención y São Paulo, Ångström, 20 °C</p></main>') } : null);
  try { assert.equal(de(await auditar(s.url, { bots: false }), 'texto-mojibake').length, 0); } finally { s.cerrar(); }
});

/* ── robots.txt ── */
test('robots: una línea Sitemap o Crawl-delay no parte el grupo (RFC 9309)', () => {
  const p = R.parsear('User-agent: GPTBot\nSitemap: https://x.es/sitemap.xml\nCrawl-delay: 5\nUser-agent: ClaudeBot\nDisallow: /\n');
  assert.equal(p.grupos.length, 1);
  assert.equal(R.permitido(p, 'GPTBot', '/').permitido, false);
});

test('robots: prioridad de reglas según los ejemplos que documenta Google', () => {
  const caso = (reglas, ruta) => R.permitido(R.parsear('User-agent: *\n' + reglas), 'Googlebot', ruta).permitido;
  assert.equal(caso('Allow: /p\nDisallow: /', '/page'), true);
  assert.equal(caso('Allow: /folder\nDisallow: /folder', '/folder/page'), true);
  assert.equal(caso('Allow: /page\nDisallow: /*.htm', '/page.htm'), false);
  assert.equal(caso('Allow: /page\nDisallow: /*.ph', '/page.php5'), true);
  assert.equal(caso('Allow: /$\nDisallow: /', '/'), true);
  assert.equal(caso('Allow: /$\nDisallow: /', '/page.htm'), false);
});

test('robots: una regla con acentos se aplica a la URL codificada', () => {
  const p = R.parsear('User-agent: *\nDisallow: /búsqueda/\n');
  assert.equal(R.permitido(p, 'Googlebot', new URL('https://x.es/búsqueda/hoja').pathname).permitido, false);
  const q = R.parsear('User-agent: *\nDisallow: /b%c3%basqueda/\n');
  assert.equal(R.permitido(q, 'Googlebot', '/b%C3%BAsqueda/hoja').permitido, false);
});

/* ── Sitemaps ── */
const conSitemap = (cuerpo, { ruta = '/sitemap.xml', tipo = 'application/xml' } = {}) => servidor((req, base) => {
  if (req.url === '/robots.txt') return { tipo: 'text/plain', body: `User-agent: *\nAllow: /\nSitemap: ${base}${ruta}\n` };
  if (req.url === ruta) return { tipo, body: cuerpo(base) };
  if (['/', '/a/', '/b/'].includes(req.url)) return { body: doc(`<main><h1>Página ${req.url}</h1><p>${parrafo}</p></main>`) };
});

test('sitemap: lee URLs dentro de CDATA', async () => {
  const s = await conSitemap(b => `<urlset><url><loc><![CDATA[${b}/a/]]></loc></url><url><loc>\n ${b}/b/ </loc></url></urlset>`);
  try { assert.equal((await auditar(s.url, { bots: false })).sitio.sitemap.urls, 2); } finally { s.cerrar(); }
});

test('sitemap: lee archivos comprimidos .xml.gz', async () => {
  const s = await conSitemap(b => zlib.gzipSync(`<urlset><url><loc>${b}/a/</loc></url></urlset>`), { ruta: '/sitemap.xml.gz', tipo: 'application/x-gzip' });
  try { assert.equal((await auditar(s.url, { bots: false })).sitio.sitemap.urls, 1); } finally { s.cerrar(); }
});

test('sitemap: lee listas de texto', async () => {
  const s = await conSitemap(b => `${b}/a/\n${b}/b/\n`, { ruta: '/sitemap.txt', tipo: 'text/plain' });
  try { assert.equal((await auditar(s.url, { bots: false })).sitio.sitemap.urls, 2); } finally { s.cerrar(); }
});

test('sitemap: una URL mal escrita se avisa y no detiene la auditoría', async () => {
  const s = await conSitemap(b => `<urlset><url><loc>/ruta-relativa/</loc></url><url><loc>${b}/a/</loc></url></urlset>`);
  try {
    const r = await auditar(s.url, { bots: false, sitio: true });
    assert.equal(de(r, 'sitemap-url-invalida').length, 1);
    assert.equal(r.sitio.sitemap.urls, 1);
  } finally { s.cerrar(); }
});

/* ── Direcciones con parámetros ── */
test('clave: distingue páginas por su parámetro e ignora los de seguimiento', () => {
  assert.notEqual(clave('https://x.es/ficha.php?id=1'), clave('https://x.es/ficha.php?id=2'));
  assert.equal(clave('https://x.es/a/?utm_source=x&gclid=1'), clave('https://www.x.es/a'));
  assert.equal(clave('https://x.es/l?b=2&a=1'), clave('https://x.es/l?a=1&b=2'));
  // WordPress escribe %c3%b1 en el sitemap y el navegador convierte «ñ» en %C3%B1
  assert.equal(clave('https://x.es/espa%c3%b1a/'), clave('https://x.es/españa/'));
});

test('rastreo: no sigue filtros, ordenaciones ni acciones, y deja las páginas limpias primero', async () => {
  const pedidas = [];
  const s = await servidor((req) => {
    if (req.url === '/robots.txt' || /sitemap/.test(req.url)) return null;
    pedidas.push(req.url);
    const enlaces = ['?orderby=price', '?filter_color=rojo', '?add-to-cart=7', '?share=facebook', '?replytocom=3', '?s=hola', '?id=1', '?utm_source=x'].map(q => `<a href="/tienda/${q}">Enlace ${q.slice(1)}</a>`).join(' ');
    if (req.url === '/') return { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p>${enlaces}<a href="/servicios/">Servicios</a></main>`) };
    if (/^\/(tienda|servicios)\//.test(req.url)) return { body: doc(`<main><h1>${req.url}</h1><p>${parrafo}</p></main>`) };
  });
  try {
    const r = await auditar(s.url, { bots: false, sitio: true, max: 3, concurrencia: 1 });
    const rutas = r.paginas.map(p => p.url.replace(s.url, ''));
    assert.deepEqual(rutas, ['/', '/tienda/', '/servicios/']);
    assert.ok(!pedidas.some(u => /orderby|filter_|add-to-cart|share|replytocom|\?s=/.test(u)), pedidas.join(' '));
  } finally { s.cerrar(); }
});

test('sitio con páginas ?id=: las audita todas y no las da por huérfanas', async () => {
  const s = await servidor((req, base) => {
    if (req.url === '/sitemap.xml') return { tipo: 'application/xml', body: `<urlset>${[1, 2, 3].map(i => `<url><loc>${base}/ficha.php?id=${i}</loc></url>`).join('')}</urlset>` };
    const menu = [1, 2, 3].map(i => `<a href="/ficha.php?id=${i}">Ficha número ${i}</a>`).join(' ');
    if (req.url === '/') return { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p>${menu}</main>`) };
    const id = (req.url.match(/^\/ficha\.php\?id=(\d)$/) || [])[1];
    if (id) return { body: doc(`<main><h1>Ficha ${id}</h1><p>${parrafo.replace(/palabra/g, 'p' + id)}</p>${menu}</main>`) };
  });
  try {
    const r = await auditar(s.url, { bots: false, sitio: true });
    assert.equal(r.paginas.length, 4);
    assert.equal(de(r, 'huerfanas').length, 0);
  } finally { s.cerrar(); }
});

/* ── Tipo de página ── */
test('página legal: la reconoce sin confundirla con un servicio jurídico', () => {
  for (const p of ['/aviso-legal/', '/politica-de-privacidad/', '/politica-de-cookies-ue/', '/muchas-gracias/', '/avis-legal/', '/politica-de-privacitat/', '/legal/', '/es/privacy-policy', '/terminos-y-condiciones/', '/condiciones-generales-de-venta/', '/cookies/', '/pol%C3%ADtica-de-privacidad/'])
    assert.equal(esRutaLegal(p), true, p);
  for (const p of ['/servicios/asesoria-legal/', '/legal-tech/', '/asesoria-legal-para-empresas/', '/blog/condiciones-de-trabajo-convenio/', '/blog/que-es-la-privacidad-por-diseno/', '/', '/defensa-legal/', '/blog/gracias-a-la-ia-ahorramos-tiempo/'])
    assert.equal(esRutaLegal(p), false, p);
});

test('preguntas: cada idioma con sus palabras', () => {
  for (const [t, l] of [['¿Qué es el GEO?', 'es'], ['Qué es el GEO', 'es'], ['Como elegir un asesor fiscal', 'es'], ['Cuanto cuesta una web', 'es'], ['Com triar un assessor', 'ca'], ['On som', 'ca'], ['How to choose an accountant', 'en'], ['Is GEO worth it?', 'en'], ['Quanto custa um site?', 'pt']])
    assert.equal(esPregunta(t, l), true, `${t} (${l})`);
  for (const [t, l] of [['On-page SEO', 'es'], ['On-page SEO', 'en'], ['Com Hem', 'es'], ['Como siempre, a tu lado', 'es'], ['Can Roca: el restaurante', 'es'], ['Is Mallorca', 'es'], ['Servicios', 'es'], ['Communication services', 'ca']])
    assert.equal(esPregunta(t, l), false, `${t} (${l})`);
});

test('respuesta directa: «Respuesta corta: …» lo es, se redacte como se redacte', async () => {
  const con = (p, h1 = 'Cómo ejecutar una IA en local') => servidor((req) => req.url === '/guia/' ? { body: doc(`<main><h1>${h1}</h1><p>${p}</p><p>${parrafo}</p></main>`) } : null);
  for (const [p, id] of [['Respuesta corta: con Ollama puedes ejecutar el modelo en tu propio ordenador y decidir qué se guarda.', 'respuesta-directa-ok'], ['En resumen: instala Ollama, descarga un modelo y conéctalo con tu automatización en menos de una hora.', 'respuesta-directa-ok'], ['Llevo semanas dándole vueltas al asunto y por fin me he decidido a contarlo todo con calma.', 'respuesta-directa-falta']]) {
    limpiarCache();
    const s = await con(p);
    try { assert.equal(de(await auditar(s.url + '/guia/', { bots: false }), id).length, 1, p); } finally { s.cerrar(); }
  }
});

/* ── Lectura del HTML ── */
test('contenido: la cabecera de un artículo cuenta y la del sitio no', () => {
  const d = analizar(doc('<header><p>Menú general del sitio</p></header><main><article><header><h1>Título</h1><p>Entradilla del artículo</p></header><p>Cuerpo</p></article></main>'), 'https://x.es/');
  assert.match(d.principal.texto, /Entradilla del artículo/);
  const e = analizar(doc('<header><p>Menú general del sitio</p></header><article><header><p>Entradilla uno</p></header></article><article><p>Dos</p></article>'), 'https://x.es/');
  assert.match(e.principal.texto, /Entradilla uno/);
  assert.doesNotMatch(e.principal.texto, /Menú general/);
});

test('contenido: un formulario que envuelve la página entera no la vacía', () => {
  const d = analizar(doc(`<form id="aspnetForm"><h1>Servicios</h1><p>${parrafo}</p></form>`), 'https://x.es/');
  assert.ok(d.principal.palabras >= 90);
  const c = analizar(doc(`<h1>Contacto</h1><p>${parrafo}</p><form><label>Nombre completo</label><input></form>`), 'https://x.es/');
  assert.doesNotMatch(c.principal.texto, /Nombre completo/);
});

test('lectura: no cuenta el HTML que vive dentro de scripts, plantillas o noscript', () => {
  const d = analizar(doc(`<main><h1>Uno</h1><img src="/a.webp" alt="a"></main>
    <script>const t = '<img src="/x.png"><h1>Falso</h1><a href="/falso/">x</a>';</script>
    <template><img src="/y.png"><h2>Falso</h2></template><noscript><img src="/a.jpg"></noscript>`), 'https://x.es/');
  assert.equal(d.imagenes.length, 1);
  assert.equal(d.encabezados.length, 1);
  assert.equal(d.anclas.length, 0);
});

test('imágenes: <picture> con fuente WebP o AVIF no es formato antiguo', async () => {
  const pic = [1, 2, 3, 4].map(i => `<picture><source type="image/webp" srcset="/f${i}.webp"><img src="/f${i}.jpg" alt="f" width="10" height="10"></picture>`).join('');
  const s = await servidor((req) => req.url === '/' ? { body: doc(`<main><h1>Galería</h1>${pic}</main>`) } : null);
  try { assert.equal(de(await auditar(s.url, { bots: false }), 'img-formato-antiguo').length, 0); } finally { s.cerrar(); }
});

/* ── País y contacto ── */
test('aviso legal: solo lo exige si la web es española', async () => {
  const cuerpo = (tel) => `<main><h1>Inicio</h1><p>${parrafo}</p><a href="/contacto/">Contacto</a><a href="tel:${tel}">Llámanos</a></main>`;
  const mx = await servidor((req) => req.url === '/' ? { body: doc(cuerpo('+525512345678'), { lang: 'es-MX' }) } : null);
  const es = await servidor((req) => req.url === '/' ? { body: doc(cuerpo('+34931234567')) } : null);
  try {
    assert.equal(de(await auditar(mx.url, { bots: false }), 'aviso-legal-falta').length, 0);
    assert.equal(de(await auditar(es.url, { bots: false }), 'aviso-legal-falta').length, 1);
  } finally { mx.cerrar(); es.cerrar(); }
});

test('contacto: reconoce teléfonos internacionales y correos escritos en el texto', async () => {
  for (const dato of ['+44 20 7946 0958', '+52 (55) 1234 5678', 'hola@ejemplo.com', '931 234 567']) {
    limpiarCache();
    const s = await servidor((req) => req.url === '/' ? { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p></main><footer>${dato}</footer>`) } : null);
    try { assert.equal(de(await auditar(s.url, { bots: false }), 'contacto-falta').length, 0, dato); } finally { s.cerrar(); }
  }
});

test('aviso legal: reconoce el país por los datos estructurados', async () => {
  const con = (pais) => servidor((req) => req.url === '/' ? { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p></main>`, { head: `<script type="application/ld+json">{"@context":"https://schema.org","@type":"LocalBusiness","name":"X","address":{"@type":"PostalAddress","addressCountry":${pais}}}</script>` }) } : null);
  for (const [pais, esperado] of [['"ES"', 1], ['{"@type":"Country","name":"España"}', 1], ['"AR"', 0]]) {
    limpiarCache();
    const s = await con(pais);
    try { assert.equal(de(await auditar(s.url, { bots: false }), 'aviso-legal-falta').length, esperado, pais); } finally { s.cerrar(); }
  }
});

test('paginación: reconoce /page/2/ y ?page=2, pero no un identificador ?p=2', () => {
  for (const u of ['https://x.es/blog/page/2/', 'https://x.es/blog/pagina/3', 'https://x.es/blog/?page=2', 'https://x.es/?paged=4']) assert.equal(esPaginacion(u), true, u);
  for (const u of ['https://x.es/blog/', 'https://x.es/?p=2', 'https://x.es/page/', 'https://x.es/?page=inicio']) assert.equal(esPaginacion(u), false, u);
});

/* ── Límite de peticiones al probar los bots ── */
test('acceso: un 429 que también recibe el navegador no es un bloqueo a la IA', async () => {
  let bots = 0;
  const s = await servidor((req) => {
    if (req.url !== '/') return null;
    if (/compatible|bot|crawler|agent/i.test(req.headers['user-agent'])) bots++;
    return bots > 5 ? { status: 429, body: 'demasiadas peticiones' } : { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p></main>`) };
  });
  try {
    const r = await auditar(s.url);
    assert.ok(!ids(r).includes('ia-acceso-bloqueado'), JSON.stringify(de(r, 'ia-acceso-bloqueado')));
    assert.equal(de(r, 'ia-acceso-limitado').length, 1);
  } finally { s.cerrar(); }
});

test('acceso: un 429 solo para los bots de IA sí es un bloqueo', async () => {
  const s = await servidor((req) => {
    if (req.url !== '/') return null;
    if (/OAI-SearchBot|PerplexityBot/i.test(req.headers['user-agent'])) return { status: 429, body: 'no' };
    return { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p></main>`) };
  });
  try { assert.equal(de(await auditar(s.url), 'ia-acceso-bloqueado')[0]?.severidad, 'alto'); } finally { s.cerrar(); }
});

test('paginación: ?page=2 tampoco es contenido escaso ni title corto', async () => {
  const s = await servidor(() => ({ body: '<!doctype html><html lang="es"><head><title>Blog</title></head><body><main><h1>Blog</h1><p>Listado.</p></main></body></html>' }));
  try {
    const escaso = (r) => ids(r).filter(i => ['title-corto', 'contenido-escaso', 'pocas-palabras', 'contenido-corto'].includes(i));
    assert.deepEqual(escaso(await auditar(s.url + '/blog/?page=2', { bots: false })), []);
    limpiarCache();
    assert.ok(escaso(await auditar(s.url + '/servicio/', { bots: false })).length, 'una página normal sí');
  } finally { s.cerrar(); }
});

/* ── Enlaces internos ── */
test('enlaces: utm_ en un enlace interno se avisa; en uno que sale de la web, no', async () => {
  const s = await servidor((req, base) => req.url === '/' ? { body: doc(`<main><h1>Inicio</h1><p>${parrafo}</p>
    <a href="${base}/contacto/?utm_source=banner&utm_medium=web">Contacto</a>
    <a href="https://otra.example/?utm_source=miweb">Otra</a></main>`) } : { body: doc('<main><h1>Contacto</h1></main>') });
  try {
    const r = await auditar(s.url, { bots: false });
    assert.equal(de(r, 'enlaces-internos-utm').length, 1);
    assert.match(de(r, 'enlaces-internos-utm')[0].detalle, /^1: .*contacto/);
    assert.ok(!de(r, 'enlaces-internos-utm')[0].detalle.includes('otra.example'));
  } finally { s.cerrar(); }
});

test('rastreo: el avance cuenta las páginas que hay, no los enlaces repetidos', async () => {
  const rutas = Array.from({ length: 12 }, (_, i) => i ? `/p${i}/` : '/');
  const s = await servidor((req, base) => rutas.includes(req.url)
    ? { body: doc(`<main><h1>Página ${req.url}</h1>${rutas.map(r => `<a href="${base}${r}">Ir a ${r}</a>`).join(' ')}</main>`) }
    : req.url === '/sitemap.xml' ? { tipo: 'application/xml', body: `<urlset>${rutas.map(r => `<url><loc>${base}${r}</loc></url>`).join('')}</urlset>` } : null);
  try {
    const avance = [];
    const r = await auditar(s.url, { sitio: true, bots: false, progreso: (m) => { const x = /^(\d+)\/(\d+) /.exec(m); if (x) avance.push(`${x[1]}/${x[2]}`); } });
    assert.equal(r.meta.paginas, 12);
    assert.deepEqual(avance, rutas.map((_, i) => `${i + 1}/12`));
  } finally { s.cerrar(); }
});
