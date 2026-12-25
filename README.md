# auditor-geo

**Auditoría SEO, GEO y AEO de código abierto para webs, marcas y marcas personales.**

Comprueba si una web puede ser **rastreada, indexada, entendida y citada** por Google, Bing y los
asistentes de IA (ChatGPT, Claude, Perplexity, Gemini, Copilot); si la **marca** está bien definida
como entidad y conectada con sus perfiles; si los asistentes **la mencionan** cuando un cliente
pregunta y con qué frecuencia; y cómo está su **LinkedIn** (perfil, actividad y, si lo tienes, SSI).
Todo en un único informe priorizado que se puede entregar tal cual.

```bash
git clone https://github.com/alexvendre/auditor-geo.git && cd auditor-geo
node bin/auditor.js https://tudominio.com --sitio --html
```

¿Prefieres no usar la terminal? `node bin/auditor.js panel` abre lo mismo en el navegador:

![Panel de auditor-geo durante una auditoría: a la izquierda, el registro con cada página leída; a la derecha, un radar con los rastreadores de IA que pueden entrar](docs/panel.webp)

Node 18 o superior. **Sin dependencias obligatorias.** Licencia MIT.

> *English summary at the end.*

---

## Por qué existe

Las auditorías automáticas dan falsos positivos en la comprobación más importante de todas.

Varias herramientas comprueban si permites el acceso a los rastreadores de IA lanzando una petición
con el *user-agent* de GPTBot o ClaudeBot. Si reciben un `403`, concluyen que hay bloqueo deliberado.

**Casi siempre es falso.** Muchos alojamientos verifican también la IP de origen y rechazan a quien
dice ser un bot desde una IP que no le corresponde. Es antisuplantación estándar. La herramienta no
puede lanzar la petición desde la IP real del bot, así que siempre va a recibir un 403.

Este script lo distingue haciendo la comprobación que ninguna otra hace: **prueba lo mismo con
Googlebot**. Si Googlebot también recibe 403 y tus páginas están indexadas en Google, no hay bloqueo,
hay una protección funcionando correctamente.

```
Acceso
    OK    robots.txt permite a los rastreadores de IA
          Ninguna regla Disallow global para agentes de IA.
    OK    FALSO POSITIVO descartado: no hay bloqueo de IA
          Los bots de IA reciben 403, pero Googlebot también (403).
          Es verificación de IP antisuplantación, no un bloqueo.
```

---

## Qué audita

| Módulo | Qué responde | Cómo |
|---|---|---|
| **Web: SEO, GEO y AEO** | ¿Pueden buscadores y asistentes leer, entender y citar la web? | Comprobaciones sobre el HTML que entrega el servidor, en una página o en el sitio entero |
| **Marca y entidad** | ¿Está claro quién es la marca y lo confirman otras fuentes? | Nombre, ficha de la entidad, perfiles externos, Wikidata y Knowledge Graph |
| **Visibilidad en IA** | ¿Con qué frecuencia te nombran los asistentes, y te leen o te citan? | Consultas repetidas a sus API con búsqueda web, con margen de error y comparación entre meses |
| **LinkedIn** | ¿Qué falla en tu perfil y cómo evoluciona tu actividad? | Exportación oficial de datos de la cuenta, lista de comprobación y SSI si lo tienes |
| **Rastreo real** | ¿Qué bots visitan de verdad la web y qué reciben? | Registros de acceso del servidor, con verificación de IP |

Son 192 comprobaciones y **cada una dice en qué se apoya**: una norma, la documentación de un
buscador, un estudio, la práctica del sector o un criterio propio. Está la
[lista completa con sus fuentes](docs/comprobaciones.md).

### 1. Web: SEO, GEO y AEO

