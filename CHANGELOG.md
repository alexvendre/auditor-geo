# Historial de cambios

## 2.0.0 · sin publicar

El auditor pasa de dos programas sueltos a una auditoría completa. Los dos originales siguen en el
repositorio y se usan igual que en la 1.0.0.

**Auditoría web** (`bin/auditor.js`)
- Motor modular con comprobaciones de SEO, GEO y AEO sobre una página o el sitio entero.
- Informes para terminal, HTML, Markdown y JSON, y reglas propias de cada sitio con `--config`.
- Ante un 429 o un 503 espera (respetando `Retry-After`) y reintenta. Si el servidor sigue
  limitando, lo dice en vez de marcar errores falsos.

**Módulos nuevos**
- Marca y entidad: coherencia del nombre, ficha de la entidad, perfiles externos y Wikidata.
- Visibilidad en asistentes de IA, gratis y sin claves: crea una hoja con las preguntas, las haces en
  cada asistente y mide las respuestas. Dice con qué frecuencia nombran la marca y sus competidores
  (con margen de error), si citan la web y qué cambia entre mediciones. Las preguntas que ya nombran la marca se cuentan aparte y no se informa de posiciones.
- LinkedIn: perfil y actividad mes a mes desde la exportación oficial, procesada en local, lista de
  comprobación y Social Selling Index si la cuenta aún lo muestra.
- Rastreo real a partir de los registros del servidor (`auditor-geo logs`), con verificación por
  IPv4, IPv6 y DNS inverso. Separa los 429 de los errores, avisa si un bot se gasta en direcciones
  técnicas y no saca conclusiones de un registro al que le faltan días.
- Una página oculta con noindex solo es un aviso alto si además está en el sitemap. Las legales se citan
  como información.
- Comparación con una auditoría anterior (`--comparar`).
- Generadores de llms.txt, robots.txt y JSON-LD (`auditor-geo generar`).
- Servidor MCP (`bin/mcp.js`) para usarlo desde Claude u otros asistentes.
- Panel local (`auditor-geo panel`): la auditoría desde el navegador, sin terminal. Enseña en directo lo
  que va haciendo y, si repites una web, qué se ha resuelto. Solo escucha en tu ordenador.
- Acción de GitHub (`action.yml`) para auditar la web en cada despliegue.
- [Lista de las 189 comprobaciones](docs/comprobaciones.md) con la fuente en que se apoya cada una.

**Se corrige en los dos originales**
- `auditor-geo.js` decía «robots.txt permite a los rastreadores de IA» con la web cerrada a todos
  (`User-agent: *` y `Disallow: /`), y de varios bots en un mismo grupo solo veía el último.
- `auditor-web.js` marcaba «BLOQUEO GLOBAL» cuando solo se cerraba la web a un bot concreto.

**Cambia respecto a la 1.0.0**
- El comando `auditor-geo` que se instala con el paquete es ahora el auditor completo. Los programas
  originales se siguen ejecutando con `node auditor-geo.js` y `node auditor-web.js`.
- `npm test` ejecuta todas las pruebas, además del test de humo.
- El auditor nuevo no acepta opciones que no existen: avisa y sugiere la que se parece. Una opción mal
  escrita que se ignora en silencio cambia el resultado sin que nadie lo vea.

## 1.0.0 · 2026-12-18

- Licencia MIT.
- Test de humo (`npm test`) que comprueba los dos auditores contra una web de prueba local.
- `package.json` y primera versión publicada.

## Antes de la 1.0.0

- 2026-10-29: los enlaces a la web pasan al dominio alexvendrell.com.
- 2026-09-18: se añade `auditor-web`, que audita un sitio entero desde su sitemap.
- 2026-09-09: primera versión de `auditor-geo`.
