# Argentina 2030 — migración a Cloudflare Workers + D1
Versión de trabajo: 19.5.0 (interfaz existente, migración de alojamiento cf.1).
**No reemplaza ni borra el sitio de Netlify.** Conservá ese sitio como respaldo hasta verificar la nueva publicación.

## Instalación desde macOS (una sola vez)
1. Descargá y descomprimí este ZIP. La carpeta incluye el programa completo.
2. Instalá Node.js LTS 22 o superior si no lo tenés: https://nodejs.org/en/download (elegí el instalador de macOS).
3. Abrí Terminal y pegá `cd ~/Downloads/Argentina-2030-Cloudflare && bash Publicar.command` (si elegiste otra carpeta, arrastrá el archivo Publicar.command a Terminal después de escribir `bash `).
4. Cuando se abra Cloudflare en tu navegador, iniciá sesión con tu propia cuenta y autorizá Wrangler. Si te preguntan por el subdominio workers.dev, elegí uno que quieras mantener.
5. Seleccioná únicamente el plan Workers Free. Si una pantalla exige contratar un plan pago, detenete y consultame.
6. La herramienta reutiliza o crea D1 argentina-2030-db, aplica su esquema, publica el Worker argentina-2030 y genera una clave de edición que guarda solo de forma local y en Cloudflare. No comparte ni muestra esa clave.
7. Pegá en el chat únicamente la URL real que indique Wrangler al final. No pegues tokens ni contraseñas.
8. Abrí el enlace y también `/api/health`. Debe responder ok:true y version 19.5.0-cf.1. En `/api/status` podés comprobar el último intento de datos diarios, agenda y reporte semanal. No mezcles estos datos con resultados verificados hasta ver la cobertura real.

Si algo falla, no crees otra cuenta y no borres recursos: podés volver a ejecutar la instalación. Si tenés varias cuentas Cloudflare, Wrangler puede pedir elegir una. El proyecto y la base deben pertenecer a la misma cuenta.
Las actualizaciones posteriores de código se publican con `npm run publicar` desde esta carpeta (conservá wrangler.json y los archivos de configuración locales).

## Solución sostenible para seguir editando desde ChatGPT
Una vez creado el Worker, conviene guardar el código en un repositorio de GitHub (público por elección del propietario) bajo tu cuenta. Conectá ese repositorio a Workers & Pages > argentina-2030 > Settings > Builds > Git integration. Cloudflare desplegará cada nueva revisión de la rama principal en el mismo Worker y dominio. El nombre en wrangler.json debe ser argentina-2030, y debe contener la misma D1 (binding DB y database_id real).
- Antes de subir el código a GitHub, respetar .gitignore: **nunca subir** el token editorial, archivos .env o .dev.vars ni credenciales OAuth. El ID de D1 no es una contraseña; puede incluirse en el wrangler.json versionado de un repo después de verificar la cuenta.
- Build command: `npm test`.
- Deploy command: `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy`. Requiere que el token de Workers Builds tenga acceso a esa D1. Para cambios sin migración, `npx wrangler deploy` funciona con el esquema existente.
- Los datos comunes no se borran al publicar código. Se almacenan fuera del front-end, en D1.
- No publicar las copias privadas de convocatorias, notas tácticas ni datos sensibles en GitHub. Las rutas actuales del vestuario son públicas para cualquiera con el enlace, sin identificación verificada. Antes de usar con el cuerpo técnico, conviene restringir el acceso y autenticar a los participantes; esta migración no activa esa protección automáticamente.

## Actualizaciones de fútbol
- Hay cinco cron triggers (límite gratuito actual). El seguimiento divide las consultas individuales entre las 21:00 y las 22:58 (hora argentina); la agenda se procesa a partir de las 23:00.
- Los lunes se procesan los jugadores de referencia y partidos del período anterior, se publica a las 08:00 aproximadamente, con un segundo intento el martes.
- Se consulta el proveedor público existente. La cobertura, límites y disponibilidad dependen de éste; el sistema conserva las observaciones previas si falla. No inventa minutos, goles ni confirmaciones. La nueva agenda automática cruza la fecha y los clubes con jugadores identificados por el proveedor; no reemplaza de forma ciega una agenda manual. La agenda inicial hasta el 3 de enero se conserva en el seed.
- El seguimiento en vivo consulta el proveedor al visitar el juego cuando hay un partido previsto; considera una alineación confirmada solo si la fuente proporciona el dato.
- Noticias editoriales, fichajes, convocatorias oficiales y lesiones no cubiertas por la fuente necesitan una fuente verificable y edición humana o una automatización editorial autorizada. No se afirma que todos estos eventos se actualizarán sin intervención.
- El endpoint editorial autenticado admite PUT JSON validado por el mismo esquema que en la versión Netlify. Se protege con EDITORIAL_TOKEN, nunca almacenado en el navegador. El acceso a un editor seguro o una automatización remota debe configurarse después.
- La base de datos acumula reportes. La vista devuelve las últimas 110 semanas más el archivo inicial; el histórico continúa conservado en D1. Para toda la serie hasta 2030 podemos ampliar la navegación en otro cambio.

## Respaldo y conservación del enlace
El dominio workers.dev se mantiene mientras conserves el mismo Worker, la cuenta y su subdominio; no se garantiza que el proveedor mantenga su oferta gratuita hasta 2030. Los límites diarios y de almacenamiento se deben vigilar. Guarda copias del código y exportá periódicamente D1 desde el dashboard o con `npx wrangler d1 export DB --remote --output=backups/argentina-2030-AAAA-MM-DD.sql` (crear la carpeta backups primero). El dominio propio es opcional y normalmente tiene un costo de registro.
Los borradores y planes tácticos que guardaste localmente en Netlify no se trasladan al nuevo dominio de forma automática. Antes de cambiar, exportá una partida desde Configuración en el enlace anterior y abrila desde Propuestas en el nuevo. Las notas/propuestas guardadas como almacenamiento local pueden necesitar su exportación aparte. No borres el acceso anterior hasta comprobarlo.
El vestuario de la antigua publicación estaba vacío al capturar los datos. Los mensajes futuros se almacenarán en D1.

## Pruebas
Se ejecutaron localmente las pruebas de interfaz de la versión 19.5 y seis pruebas de API con SQLite compatible con D1, incluyendo chat, validación editorial, datos diarios, seguimiento semanal y agenda. No se ha probado el runtime Cloudflare remoto: el registro de tu Worker, ejecución cron, API del proveedor, límites gratuitos y sincronización real se deben verificar después de la publicación. La versión conserva el modo simulación y los recursos visuales, sin depender de Netlify en las llamadas.
