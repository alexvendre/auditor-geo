<!-- Generado con «node scripts/comprobaciones.js». No se edita a mano. -->
# Qué comprueba auditor-geo y en qué se apoya

192 comprobaciones. No todo lo que se dice del SEO o del GEO tiene la misma solidez, así que cada
una declara de dónde sale. Fuentes consultadas el 2026-12-24, en parte a través de los extractos del
buscador. Si alguna ya no dice lo mismo, abre una incidencia.

| En qué se apoya | Qué significa | Comprobaciones |
|---|---|---|
| **Hecho comprobado** | Se ve en la propia web o en los datos medidos. | 41 |
| **Norma o estándar** | Lo fija una ley, un RFC, el W3C o el propio vocabulario. | 13 |
| **Documentación oficial** | Lo documenta el buscador o la empresa del asistente. | 81 |
| **Estudio publicado** | Lo ha medido un tercero: orienta, pero no prueba la causa ni vale para siempre. | 5 |
| **Práctica profesional** | Consenso del sector sin confirmación oficial. Nunca pasa de gravedad media. | 31 |
| **Criterio propio** | Umbral de esta herramienta: señala dónde mirar. Nunca pasa de gravedad baja. | 21 |

El texto entre comillas de código es el identificador que aparece en el informe JSON. La explicación y
el arreglo de cada una están en [`src/catalogo.js`](../src/catalogo.js).