- **GEO.** robots.txt según el RFC 9309 para 24 agentes de IA, separados por uso: **búsqueda**
  (OAI-SearchBot, Claude-SearchBot, PerplexityBot, Bingbot…), **petición de usuario** (ChatGPT-User,
  Claude-User…) y **entrenamiento** (GPTBot, ClaudeBot, CCBot, Google-Extended…). Bloquear el
  entrenamiento es una decisión legítima; bloquear la búsqueda es renunciar a que te citen.
  - **Acceso real** de cada bot contrastado con Googlebot, para no confundir la verificación de IP
    del alojamiento con un bloqueo. Detecta **Cloudflare AI Crawl Control**, `Content-Signal` y la
    señal común de entrenamiento (`__usage_ai-training`).
  - **Contenido que depende de JavaScript**, invisible para la mayoría de rastreadores de IA. Con
    `--render`, compara el HTML del servidor con la página renderizada.
  - llms.txt, fuentes externas, datos concretos, fechas, autoría y secciones demasiado largas.
- **AEO.** `nosnippet` y `max-snippet`, respuesta directa en el primer párrafo, preguntas como
  subtítulo con respuestas breves y preguntas de `FAQPage` que no se ven en la página.
- **SEO técnico y on-page.** Indexación, canonical, redirecciones, soft 404, http/https y www,
  sitemaps, title y meta (medidos sin el sufijo de marca), encabezados, Open Graph, `alt`, enlaces,
  hreflang, HTTPS y contenido mixto.
- **Datos estructurados.** Tipos y propiedades contrastados con el vocabulario de schema.org,
  validación por tipo con resolución de `@id` y JSON-LD «fugado» como texto visible.
- **Sitio entero** (`--sitio`). Duplicados de title, meta, H1 y contenido, páginas huérfanas,
  enlaces rotos, profundidad de clic, sitemap incoherente y datos que cada página dice de una forma.
- **Rendimiento.** Tiempo de servidor, compresión, scripts que bloquean, imágenes sin dimensiones,
  LCP con carga diferida y formatos (comprobando antes si el CDN ya sirve WebP o AVIF). Con
  `--psi`, Core Web Vitals de usuarios reales.

### 2. Marca y entidad

Buscadores y modelos no posicionan páginas, reconocen **entidades**. Se comprueba:

- **Coherencia del nombre** entre el JSON-LD, `og:site_name`, el sufijo del title, el pie y llms.txt.
- **Ficha de la entidad**:
  - Person: cargo, foto, temas, empresa y perfiles.
  - Organization o LocalBusiness: logo, contacto, dirección y descripción.
- **Perfiles externos** (`sameAs` y los que indiques): si existen, si **enlazan de vuelta** a la web
  y cuáles no se pueden verificar desde fuera (LinkedIn, Instagram, X y Facebook bloquean las
  comprobaciones automáticas). Esos se marcan como «no verificables», no como errores.
- **Wikidata** (`--wikidata`) y **Google Knowledge Graph** (con `KG_API_KEY`).
- **Verificación manual** de lo que no se puede automatizar: resultados de Google, ficha de empresa,
  reseñas y menciones.

### 3. Visibilidad en asistentes de IA

Hace a ChatGPT, Claude, Perplexity y Gemini (por API y con búsqueda web) las preguntas que haría un
cliente, varias veces, y contesta a esto:

- **¿Te nombran cuando no preguntan por ti?** Con qué frecuencia y con qué margen de error.
- **¿Y a tus competidores?** Solo dice que alguien va por delante si la diferencia no cabe en el azar.
- **¿Leen tu web? ¿La citan?** No es lo mismo: si la leen y no la citan, el problema no es de acceso.
- **¿Qué buscan por dentro** antes de contestar y en qué webs se apoyan?
- **¿Has cambiado** desde la última vez, con las mismas consultas y los mismos asistentes?

Cómo mide, y por qué así:

- **Las preguntas que ya nombran la marca se cuentan aparte.** Ahí el asistente repite el nombre
  aunque no sepa nada de ti.
