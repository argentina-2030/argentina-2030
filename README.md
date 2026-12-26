# Argentina 2030

Plataforma de trabajo de fútbol y simulación de la Selección Argentina.
Versión 19.5.2, adaptada a Cloudflare Workers y D1.

## Publicación automática
Repositorio público de un juego de fútbol, sin credenciales ni datos privados. Desde Cloudflare Dashboard → Workers & Pages → Create application → Import a repository, seleccionar este repositorio y la rama `main`. Nombre del Worker: `argentina-2030`. Plan Workers Free. Directorio raíz: `/`.

- Build command: `npm run build`
- Deploy command: `npm run deploy` (usar `npm`, no `npx run deploy`).
- Node: 24 LTS (véase `.node-version`).
- Base D1: `argentina-2030-db`, binding `DB`. El deploy comprueba si ya existe, crea solamente si falta, aplica migraciones y publica. Si el token de Builds no tiene acceso a D1, configurar un token de Builds con permiso D1 Edit desde el panel Cloudflare.
- La URL del mismo Worker permanece constante tras cada publicación. No compartir tokens ni contraseñas. No añadir a este repositorio notas tácticas privadas, archivos con datos sensibles o claves.
- Las rutas de Vestuario son visibles a quien tenga el enlace mientras no se configure autenticación. No usar el vestuario público para planes confidenciales del cuerpo técnico.
- Endpoint de diagnóstico: `/api/health` y `/api/status`.
- Actualizaciones automáticas: cron programados para seguimiento deportivo, agenda y reporte semanal. La cobertura depende de la fuente externa; no se garantiza un resultado sin verificar. El editor de noticias requiere configurar el secreto de runtime `EDITORIAL_TOKEN` en Cloudflare; no se debe añadir al repo.
- La información editorial heredada se sirve como seed inicial. D1 conserva los datos entre publicaciones.
- Para migrar borradores locales anteriores, exportar partida y volver a importarla en la nueva URL. Conservar el sitio anterior hasta completar la verificación.

Más detalles en `LEEME.md`.

## Mantenimiento 2027–2030

- URL de producción: https://argentina-2030.matiasmanna.workers.dev/. Mantener Worker, rama main y D1 sin cambios de identidad.
- El cron consulta 54 prioridades que se recalculan desde la convocatoria y candidatos editoriales vigentes. La agenda se genera a partir de clubes comprobados; el reporte semanal conserva hasta 240 semanas visibles, además del histórico de minutos de la Selección.
- El informe editorial diario se versiona en `src/seed/editorial.json` por GitHub; un commit a main despliega una revisión en la misma URL. Usar fechas y evidencia verificadas; los cambios posteriores de calendario requieren adaptar el año y rivales a los anuncios oficiales.
- `/api/status` muestra la última consulta y la última observación válida por separado; la disponibilidad de datos depende de las fuentes externas. Si no hay nuevos registros válidos, se conserva lo anterior.
- La síntesis táctica propia de Corea se incorpora en `public/rival-scout.js`; es una referencia histórica, no una convocatoria futura. No publicar informes internos ni archivos originales.

## Referencias de posiciones promedio

- `public/position-data.js` archiva mapas públicos comprobados por partido, coordenadas 0–100 (arco propio abajo; ataque hacia arriba). La lectura de un gráfico debe calificarse como aproximada. No estimar a partir de onces nominales; no equiparar posiciones promedio y mapas de calor.
- `ARG_POSITION_DATA.club[id]` admite registros por aparición de club con `date,club,opponent,x,y,minutes,url,source,method`. Mantener la serie histórica, comprobar identidad, participación y fuente. Priorizar última convocatoria y alternativas en foco. El mapa no determina una posición fija, la nota ni el rendimiento.
- Los archivos de referencia privada (schema `argentina2030-positions-v1`) se importan localmente con el selector de Rival o de una ficha. No se alojan en el sitio, no se copian a las pizarras compartibles ni se incorporan a los enlaces.

### Radar diario de candidatos y posiciones promedio

- El Worker consulta hasta 30 partidos finalizados de la jornada argentina anterior (03:00–05:30 UTC), dentro de la cobertura de AlmanacStats. Verifica nacionalidad por ficha, exige 7,5/10 y 45 minutos o dos contribuciones en al menos 20 minutos. Guarda los registros de rendimiento del candidato y no modifica la convocatoria oficial. La fuente es pública con atribución: https://almanacstats.com. No garantiza cobertura mundial exhaustiva.
- Posiciones promedio: **opcional**, proveedor documentado SportsAPI Pro (https://sportsapipro.com). Plan gratuito 100 solicitudes/día según documentación al 26/12/2026. Crear una clave gratuita en la cuenta del titular y, en Cloudflare, Worker > Settings > Variables and Secrets, añadir un secreto \`SPORTSAPI_KEY\`. Nunca introducirlo en GitHub ni en el cliente. No se ha activado ni se hacen peticiones sin clave. Cron 06:00–08:55 UTC: máximo 4 páginas de calendario y 32 partidos/día (36 consultas por jornada), sólo coincidencias inequívocas de equipo, rival, fecha y jugador. Se guardan mapas por jugador, orientados por el arquero observado, nunca se simulan coordenadas cuando no hay datos. El proveedor puede no disponer de mapas para determinados encuentros. Sólo se muestran resultados normalizados en fichas individuales; no se publica el feed bruto.
- No requiere ningún cambio de URL, carga de datos o solicitud del usuario cada día. Las fuentes se pueden cambiar si varían sus planes o cobertura.
