# Argentina 2030

Plataforma de trabajo de fútbol y simulación de la Selección Argentina.
Versión 19.5, adaptada a Cloudflare Workers y D1.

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