- **No informa de la posición.** SparkToro repitió las mismas preguntas 2.961 veces y obtuvo la misma
  lista en el mismo orden [menos de una vez de cada mil](https://sparktoro.com/blog/new-research-ais-are-highly-inconsistent-when-recommending-brands-or-products-marketers-should-take-care-when-tracking-ai-visibility/).
- **Una respuesta suelta no dice casi nada.** Con 5 respuestas y ninguna mención, la frecuencia real
  puede llegar al 43 %. Con unas 40, el margen baja a ±15 puntos: usa `--repeticiones`.
- **Una respuesta cortada, rechazada o con la búsqueda fallida no entra en la muestra.**

Usa **tus claves** y **tiene coste**: consultas × asistentes × repeticiones. Solo se ejecuta con el
subcomando `ia`, con `--ia` o con `"activar": true` en el proyecto. Con `--historial-ia` guarda cada
respuesta en cuanto llega, porque ya está pagada. La API no es la aplicación que usa la gente: se
parecen, no son idénticas.

| Asistente | Clave | Qué usa | Para elegir otro modelo |
|---|---|---|---|
| ChatGPT | `OPENAI_API_KEY` | API Responses con `web_search`. No guarda las respuestas (`store: false`) | `OPENAI_MODEL` |
| Claude | `ANTHROPIC_API_KEY` o `ant auth login` | API Messages con `web_search`. Necesita `npm install @anthropic-ai/sdk` | `CLAUDE_MODEL` |
| Perplexity | `PERPLEXITY_API_KEY` | Agent API con `web_search` | `PERPLEXITY_MODEL` |
| Gemini | `GEMINI_API_KEY` | Grounding con Google Search. No admite ubicación | `GEMINI_MODEL` |

Los modelos por defecto están en [`src/ia-proveedores.js`](src/ia-proveedores.js), y el informe anota
cuál contestó. Para Claude, sin crear una clave:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

El modelo de Claude por defecto exige que la organización conserve los datos 30 días. Si la tuya
tiene retención cero, elige otro en `CLAUDE_MODEL`. Si los filtros de seguridad rechazan una pregunta,
la API la pasa a otro modelo de Claude (`fallbacks`).

### 4. LinkedIn: perfil, actividad y SSI

LinkedIn no permite leer los perfiles de forma automatizada (sus condiciones prohíben el scraping).
Por eso el estudio usa datos que obtienes tú legítimamente:

1. **Exportación de datos** (Ajustes → Privacidad de datos → Obtener una copia de tus datos), en ZIP
   o carpeta. LinkedIn la manda [en dos entregas](https://www.linkedin.com/help/linkedin/answer/50191):
   primero el perfil y, hasta 48 horas después, la actividad. Analiza:
   - el titular, el extracto y la experiencia;
   - las aptitudes y las recomendaciones;
   - publicaciones, comentarios, reacciones, contactos e invitaciones **mes a mes**, agrupados por
     los cuatro pilares del SSI.

   **Se procesa en local** y el informe solo muestra recuentos, nunca nombres, correos ni mensajes.
2. **Lista de comprobación** ([`ejemplos/linkedin-checklist.json`](ejemplos/linkedin-checklist.json))
   para lo que no está en la exportación: foto, banner, URL personalizada, destacados, servicios…
3. **SSI**, si tu cuenta aún lo muestra en [linkedin.com/sales/ssi](https://www.linkedin.com/sales/ssi):
   las cuatro puntuaciones (0–25) y, si quieres, tu posición en tu sector y en tu red. El informe
   incluye el estado de cada pilar, un **plan de acción** para los dos más bajos y la **evolución**.

> LinkedIn dice en [su propia página](https://business.linkedin.com/sales-solutions/social-selling/the-social-selling-index-ssi)
> que el SSI ya no refleja bien cómo se vende hoy, y varias guías indican que desde 2026 solo lo ven
> las cuentas con Sales Navigator. Por eso el estudio no depende de él. Las bandas «débil / mejorable /
> fuerte» son de esta herramienta: LinkedIn solo publica tu posición relativa.

---

## Uso

### En el navegador

```bash
node bin/auditor.js panel          # y abre http://127.0.0.1:7357
```

Escribes la web, ves en directo lo que va comprobando y sales con el informe en HTML, Markdown o JSON.
Si arreglas algo y la vuelves a auditar, te dice **qué se ha resuelto**. El panel solo escucha en tu
ordenador, no carga nada de fuera y ninguna otra página que tengas abierta puede usarlo.

![Resultado en el panel: recuento por gravedad, qué arreglar primero y estado de cada área](docs/panel-resultado.webp)

### En la terminal

```bash
# Web + marca de una página
node bin/auditor.js https://tudominio.com

# Sitio entero con informe para entregar
node bin/auditor.js https://tudominio.com --sitio --max 300 --html --autor "Tu nombre"

# Estudio de LinkedIn
node bin/auditor.js linkedin --linkedin-export Complete_LinkedInDataExport.zip \
  --linkedin-checklist mi-checklist.json --html

# Visibilidad en IA
node bin/auditor.js ia --marca "Tu Marca" --dominio tudominio.com \
  --categoria "consultor SEO para despachos" --zona Barcelona --pais ES \
  --competidores "Competidor A,Competidor B" --repeticiones 5 --historial-ia historial/ia.jsonl

# Todo junto, definido en un archivo de proyecto
node bin/auditor.js completa --proyecto ejemplos/proyecto.ejemplo.json
```

<details>
<summary><strong>Todas las opciones</strong></summary>

```
Web
  --sitio                Audita el sitio entero (sitemap + enlaces internos)
  --max <n>              Máximo de páginas (100)       --concurrencia <n>  Peticiones simultáneas (4)
  --render               Compara con la página renderizada (requiere Playwright)
  --psi                  Core Web Vitals reales vía PageSpeed Insights (PSI_API_KEY)
  --sin-bots             No simula rastreadores de IA     --config <archivo>  Reglas propias del sitio

Marca y entidad
  --marca "<nombre>"     Nombre canónico de la marca o la persona
  --alias "A,B"          Otras formas de escribirla (para detectar menciones)
  --perfiles "url,url"   Perfiles externos a verificar además de los del marcado
  --linkedin-url <url>   Tu perfil o página de empresa de LinkedIn
  --wikidata             Busca la marca en Wikidata      --sin-marca  Omite este módulo

Visibilidad en IA (consulta las API con tus claves; tiene coste)
  --ia                   Activa el módulo
  --dominio <dominio>    La web de la marca, si no se audita a la vez
  --consultas <archivo>  Una consulta por línea  ·  o --categoria "consultor SEO" [--zona "Sabadell"]
  --pais ES --ciudad "Sabadell"   Desde dónde se pregunta (ChatGPT, Claude y Perplexity lo admiten)
  --competidores "A,B"   Nombres a contar en las mismas respuestas
  --proveedores "chatgpt,claude,perplexity,gemini"   (por defecto, los que tengan clave)
  --repeticiones <n>     Veces que se repite cada consulta (1). Con pocas respuestas el margen es enorme
  --historial-ia <f>     Guarda cada respuesta en cuanto llega (JSONL) y permite comparar entre meses

Borradores (subcomando generar)
  --tipo persona|organizacion|negocio   Tipo de marcado      --salida <archivo>

Registros del servidor (subcomando logs, o "logs" en el proyecto)
  --url <dominio>        Cruza las visitas con el sitemap para ver qué páginas no visita ningún bot
  --verificar-ip         Comprueba que las visitas vienen de las IP publicadas por cada empresa (o DNS inverso)

LinkedIn
  --linkedin-export <zip|dir>    Exportación de datos de tu cuenta (se procesa en local; solo se muestran recuentos)
  --linkedin-checklist <json>    Lo que no está en la exportación (ver ejemplos/linkedin-checklist.json)
  --ssi "m,p,i,r[,sector,red]"   Las 4 puntuaciones de linkedin.com/sales/ssi (0–25), si tu cuenta aún las muestra
  --historial-ssi <f>            Guarda cada medición del SSI para ver la evolución

Informe
  --html [archivo]  --md [archivo]  --json [archivo]   (JSON a la salida estándar si no se indica archivo)
  --autor "<nombre>"  --empresa "<texto>"   Firma y antetítulo del informe HTML
  --comparar <json>  Compara con una auditoría anterior (su --json): resuelto, nuevo, mejor y peor
  --detalle          Todos los casos en la terminal      --sin-color
  --falla-en <nivel> critico | alto | medio | bajo | nunca (por defecto: alto)
  --ayuda (--help, -h)   --version
```
</details>

### Rastreo real: registros del servidor

```bash
node bin/auditor.js logs access.log access.log.1.gz --url tudominio.com --verificar-ip --html
```

Es la única prueba directa de que los bots de IA leen tu web. robots.txt y las pruebas simuladas
dicen si un bot *podría* entrar; los registros dicen si *entra*. Para cada rastreador (de IA y
buscadores) muestra:

- visitas, páginas distintas, respuestas con error y última visita;
- con `--url`, las páginas del sitemap que ningún bot de búsqueda ha visitado;
- con `--verificar-ip`, si las visitas vienen de las IP que publican OpenAI, Anthropic, Perplexity,
  Google, Bing, Amazon, Mistral, DuckDuckGo y Common Crawl (o por DNS inverso), para separar el bot
  real de quien se hace pasar por él.

Los 429 («demasiadas peticiones») van en un aviso propio. Si tu alojamiento tiene una caché delante,
el registro puede anotar ese error en la renovación interna mientras el visitante recibe la copia
guardada con un 200. El informe lo cuenta sin asegurar que el bot se quedara fuera.

Admite Combined Log Format (Apache, Nginx), JSON por línea (incluida la exportación de registros
de WordPress.com) y archivos `.gz`. Las IP nunca aparecen en el informe.

### Comparar con la auditoría anterior

```bash
node bin/auditor.js https://cliente.es --sitio --json informes/2026-10.json        # octubre
node bin/auditor.js https://cliente.es --sitio --comparar informes/2026-10.json --html  # noviembre
```

El informe añade una sección **Evolución** con lo resuelto, lo nuevo, lo que mejora y lo que
empeora. Avisa si las dos auditorías usan reglas o alcance distintos, porque entonces parte de la
diferencia no se debe a cambios en la web. Es la prueba de «antes y después» de un proyecto.

### Generar borradores del arreglo

```bash
node bin/auditor.js generar llms   https://tudominio.com --salida llms.txt   # desde el sitemap
node bin/auditor.js generar robots https://tudominio.com                     # bloque para bots de IA
node bin/auditor.js generar schema https://tudominio.com --tipo persona      # o organizacion | negocio
```

Usa los datos reales de la web (títulos, descripciones, perfiles, teléfono) y marca con
`[COMPLETAR]` lo que no puede saber. Son borradores: hay que revisarlos antes de publicarlos.

### Usarlo desde Claude u otro asistente (MCP)

`bin/mcp.js` es un servidor [MCP](https://modelcontextprotocol.io) sin dependencias. Expone cuatro
herramientas: `auditar_web`, `estudio_linkedin_ssi`, `visibilidad_ia` y `generar_borrador`.

```json
{ "mcpServers": { "auditor-geo": { "command": "node", "args": ["/ruta/a/auditor-geo/bin/mcp.js"] } } }
```

Con Claude Code: `claude mcp add auditor-geo -- node /ruta/a/auditor-geo/bin/mcp.js`.

### En cada despliegue (acción de GitHub)

```yaml
- uses: alexvendre/auditor-geo@main
  id: auditoria
  with:
    url: https://tudominio.com
    sitio: true
    falla-en: critico        # critico | alto | medio | bajo | nunca
- uses: actions/upload-artifact@v4
  if: always()
  with: { name: auditoria, path: auditor-geo/ }
```

Deja el informe en el resumen del trabajo y sus rutas en `steps.auditoria.outputs` (`html`, `md` y
`json`). Empieza con `falla-en: nunca` para ver qué sale antes de que pueda parar un despliegue.

### El proyecto de auditoría

Para auditorías que se repiten (un cliente cada trimestre, tu propia marca cada mes), define todo en
un JSON y versiona el historial. Ver [`ejemplos/proyecto.ejemplo.json`](ejemplos/proyecto.ejemplo.json):

```json
{
  "web":      { "url": "https://cliente.es", "sitio": true, "max": 200 },
  "marca":    { "nombre": "Cliente SL", "perfiles": ["https://www.linkedin.com/company/cliente/"], "wikidata": true },
  "ia":       { "activar": true, "consultas": "consultas.txt", "competidores": ["Competidor A"], "repeticiones": 5, "historial": "historial/ia.jsonl" },
  "linkedin": { "exportacion": "LinkedInDataExport.zip", "checklist": "linkedin-checklist.json" },
  "informe":  { "html": "informes/cliente.html", "autor": "Tu nombre" }
}
```

### El informe

- **Terminal**: ordenado por gravedad y número de páginas afectadas; los casos idénticos se agrupan.
- **HTML**: un único archivo autocontenido con resumen, estado por área, prioridades y todos los
  hallazgos con su explicación y solución. Incluye además:
  - la visibilidad en IA con sus márgenes y las respuestas completas;
  - la actividad de LinkedIn mes a mes;
  - los perfiles de la marca y la lista de verificación manual;
  - la metodología y los límites.

  Modo claro y oscuro, adaptado a móvil e imprimible como PDF.
- **JSON** para guardar histórico o integrarlo en otras herramientas, y **Markdown** para documentos.

Severidades: **crítico** (no se indexa o no se puede leer), **alto** (pérdida directa de
visibilidad), **medio**, **bajo** e **info** (contexto, sin acción).

### Reglas propias de cada sitio

[`ejemplos/config.ejemplo.json`](ejemplos/config.ejemplo.json) (con `--config` o `web.reglas`):

- términos de un posicionamiento anterior que no deberían quedar;
- datos que deben decirse igual en todas las páginas;
- páginas exentas de longitud y huérfanas intencionadas;
- imágenes que se ignoran y umbrales propios.

---

## Principios

- **Lo que no está demostrado no puede ser urgente.** Un aviso que solo se apoya en la práctica del
  sector nunca pasa de gravedad media, y un criterio propio nunca pasa de baja. El informe enlaza la
  fuente de cada uno.
- **Una regla mal calibrada es peor que no tenerla.** Las reglas se calibran con webs reales y las
  pruebas incluyen casos que deben pasar limpios. Algunos falsos positivos que se corrigieron:

  | Falso positivo | Causa | Solución |
  |---|---|---|
  | «Artículo sin autor» en páginas de servicio | Yoast pone `og:type=article` en todas las páginas | El tipo se deduce del JSON-LD y de la URL |
  | Titles duplicados en categorías | La paginación (`/page/2/`) los repite por diseño | Se excluye la paginación |
  | Enlaces internos con nofollow | Botones de compartir (`?share=`) | Se ignoran los enlaces con parámetros |
  | «Imágenes en JPEG/PNG» | El CDN sirve WebP a la misma URL | Se comprueba la negociación antes de avisar |
  | Bloqueo de bots de IA por un 403 | Verificación de IP del alojamiento | Control con Googlebot |
  | Perfil de LinkedIn «roto» | LinkedIn responde 999 a cualquier petición automática | Se marca como no verificable |

- **Sin puntuación de 0 a 100.** Una nota agregada mezcla lo que depende de ti con lo que depende
  del alojamiento o de terceros. Cada área tiene un estado y cada hallazgo una prioridad.
- **Sin promesas.** Ninguna auditoría garantiza aparecer en ChatGPT. Lo que se puede hacer es quitar
  obstáculos técnicos, definir bien la entidad, responder mejor que otros y medir con método.
- **Privacidad.** Los datos de LinkedIn se procesan en local; las claves de API se leen del entorno
  y no se guardan en informes ni historiales.

## Hoja de ruta

Ideas evaluadas tras revisar otros proyectos abiertos de GEO y SEO. Están ordenadas por valor.

- **Mediciones de IA programadas**. Opcionalmente, sentimiento de la mención con un modelo juez.
- **Lista de rastreadores de IA** sincronizada con el registro abierto
  [ai.robots.txt](https://github.com/ai-robots-txt/ai.robots.txt).
- **Conexión con Search Console y Bing Webmaster Tools** (OAuth) para cruzar la auditoría con
  impresiones, clics e indexación reales.
- **Interfaz en inglés y catalán.**

## Lo que no hace

- No sustituye a Google Search Console ni a Bing Webmaster Tools, que dicen qué está indexado.
- No mide enlaces entrantes ni tráfico (para eso hacen falta Search Console o herramientas de pago).
- No automatiza LinkedIn ni lee perfiles de terceros.

---

## Los dos auditores originales

Los dos programas con los que empezó el proyecto siguen aquí. Son un solo archivo cada uno, no
necesitan nada más y dan una respuesta rápida en la terminal:

| Herramienta | Para qué sirve |
|---|---|
| [`auditor-geo.js`](auditor-geo.js) | Si una IA puede encontrar, entender y citar **una página** |
| [`auditor-web.js`](auditor-web.js) | Salud técnica y coherencia de **un sitio entero**, desde su sitemap. [Documentación](README-auditor-web.md) |

```bash
node auditor-geo.js https://tudominio.com
node auditor-geo.js https://tudominio.com --json
```

### Ejemplo real

Salida del 18 de diciembre de 2026 sobre [la ficha de este proyecto](https://alexvendrell.com/proyectos/auditor-geo/),
con sus avisos incluidos:

```
Auditoría GEO y AEO  https://alexvendrell.com/proyectos/auditor-geo/

Acceso
    OK    robots.txt permite a los rastreadores de IA
         Ninguna regla Disallow global para agentes de IA.
    OK    FALSO POSITIVO descartado: no hay bloqueo de IA
         Los bots de IA reciben 403, pero Googlebot también (403). Es verificación de IP antisuplantación del alojamiento, no un bloqueo. La fuente que manda es robots.txt.
Datos estructurados
    OK    1 bloque(s) JSON-LD, 1 válido(s)
         Tipos: WebPage, BreadcrumbList, WebSite, Person, SoftwareSourceCode, FAQPage
Citabilidad
    OK    1 etiqueta(s) <h1>
         Correcto: un solo H1.
    OK    Title de 53 caracteres
         auditor-geo: herramienta para ver si la IA lee tu web
    OK    Meta description de 127 caracteres
         En rango.
   AVISO  El primer párrafo no responde directamente
         Pon la respuesta en el primer párrafo: un modelo no lee 800 palabras para encontrarla.
    OK    ~588 palabras
         Suficiente para tener algo que citar.
Entidad
    OK    Autoría identificable
         Hay rel="author" o author en los datos.
    OK    Open Graph: 4/4
         Suficiente para que se comparta bien.
   AVISO  Contacto: sin teléfono, email
         Un negocio sin teléfono visible pierde credibilidad ante buscadores y personas.
    OK    Idioma declarado: es
Auxiliares
    OK    sitemap.xml: presente
    OK    llms.txt: presente

Resumen: 12 correctos · 2 avisos · 0 fallos
```

### El otro auditor: `auditor-web.js`

Audita un sitio **entero** a partir de su sitemap, no una URL suelta. Existe porque, al reposicionar
una web, los fallos seguían apareciendo *después* de darla por terminada, y todos tenían la misma
causa: **el fallo no vive en el contenido**. El H1 sale del título, la meta description del extracto,
el `alt` de la biblioteca de medios. Puedes releer el cuerpo diez veces y no ver ninguno.

```bash
node auditor-web.js https://tudominio.com
node auditor-web.js https://tudominio.com --json
```

Comprueba salud técnica por URL, los campos que no son contenido, restos de un posicionamiento
anterior, **coherencia entre páginas** (que tu cargo y tus datos se escriban igual en todas partes),
enlazado interno con detección de huérfanas, e imágenes y peso de carga.

Tiene una lección incorporada que sirve para cualquier herramienta de SEO: **una regla mal calibrada
es peor que no tenerla**. Las tres primeras versiones daban avisos que no eran fallos, y un informe
con ruido se deja de leer. Está contado en su [documentación](README-auditor-web.md).

---

## Contexto

Escrito mientras reposicionaba mi propia web. Las tres comprobaciones menos habituales —el falso
positivo de bots, el JSON-LD fugado y el primer párrafo medido desde el `<h1>`— salieron de problemas
reales que me encontré, no de una lista de buenas prácticas.

Lo cuento entero en la [guía de GEO y AEO](https://alexvendrell.com/geo-aeo-explicado/).

---

## Contribuir

Las contribuciones son bienvenidas, sobre todo los **avisos de falsos positivos**. Lee
[CONTRIBUTING.md](CONTRIBUTING.md): cómo añadir una comprobación, la política de cero dependencias y
las pruebas.

```bash
npm test     # pruebas unitarias y de extremo a extremo, sin internet
```

```
bin/auditor.js          CLI y subcomandos · src/opciones.js  qué opciones admite
bin/mcp.js              servidor MCP · action.yml  acción de GitHub
src/panel.js · panel.html   panel local en el navegador
src/completa.js         orquesta los módulos en un único resultado
src/auditoria.js        auditoría web: selección de páginas, rastreo y análisis entre páginas
src/checks/             comprobaciones de sitio y de página · src/directivas.js  meta robots y X-Robots-Tag
src/marca.js            marca y entidad
src/ia.js               visibilidad en IA: qué se mide y cómo · src/ia-proveedores.js  API de cada asistente
src/linkedin.js         exportación de datos, lista de comprobación y SSI
src/logs.js             registros del servidor y verificación de IP
src/comparar.js · src/generar.js   evolución entre auditorías y borradores
src/catalogo.js         texto de cada comprobación: área, por qué importa, cómo se arregla
src/respaldo.js         en qué se apoya cada una → docs/comprobaciones.md
src/vocabulario.json    tipos y propiedades de schema.org
src/robots.js · src/jsonld.js · src/html.js · src/util/   intérpretes y estadística, sin dependencias
src/report/             terminal, HTML y Markdown
```

`auditor-geo.js` y `auditor-web.js` son los programas originales y no dependen de `src/`.

## Probarlo

Hay un test de humo que levanta una web de prueba en tu propio ordenador y comprueba que los dos
auditores originales arrancan y devuelven un informe, y pruebas de cada módulo. No sale a internet ni
instala nada.

```bash
npm test
```

## Cambios

Ver [CHANGELOG.md](CHANGELOG.md).

## Autor

**Alex Vendrell Torres** — IA aplicada al marketing y a las operaciones · Sabadell (Barcelona)

- Web: [alexvendrell.com](https://alexvendrell.com)
- LinkedIn: [alex-vendrell-torres](https://www.linkedin.com/in/alex-vendrell-torres/)

## Licencia

MIT. Ver [LICENSE](LICENSE). Los nombres de tipos y propiedades de `src/vocabulario.json` proceden de
[schema.org](https://schema.org/docs/terms.html), con licencia CC BY-SA 3.0.

---

## English summary

**auditor-geo** is an open-source, zero-dependency Node.js CLI that audits websites and brands for
SEO, GEO (Generative Engine Optimization) and AEO (Answer Engine Optimization). It runs four modules:

- **Web**: on-page, technical, structured-data and AI-readiness checks, with robots.txt parsed per
  RFC 9309 for 24 AI agents and real access tested against a Googlebot control to avoid false positives.
  Every check states what it is based on ([full list](docs/comprobaciones.md), in Spanish).
- **Brand and entity**: naming consistency, entity markup, and external profiles.
- **AI visibility**: how often ChatGPT, Claude, Perplexity and Gemini mention, read and cite you via
  their APIs, with confidence intervals and competitor comparison.
- **LinkedIn**: profile and month-by-month activity from the official data export, processed
  locally, plus the Social Selling Index if your account still shows it.

The output is a prioritized terminal, HTML, Markdown or JSON report. It also runs as a local web panel
(`node bin/auditor.js panel`), a GitHub Action and an MCP server. The interface and reports are in
Spanish; contributions to translate them are welcome.

```bash
node bin/auditor.js https://example.com --sitio --html
```