## Rastreo e indexación

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| La página no responde con un 200<br>`http-error` | Documentación oficial | [Google: Códigos de estado HTTP y rastreo](https://developers.google.com/crawling/docs/troubleshooting/http-status-codes) |
| Cadena de redirecciones<br>`redireccion-cadena` | Documentación oficial | [Google: Códigos de estado HTTP y rastreo](https://developers.google.com/crawling/docs/troubleshooting/http-status-codes) |
| Redirección temporal donde debería ser permanente<br>`redireccion-temporal` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Página excluida del índice (noindex)<br>`noindex` | Documentación oficial | [Google: Etiqueta robots y X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag) |
| Página excluida solo en Bing<br>`noindex-bing` | Documentación oficial | [Microsoft: Etiquetas robots que admite Bing](https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240) |
| Meta robots nofollow en toda la página<br>`nofollow-pagina` | Documentación oficial | [Google: Etiqueta robots y X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag) |
| Sin etiqueta canonical<br>`canonical-falta` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| La canonical apunta a otra URL<br>`canonical-otra` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Varias canonical distintas<br>`canonical-multiple` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| La canonical apunta a http://<br>`canonical-http` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Sin robots.txt<br>`robots-falta` | Documentación oficial | [Google: Cómo interpreta Google robots.txt](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) |
| robots.txt devuelve error de servidor<br>`robots-error-servidor` | Documentación oficial | [Google: Cómo interpreta Google robots.txt](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec)<br>[IETF: RFC 9309: protocolo robots.txt](https://www.rfc-editor.org/rfc/rfc9309.html) |
| robots.txt bloquea todo el sitio<br>`robots-bloqueo-global` | Norma o estándar | [IETF: RFC 9309: protocolo robots.txt](https://www.rfc-editor.org/rfc/rfc9309.html)<br>[Google: Cómo interpreta Google robots.txt](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) |
| Líneas no válidas en robots.txt<br>`robots-sintaxis` | Norma o estándar | [IETF: RFC 9309: protocolo robots.txt](https://www.rfc-editor.org/rfc/rfc9309.html) |
| Reglas Noindex en robots.txt, que no hacen nada<br>`robots-noindex` | Documentación oficial | [Google: Cómo interpreta Google robots.txt](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) |
| robots.txt no declara el sitemap<br>`robots-sin-sitemap` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |
| robots.txt declara el sitemap con una ruta relativa<br>`robots-sitemap-relativo` | Documentación oficial | [Google: Cómo interpreta Google robots.txt](https://developers.google.com/crawling/docs/robots-txt/robots-txt-spec) |
| Sin sitemap XML localizable<br>`sitemap-falta` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |
| URLs mal escritas en el sitemap<br>`sitemap-url-invalida` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |
| URLs del sitemap que no responden 200<br>`sitemap-url-error` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |
| URLs del sitemap que redirigen<br>`sitemap-url-redirige` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |
| URLs del sitemap con noindex<br>`sitemap-url-noindex` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |
| URLs del sitemap que no son canónicas<br>`sitemap-url-canonical` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Las páginas inexistentes devuelven 200 (soft 404)<br>`soft-404` | Documentación oficial | [Google: Errores de rastreo en la Búsqueda](https://developers.google.com/search/docs/crawling-indexing/troubleshoot-crawling-errors) |
| El sitio responde con y sin www<br>`host-duplicado` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| El servidor limita la frecuencia de peticiones<br>`servidor-limita` | Hecho comprobado | [Google: Códigos de estado HTTP y rastreo](https://developers.google.com/crawling/docs/troubleshooting/http-status-codes) |

## GEO · Visibilidad en IA generativa

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| robots.txt bloquea rastreadores de búsqueda con IA<br>`ia-robots-busqueda-bloqueado` | Documentación oficial | [OpenAI: Rastreadores de OpenAI](https://developers.openai.com/api/docs/bots)<br>[Anthropic: Rastreadores de Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)<br>[Perplexity: Rastreadores de Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) |
| robots.txt bloquea agentes que actúan a petición del usuario<br>`ia-robots-usuario-bloqueado` | Documentación oficial | [OpenAI: Rastreadores de OpenAI](https://developers.openai.com/api/docs/bots)<br>[Anthropic: Rastreadores de Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)<br>[Perplexity: Rastreadores de Perplexity](https://docs.perplexity.ai/docs/resources/perplexity-crawlers) |
| robots.txt bloquea Google-Extended (respuestas de Gemini)<br>`ia-robots-gemini` | Documentación oficial | [Google: Cómo funciona Google-Extended](https://developers.google.com/crawling/docs/google-extended) |
| robots.txt bloquea rastreadores de entrenamiento<br>`ia-robots-entrenamiento-bloqueado` | Documentación oficial | [OpenAI: Rastreadores de OpenAI](https://developers.openai.com/api/docs/bots)<br>[Anthropic: Rastreadores de Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) |
| Pides que no se entrenen modelos con tu contenido<br>`ia-senal-entrenamiento` | Documentación oficial | [Google: Control común de entrenamiento de IA](https://developers.google.com/search/blog/2026/10/ai-training-control)<br>[Anthropic: Rastreadores de Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler)<br>[Microsoft: Preferencias de IA en Bing](https://www.bing.com/webmasters/help/new-ai-preferences-2t1cc16d) |
| Preferencias de uso (Content-Usage) en robots.txt<br>`ia-content-usage` | Hecho comprobado | [IETF: Borrador AIPREF: Content-Usage](https://datatracker.ietf.org/doc/html/draft-ietf-aipref-attach-04) |
| Licencia legible por máquinas (RSL) en robots.txt<br>`ia-licencia-rsl` | Hecho comprobado | — |
| Señales de contenido (Content-Signal) en robots.txt<br>`ia-content-signal` | Práctica profesional | [Cloudflare: robots.txt gestionado y uso del contenido](https://blog.cloudflare.com/control-content-use-for-ai-training) |
| La página limita su uso en las respuestas de Bing y Copilot<br>`bing-ai-grounding` | Documentación oficial | [Microsoft: Preferencias de IA en Bing](https://www.bing.com/webmasters/help/new-ai-preferences-2t1cc16d) |
| noarchive o nocache limitan tu presencia en Copilot<br>`bing-noarchive` | Documentación oficial | [Microsoft: Etiquetas robots que admite Bing](https://www.bing.com/webmasters/help/robots-meta-tags-and-attributes-that-bing-supports-5198d240)<br>[Microsoft: Preferencias de IA en Bing](https://www.bing.com/webmasters/help/new-ai-preferences-2t1cc16d) |
| El servidor bloquea a los bots de IA<br>`ia-acceso-bloqueado` | Hecho comprobado | [OpenAI: Rastreadores de OpenAI](https://developers.openai.com/api/docs/bots) |
| Cloudflare podría estar bloqueando los bots de IA<br>`ia-acceso-cloudflare` | Documentación oficial | [Cloudflare: Opciones para el tráfico de IA](https://developers.cloudflare.com/changelog/post/2026-07-01-ai-traffic-options/) |
| El alojamiento verifica a los bots: desde fuera no se sabe si los reales entran<br>`ia-acceso-falso-positivo` | Hecho comprobado | — |
| No se pudo comprobar el acceso de algunos bots<br>`ia-acceso-limitado` | Hecho comprobado | — |
| El contenido depende de JavaScript<br>`ia-depende-js` | Estudio publicado | [Vercel: Los rastreadores de IA no ejecutan JavaScript (dic. 2024)](https://vercel.com/blog/the-rise-of-the-ai-crawler)<br>[searchVIU: Rastreadores de IA y JavaScript](https://www.searchviu.com/en/guides/ai-crawlers-javascript-rendering/) |
| Gran parte del texto solo aparece tras ejecutar JavaScript<br>`ia-render-diferencia` | Estudio publicado | [Vercel: Los rastreadores de IA no ejecutan JavaScript (dic. 2024)](https://vercel.com/blog/the-rise-of-the-ai-crawler)<br>[searchVIU: Rastreadores de IA y JavaScript](https://www.searchviu.com/en/guides/ai-crawlers-javascript-rendering/) |
| Sin llms.txt<br>`llms-falta` | Documentación oficial | [Google: Guía para las funciones de IA generativa](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)<br>[llmstxt.org: Propuesta llms.txt](https://llmstxt.org) |
| llms.txt con formato incompleto<br>`llms-formato` | Práctica profesional | [llmstxt.org: Propuesta llms.txt](https://llmstxt.org) |
| Contenido extenso sin fuentes externas<br>`fuentes-externas-faltan` | Estudio publicado | [Aggarwal y otros: GEO: Generative Engine Optimization (2023)](https://arxiv.org/abs/2311.09735)<br>[Puerto y otros: C-SEO Bench: ¿funciona el SEO conversacional? (2025)](https://arxiv.org/abs/2506.11097) |
| Contenido extenso sin datos concretos<br>`datos-concretos-faltan` | Estudio publicado | [Aggarwal y otros: GEO: Generative Engine Optimization (2023)](https://arxiv.org/abs/2311.09735)<br>[Puerto y otros: C-SEO Bench: ¿funciona el SEO conversacional? (2025)](https://arxiv.org/abs/2506.11097) |
| Artículo sin fecha de publicación o actualización<br>`frescura-sin-fecha` | Documentación oficial | [Google: Fecha de publicación en los resultados](https://developers.google.com/search/docs/appearance/publication-dates) |
| Contenido sin actualizar en más de 18 meses<br>`frescura-antigua` | Criterio propio | [Google: Contenido útil y fiable](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) |
| Bloques de texto largos sin subtítulos<br>`secciones-largas` | Criterio propio | [Google: Guía para las funciones de IA generativa](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) |

## AEO · Respuestas directas

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| La página impide mostrar fragmentos<br>`snippet-restringido` | Documentación oficial | [Google: Etiqueta robots y X-Robots-Tag](https://developers.google.com/search/docs/crawling-indexing/robots-meta-tag)<br>[Google: Funciones de IA y tu web](https://developers.google.com/search/docs/appearance/ai-features) |
| El primer párrafo no responde directamente<br>`respuesta-directa-falta` | Estudio publicado | [Search Engine Land: Qué parte de la página cita ChatGPT (2026)](https://searchengineland.com/chatgpt-citations-content-study-469483)<br>[CXL: De dónde salen las citas de AI Overviews (100 citas)](https://cxl.com/blog/google-ai-overview-citation-sources/) |
| Preguntas con respuestas demasiado largas<br>`preguntas-respuesta-larga` | Criterio propio | [Google: Guía para las funciones de IA generativa](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide) |
| Contenido extenso sin preguntas como subtítulo<br>`preguntas-sin-encabezados` | Criterio propio | — |
| Preguntas del FAQPage que no están en la página<br>`faq-no-visible` | Documentación oficial | [Google: Directrices de datos estructurados](https://developers.google.com/search/docs/appearance/structured-data/sd-policies) |
| Contenido extenso sin listas ni tablas<br>`estructura-sin-listas` | Criterio propio | — |

## Datos estructurados

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Sin datos estructurados<br>`jsonld-falta` | Documentación oficial | [Google: Datos estructurados que admite la Búsqueda](https://developers.google.com/search/docs/appearance/structured-data/search-gallery)<br>[Google: Guía para las funciones de IA generativa](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)<br>[Ahrefs: 1.885 páginas que añadieron marcado (2026)](https://ahrefs.com/blog/schema-ai-citations/) |
| JSON-LD con errores de sintaxis<br>`jsonld-invalido` | Documentación oficial | [Google: Directrices de datos estructurados](https://developers.google.com/search/docs/appearance/structured-data/sd-policies) |
| JSON-LD visible como texto en la página<br>`jsonld-fugado` | Hecho comprobado | — |
| Faltan propiedades obligatorias en el marcado<br>`jsonld-req` | Documentación oficial | [Google: Datos estructurados que admite la Búsqueda](https://developers.google.com/search/docs/appearance/structured-data/search-gallery) |
| Faltan propiedades recomendadas en el marcado<br>`jsonld-rec` | Documentación oficial | [Google: Datos estructurados que admite la Búsqueda](https://developers.google.com/search/docs/appearance/structured-data/search-gallery) |
| Tipos de marcado que no existen en schema.org<br>`jsonld-tipo-desconocido` | Norma o estándar | [Schema.org: Vocabulario de datos estructurados](https://schema.org/) |
| Propiedades de marcado que no existen en schema.org<br>`jsonld-prop-desconocida` | Norma o estándar | [Schema.org: Vocabulario de datos estructurados](https://schema.org/) |
| JSON-LD sin @context de schema.org<br>`jsonld-sin-context` | Norma o estándar | [Schema.org: Vocabulario de datos estructurados](https://schema.org/) |
| Marcado en microdatos o RDFa<br>`microdatos` | Documentación oficial | [Google: Directrices de datos estructurados](https://developers.google.com/search/docs/appearance/structured-data/sd-policies) |
| Marcado HowTo<br>`howto-obsoleto` | Documentación oficial | [Google: Cambios en la documentación de la Búsqueda](https://developers.google.com/search/updates) |
| Marcado FAQPage<br>`faq-rich-limitado` | Documentación oficial | [Google: Cambios en la documentación de la Búsqueda](https://developers.google.com/search/updates) |

## SEO on-page

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Sin etiqueta <title><br>`title-falta` | Documentación oficial | [Google: Títulos en los resultados](https://developers.google.com/search/docs/appearance/title-link) |
| Title que se cortará en los resultados<br>`title-largo` | Documentación oficial | [Google: Títulos en los resultados](https://developers.google.com/search/docs/appearance/title-link) |
| Title demasiado corto<br>`title-corto` | Criterio propio | [Google: Títulos en los resultados](https://developers.google.com/search/docs/appearance/title-link) |
| Sin meta description<br>`meta-falta` | Documentación oficial | [Google: Fragmentos y meta description](https://developers.google.com/search/docs/appearance/snippet) |
| Meta description que se cortará<br>`meta-larga` | Documentación oficial | [Google: Fragmentos y meta description](https://developers.google.com/search/docs/appearance/snippet) |
| Meta description muy corta<br>`meta-corta` | Criterio propio | [Google: Fragmentos y meta description](https://developers.google.com/search/docs/appearance/snippet) |
| Varias meta description<br>`meta-multiple` | Práctica profesional | — |
| Sin encabezado H1<br>`h1-falta` | Práctica profesional | [Google: Títulos en los resultados](https://developers.google.com/search/docs/appearance/title-link) |
| Varios H1<br>`h1-varios` | Práctica profesional | [Google: Guía de SEO para principiantes](https://developers.google.com/search/docs/fundamentals/seo-starter-guide) |
| H1 vacío<br>`h1-vacio` | Práctica profesional | [W3C: Pautas de accesibilidad WCAG 2.2](https://www.w3.org/TR/WCAG22/) |
| Saltos en la jerarquía de encabezados<br>`jerarquia-saltos` | Práctica profesional | [W3C: Pautas de accesibilidad WCAG 2.2](https://www.w3.org/TR/WCAG22/)<br>[Google: Guía de SEO para principiantes](https://developers.google.com/search/docs/fundamentals/seo-starter-guide) |
| Open Graph incompleto<br>`og-incompleto` | Norma o estándar | [Open Graph: Protocolo Open Graph](https://ogp.me/) |
| Sin meta viewport<br>`viewport-falta` | Documentación oficial | [Google: Etiquetas meta que admite Google](https://developers.google.com/search/docs/crawling-indexing/special-tags) |
| Sin idioma declarado<br>`lang-falta` | Norma o estándar | [W3C: WCAG 3.1.1: idioma de la página](https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html) |
| Acentos rotos en el texto (codificación equivocada)<br>`texto-mojibake` | Hecho comprobado | — |
| Sin codificación declarada<br>`charset-falta` | Norma o estándar | [WHATWG: Estándar HTML](https://html.spec.whatwg.org/) |
| Sin <!doctype html><br>`doctype-falta` | Norma o estándar | [WHATWG: Estándar HTML](https://html.spec.whatwg.org/) |
| Sin favicon declarado<br>`favicon-falta` | Documentación oficial | [Google: Favicon en los resultados](https://developers.google.com/search/docs/appearance/favicon-in-search) |
| Enlaces sin texto<br>`anclas-vacias` | Documentación oficial | [Google: Prácticas recomendadas para enlaces](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) |
| Textos de enlace genéricos<br>`anclas-genericas` | Documentación oficial | [Google: Prácticas recomendadas para enlaces](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) |
| Enlaces internos con nofollow<br>`enlaces-internos-nofollow` | Práctica profesional | [Google: Prácticas recomendadas para enlaces](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) |
| Enlaces internos con parámetros utm_<br>`enlaces-internos-utm` | Práctica profesional | — |
| Imágenes sin atributo alt<br>`img-sin-alt` | Norma o estándar | [W3C: WCAG 1.1.1: contenido no textual](https://www.w3.org/WAI/WCAG22/Understanding/non-text-content)<br>[Google: SEO de imágenes](https://developers.google.com/search/docs/appearance/google-images) |
| Imágenes con nombre de archivo sin significado<br>`img-nombre-generico` | Documentación oficial | [Google: SEO de imágenes](https://developers.google.com/search/docs/appearance/google-images) |

## Contenido

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Texto provisional publicado<br>`marcadores-pendientes` | Hecho comprobado | — |
| Restos de código del editor visibles<br>`restos-editor` | Hecho comprobado | — |
| Poco contenido<br>`contenido-escaso` | Criterio propio | [Google: Contenido útil y fiable](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) |
| Párrafos muy largos<br>`parrafos-largos` | Criterio propio | — |
| Titles duplicados entre páginas<br>`duplicado-title` | Documentación oficial | [Google: Títulos en los resultados](https://developers.google.com/search/docs/appearance/title-link) |
| Meta descriptions duplicadas<br>`duplicado-meta` | Documentación oficial | [Google: Fragmentos y meta description](https://developers.google.com/search/docs/appearance/snippet) |
| H1 duplicados entre páginas<br>`duplicado-h1` | Criterio propio | — |
| Páginas con contenido prácticamente idéntico<br>`duplicado-contenido` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Restos de un posicionamiento anterior<br>`terminos-prohibidos` | Hecho comprobado | — |
| Un mismo dato aparece con valores distintos<br>`incoherencia-dato` | Hecho comprobado | — |

## Entidad y confianza (E-E-A-T)

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Artículo sin autor identificable<br>`autor-falta` | Documentación oficial | [Google: Contenido útil y fiable](https://developers.google.com/search/docs/fundamentals/creating-helpful-content)<br>[Google: Marcado Article](https://developers.google.com/search/docs/appearance/structured-data/article) |
| La firma del autor se escribe de varias formas<br>`incoherencia-cargo` | Práctica profesional | — |
| La portada no declara quién está detrás<br>`entidad-falta` | Documentación oficial | [Google: Marcado Organization](https://developers.google.com/search/docs/appearance/structured-data/organization)<br>[Google: Marcado ProfilePage](https://developers.google.com/search/docs/appearance/structured-data/profile-page) |
| La entidad no enlaza a sus perfiles (sameAs)<br>`entidad-sin-sameas` | Documentación oficial | [Google: Marcado Organization](https://developers.google.com/search/docs/appearance/structured-data/organization) |
| Sin datos de contacto visibles<br>`contacto-falta` | Práctica profesional | — |
| No se encuentra una página de contacto<br>`pagina-contacto-falta` | Práctica profesional | — |
| No se encuentra una página «sobre nosotros»<br>`pagina-sobre-falta` | Práctica profesional | [Google: Contenido útil y fiable](https://developers.google.com/search/docs/fundamentals/creating-helpful-content) |
| No se encuentra el aviso legal ni la política de privacidad<br>`aviso-legal-falta` | Norma o estándar | [BOE: Ley 34/2002 (LSSI), artículo 10](https://www.boe.es/buscar/act.php?id=BOE-A-2002-13758)<br>[Unión Europea: Reglamento 2016/679 (RGPD), artículo 13](https://eur-lex.europa.eu/legal-content/es/ALL/?uri=CELEX%3A32016R0679) |
| El teléfono del marcado no coincide con el visible<br>`nap-incoherente` | Práctica profesional | [Google: Datos de tu empresa en Google](https://developers.google.com/search/docs/appearance/establish-business-details) |

## Arquitectura y enlazado

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Páginas huérfanas<br>`huerfanas` | Documentación oficial | [Google: Prácticas recomendadas para enlaces](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) |
| Páginas que solo se enlazan desde el menú<br>`sin-enlaces-contextuales` | Práctica profesional | [Google: Prácticas recomendadas para enlaces](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) |
| Enlaces internos rotos<br>`enlace-roto-interno` | Hecho comprobado | — |
| Enlaces internos que pasan por una redirección<br>`enlace-a-redireccion` | Práctica profesional | — |
| Páginas a más de 3 clics de la portada<br>`profundidad` | Práctica profesional | — |
| Páginas indexables que no están en el sitemap<br>`fuera-sitemap` | Documentación oficial | [Google: Crear y enviar un sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap) |

## Rendimiento

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| El servidor tarda en responder<br>`ttfb-lento` | Documentación oficial | [Google: Tiempo hasta el primer byte (TTFB)](https://web.dev/articles/ttfb) |
| HTML muy pesado<br>`html-pesado` | Documentación oficial | [Google: Qué es Googlebot (límite de 2 MB)](https://developers.google.com/search/docs/crawling-indexing/googlebot) |
| El HTML se sirve sin comprimir<br>`sin-compresion` | Práctica profesional | — |
| Scripts que bloquean el renderizado<br>`bloqueo-render` | Documentación oficial | [Google: Guía de rendimiento de Chrome](https://developer.chrome.com/docs/modern-web-guidance/guides/performance/performance) |
| Imágenes sin width y height<br>`img-sin-dimensiones` | Documentación oficial | [Google: Cambios de diseño (CLS)](https://web.dev/articles/cls) |
| La primera imagen tiene carga diferida<br>`img-lcp-lazy` | Documentación oficial | [Google: Mejoras más eficaces de Core Web Vitals](https://web.dev/articles/top-cwv) |
| Imágenes bajo el pliegue sin carga diferida<br>`img-sin-lazy` | Documentación oficial | [Google: Carga diferida de imágenes](https://web.dev/learn/performance/lazy-load-images-and-iframe-elements) |
| Imágenes en formatos antiguos<br>`img-formato-antiguo` | Documentación oficial | [Google: Problemas de rendimiento con imágenes](https://web.dev/learn/images/performance-issues) |
| La página carga muchas imágenes de golpe<br>`imagenes-peso` | Práctica profesional | [Google: Problemas de rendimiento con imágenes](https://web.dev/learn/images/performance-issues) |
| LCP (carga del elemento principal)<br>`cwv-lcp` | Documentación oficial | [Google: Core Web Vitals](https://web.dev/articles/vitals) |
| INP (respuesta a la interacción)<br>`cwv-inp` | Documentación oficial | [Google: Interacción (INP)](https://web.dev/articles/inp)<br>[Google: Core Web Vitals](https://web.dev/articles/vitals) |
| CLS (estabilidad visual)<br>`cwv-cls` | Documentación oficial | [Google: Cambios de diseño (CLS)](https://web.dev/articles/cls)<br>[Google: Core Web Vitals](https://web.dev/articles/vitals) |
| Sin datos de usuarios reales (CrUX)<br>`cwv-sin-datos` | Hecho comprobado | — |
| No se pudo consultar PageSpeed Insights<br>`psi-error` | Hecho comprobado | — |
| Rendimiento en laboratorio (Lighthouse móvil)<br>`psi-lab` | Documentación oficial | [Google: Core Web Vitals](https://web.dev/articles/vitals) |

## Seguridad

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| La versión http:// no redirige a https://<br>`http-a-https` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| La página no usa HTTPS<br>`sin-https` | Documentación oficial | [Google: URL canónica y duplicados](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls) |
| Recursos cargados por http:// en una página https<br>`contenido-mixto` | Hecho comprobado | — |
| Sin cabecera HSTS<br>`sin-hsts` | Norma o estándar | [IETF: RFC 6797: HSTS](https://www.rfc-editor.org/rfc/rfc6797.html) |

## Internacional

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Códigos hreflang no válidos<br>`hreflang-invalido` | Norma o estándar | [IETF: RFC 5646: códigos de idioma](https://www.rfc-editor.org/info/rfc5646/)<br>[Google: Versiones por idioma (hreflang)](https://developers.google.com/search/docs/specialty/international/localized-versions) |
| hreflang sin autorreferencia<br>`hreflang-sin-autorreferencia` | Documentación oficial | [Google: Versiones por idioma (hreflang)](https://developers.google.com/search/docs/specialty/international/localized-versions) |
| hreflang sin x-default<br>`hreflang-sin-xdefault` | Documentación oficial | [Google: Versiones por idioma (hreflang)](https://developers.google.com/search/docs/specialty/international/localized-versions) |

## Marca y entidad

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| La marca se nombra de formas distintas<br>`marca-nombre-incoherente` | Documentación oficial | [Google: Nombre del sitio en la Búsqueda](https://developers.google.com/search/docs/appearance/site-names) |
| El nombre de la marca no aparece en la portada<br>`marca-nombre-ausente` | Práctica profesional | — |
| Ficha de la persona incompleta<br>`marca-persona-incompleta` | Documentación oficial | [Google: Marcado ProfilePage](https://developers.google.com/search/docs/appearance/structured-data/profile-page) |
| Ficha de la organización incompleta<br>`marca-org-incompleta` | Documentación oficial | [Google: Marcado Organization](https://developers.google.com/search/docs/appearance/structured-data/organization) |
| Perfiles declarados que no existen<br>`marca-perfil-roto` | Hecho comprobado | — |
| Perfiles que no se pueden verificar automáticamente<br>`marca-perfil-no-verificable` | Hecho comprobado | — |
| Redes enlazadas en la web pero no declaradas en sameAs<br>`marca-redes-sin-sameas` | Documentación oficial | [Google: Marcado Organization](https://developers.google.com/search/docs/appearance/structured-data/organization) |
| La web no conecta con ningún perfil de LinkedIn<br>`marca-sin-linkedin` | Práctica profesional | — |
| Tu perfil de LinkedIn no está en el marcado de la web<br>`marca-linkedin-no-declarado` | Documentación oficial | [Google: Marcado Organization](https://developers.google.com/search/docs/appearance/structured-data/organization) |
| Negocio local sin ficha de Google enlazada<br>`marca-sin-gbp` | Documentación oficial | [Google: Datos de tu empresa en Google](https://developers.google.com/search/docs/appearance/establish-business-details) |
| Presencia en Wikidata<br>`marca-wikidata` | Práctica profesional | — |
| Google Knowledge Graph<br>`marca-knowledge-graph` | Hecho comprobado | [Google: Datos de tu empresa en Google](https://developers.google.com/search/docs/appearance/establish-business-details) |

## Visibilidad en asistentes de IA

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Sin claves para consultar asistentes de IA<br>`ia-sin-proveedores` | Hecho comprobado | — |
| Errores al consultar asistentes<br>`ia-error` | Hecho comprobado | — |
| Los asistentes no mencionan la marca<br>`ia-sin-menciones` | Hecho comprobado | [SparkToro: Las recomendaciones de la IA cambian en cada consulta (2026)](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/)<br>[Ahrefs: 75.000 marcas en AI Overviews](https://ahrefs.com/blog/ai-overview-brand-correlation/) |
| Menciones en asistentes de IA<br>`ia-visibilidad` | Hecho comprobado | [SparkToro: Las recomendaciones de la IA cambian en cada consulta (2026)](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/) |
| Te mencionan pero no citan tu web<br>`ia-mencion-sin-enlace` | Hecho comprobado | [Ahrefs: Cuántas menciones llevan enlace](https://ahrefs.com/blog/ai-citations-vs-impressions-study/) |
| Competidores con más menciones que la marca<br>`ia-competidores-delante` | Hecho comprobado | [SparkToro: Las recomendaciones de la IA cambian en cada consulta (2026)](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/) |
| Fuentes más citadas por los asistentes<br>`ia-fuentes-citadas` | Hecho comprobado | — |
| Al preguntar por la marca, nadie usa su web<br>`ia-marca-sin-web` | Hecho comprobado | — |
| Los asistentes leen tu web y no la citan<br>`ia-leida-no-citada` | Hecho comprobado | — |
| Qué buscan los asistentes antes de contestar<br>`ia-busquedas-internas` | Hecho comprobado | — |
| Cambio desde la medición anterior<br>`ia-tendencia` | Hecho comprobado | [SparkToro: Las recomendaciones de la IA cambian en cada consulta (2026)](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/) |
| La muestra es pequeña para sacar conclusiones<br>`ia-muestra-corta` | Hecho comprobado | [SparkToro: Las recomendaciones de la IA cambian en cada consulta (2026)](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/) |
| Respuestas dadas de memoria, sin buscar en la web<br>`ia-sin-busqueda` | Hecho comprobado | — |

## LinkedIn · SSI y perfil

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Pilar del SSI débil (menos de 10 de 25)<br>`ssi-pilar-debil` | Criterio propio | [LinkedIn: Del Social Selling Index (SSI) a la IA](https://business.linkedin.com/sales-solutions/social-selling/the-social-selling-index-ssi) |
| Pilar del SSI mejorable (10–17,5 de 25)<br>`ssi-pilar-mejorable` | Criterio propio | [LinkedIn: Del Social Selling Index (SSI) a la IA](https://business.linkedin.com/sales-solutions/social-selling/the-social-selling-index-ssi) |
| Pilares del SSI muy desequilibrados<br>`ssi-desequilibrio` | Criterio propio | [LinkedIn: Del Social Selling Index (SSI) a la IA](https://business.linkedin.com/sales-solutions/social-selling/the-social-selling-index-ssi) |
| Posición del SSI en tu sector y en tu red<br>`ssi-posicion` | Documentación oficial | [LinkedIn: Del Social Selling Index (SSI) a la IA](https://business.linkedin.com/sales-solutions/social-selling/the-social-selling-index-ssi) |
| Evolución del SSI<br>`ssi-tendencia` | Criterio propio | [LinkedIn: Del Social Selling Index (SSI) a la IA](https://business.linkedin.com/sales-solutions/social-selling/the-social-selling-index-ssi) |
| Perfil sin titular<br>`li-titular-falta` | Práctica profesional | — |
| El titular solo dice el cargo<br>`li-titular-cargo` | Criterio propio | — |
| Perfil sin extracto («Acerca de»)<br>`li-extracto-falta` | Práctica profesional | — |
| Extracto («Acerca de») muy corto<br>`li-extracto-corto` | Criterio propio | — |
| El perfil no enlaza a la web<br>`li-sin-web` | Práctica profesional | — |
| Exportación de LinkedIn incompleta<br>`li-export-incompleta` | Hecho comprobado | — |
| Sin puesto actual en la experiencia<br>`li-sin-puesto-actual` | Práctica profesional | — |
| Experiencias sin descripción<br>`li-puestos-sin-descripcion` | Práctica profesional | — |
| Pocas aptitudes<br>`li-aptitudes-pocas` | Criterio propio | — |
| Pocas recomendaciones<br>`li-recomendaciones` | Práctica profesional | — |
| Red de menos de 500 contactos<br>`li-red-pequena` | Criterio propio | — |
| Pocos contactos nuevos en los últimos 90 días<br>`li-red-estancada` | Criterio propio | — |
| Sin publicaciones en los últimos 90 días<br>`li-sin-publicar` | Práctica profesional | — |
| Menos de una publicación por semana<br>`li-publica-poco` | Criterio propio | — |
| Pocos comentarios en publicaciones de otros<br>`li-comenta-poco` | Criterio propio | — |
| Invitaciones sin mensaje personal<br>`li-invitaciones-genericas` | Práctica profesional | — |
| Elementos del perfil pendientes<br>`li-checklist-pendiente` | Práctica profesional | — |
| Elementos del perfil sin comprobar<br>`li-checklist-sin-dato` | Hecho comprobado | — |

## Rastreo real (registros del servidor)

| Comprobación | En qué se apoya | Fuente |
|---|---|---|
| Ningún rastreador de IA visita la web<br>`logs-sin-bots-ia` | Hecho comprobado | — |
| Un rastreador recibe muchas respuestas de error<br>`logs-bot-errores` | Hecho comprobado | [Google: Códigos de estado HTTP y rastreo](https://developers.google.com/crawling/docs/troubleshooting/http-status-codes) |
| El servidor limita las peticiones de un rastreador (429)<br>`logs-bot-limitado` | Hecho comprobado | [Google: Códigos de estado HTTP y rastreo](https://developers.google.com/crawling/docs/troubleshooting/http-status-codes) |
| Un bot gasta buena parte de sus visitas en direcciones técnicas<br>`logs-urls-tecnicas` | Hecho comprobado | — |
| Visitas que se hacen pasar por un bot conocido<br>`logs-suplantacion` | Hecho comprobado | — |
| Páginas del sitemap que ningún bot de búsqueda ha visitado<br>`logs-paginas-sin-visitar` | Hecho comprobado | — |
| Solo llegan bots de entrenamiento<br>`logs-solo-entrenamiento` | Hecho comprobado | [OpenAI: Rastreadores de OpenAI](https://developers.openai.com/api/docs/bots)<br>[Anthropic: Rastreadores de Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) |
