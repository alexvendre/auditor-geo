# auditor-geo

Auditoría de **GEO y AEO** para cualquier URL pública. Comprueba si una web está preparada para que
ChatGPT, Perplexity, Gemini o las respuestas generadas de Google puedan encontrarla, entenderla y
citarla.

Sin instalación y sin dependencias: solo Node 18 o superior.

```bash
node auditor-geo.js https://tudominio.com
node auditor-geo.js https://tudominio.com --json
```

> **En este repositorio hay dos auditores independientes:**
>
> | Herramienta | Para qué sirve |
> |---|---|
> | [`auditor-geo.js`](auditor-geo.js) | Si una IA puede encontrarte, entenderte y citarte. Es el que se explica abajo |
> | [`auditor-web.js`](auditor-web.js) | Salud técnica y coherencia de un sitio entero, recorriendo su sitemap. [Documentación](README-auditor-web.md) |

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

## Qué comprueba

**Acceso**
- `robots.txt`: si hay reglas que bloqueen a GPTBot, ClaudeBot, PerplexityBot, CCBot,
  Google-Extended, Bytespider o Meta-ExternalAgent.
- Respuesta real a seis rastreadores de IA, **contrastada con Googlebot** para descartar el falso
  positivo de la verificación de IP.

**Datos estructurados**
- Presencia y validez de bloques JSON-LD, con los tipos que declara.
- **Detección de JSON-LD fugado como texto visible**: si tu alojamiento filtra las etiquetas
  `<script>` puede quitar la etiqueta y dejar el JSON en la página, a la vista de cualquiera y con
  las comillas convertidas en angulares por el filtro tipográfico. Es peor que no tener marcado y
  casi nadie lo comprueba.

**Citabilidad**
- Un único `<h1>`, y que exista.
- Longitud del `<title>` y qué se pierde si Google lo corta.
- Longitud de la `meta description`.
- Si el primer párrafo **responde directamente**, mirando solo a partir del `<h1>` para no confundir
  el menú de navegación con el contenido.
- Volumen de texto.

**Entidad**
- Señal de autoría (`rel="author"`, `itemprop`, `author` en datos estructurados).
- Etiquetas Open Graph.
- Datos de contacto verificables en la página: `tel:` y `mailto:`.
- Atributo `lang`.

**Auxiliares**
- `sitemap.xml`
- `llms.txt` — marcado como informativo, no como fallo: es una convención emergente, no un estándar.

---

## Salida

Informe legible en la terminal, con tres estados: correcto, aviso y fallo. Cada línea incluye el
motivo, no solo el veredicto.

Con `--json` devuelve la misma información estructurada, para encadenarlo con otras herramientas o
guardar histórico y comparar entre meses.

---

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

---

## Lo que NO hace

- **No consulta a los modelos.** No te dice si ChatGPT te cita hoy: eso requiere preguntárselo, y el
  método fiable sigue siendo hacerlo tú cada mes y anotarlo.
- **No puntúa del 0 al 100.** Una nota agregada mezcla lo que puedes arreglar con lo que depende de
  tu alojamiento, y eso lleva a perder el tiempo en lo segundo.
- **No sustituye el criterio.** Señala dónde mirar; qué hacer con eso depende de tu contexto.

---

## Contexto

Escrito mientras reposicionaba mi propia web. Las tres comprobaciones menos habituales —el falso
positivo de bots, el JSON-LD fugado y el primer párrafo medido desde el `<h1>`— salieron de problemas
reales que me encontré, no de una lista de buenas prácticas.

Lo cuento entero en la [guía de GEO y AEO](https://alexvendrell.com/geo-aeo-explicado/).

---

## El otro auditor: `auditor-web.js`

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

## Autor

**Alex Vendrell Torres** — IA aplicada al marketing y a las operaciones · Sabadell (Barcelona)

- Web: [alexvendrell.com](https://alexvendrell.com)
- LinkedIn: [alex-vendrell-torres](https://www.linkedin.com/in/alex-vendrell-torres/)

## Probarlo

Hay un test de humo que levanta una web de prueba en tu propio ordenador y comprueba que los dos
auditores arrancan y devuelven un informe. No sale a internet ni instala nada.

```bash
npm test
```

## Cambios

Ver [CHANGELOG.md](CHANGELOG.md).

## Licencia

MIT. Ver [LICENSE](LICENSE).
