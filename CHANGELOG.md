# Historial de cambios

## 2.0.0 · sin publicar

El auditor pasa de dos programas sueltos a una auditoría completa. Los dos originales siguen en el
repositorio y funcionan igual que en la 1.0.0.

**Auditoría web** (`bin/auditor.js`)
- Motor modular con comprobaciones de SEO, GEO y AEO sobre una página o el sitio entero.
- Informes para terminal, HTML, Markdown y JSON, y reglas propias de cada sitio con `--config`.
- Ante un 429 o un 503 espera (respetando `Retry-After`) y reintenta. Si el servidor sigue
  limitando, lo dice en vez de marcar errores falsos.

**Módulos nuevos**
- Marca y entidad: coherencia del nombre, ficha de la entidad, perfiles externos y Wikidata.
- Visibilidad en asistentes de IA por API, con historial.
- LinkedIn: Social Selling Index y exportación oficial de datos, procesada en local.
- Rastreo real a partir de los registros del servidor (`auditor-geo logs`).
- Comparación con una auditoría anterior (`--comparar`).
- Generadores de llms.txt, robots.txt y JSON-LD (`auditor-geo generar`).
- Servidor MCP (`bin/mcp.js`) para usarlo desde Claude u otros asistentes.

**Cambia respecto a la 1.0.0**
- El comando `auditor-geo` que se instala con el paquete es ahora el auditor completo. Los programas
  originales se siguen ejecutando con `node auditor-geo.js` y `node auditor-web.js`.
- `npm test` ejecuta todas las pruebas, además del test de humo.

## 1.0.0 · 2026-12-18

- Licencia MIT.
- Test de humo (`npm test`) que comprueba los dos auditores contra una web de prueba local.
- `package.json` y primera versión publicada.

## Antes de la 1.0.0

- 2026-10-29: los enlaces a la web pasan al dominio alexvendrell.com.
- 2026-09-18: se añade `auditor-web`, que audita un sitio entero desde su sitemap.
- 2026-09-09: primera versión de `auditor-geo`.
