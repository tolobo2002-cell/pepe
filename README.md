# Planing Me · tu agenda personal

App web instalable (PWA) para planificar días, semanas y meses.

## Qué hay en esta carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `styles.css`, `js/` | La app (sin instalación ni compilación) |
| `sw.js`, `manifest.webmanifest`, `icons/` | Lo que la hace instalable, funcionar sin conexión y recibir avisos |
| `js/config.js` | Dónde se pegan los datos de tu servidor (Supabase) |
| `supabase/schema.sql` | Crea la base de datos y la protección de tus datos |
| `supabase/functions/send-push/` | El "cartero" que envía las notificaciones al móvil |
| `supabase/cron.sql` | Hace que el cartero pase cada minuto |
| `vendor/supabase.js` | Librería oficial de Supabase (copia local) |

## Cómo funciona

- **Sin servidor configurado**: la app funciona entera, pero guarda los datos solo en el navegador de ese dispositivo.
- **Con Supabase configurado**: pide registro e inicio de sesión, guarda todo en tu base de datos y sincroniza al momento entre móvil y ordenador. Si te quedas sin conexión, guarda en el dispositivo y sube los cambios cuando vuelve internet.
- **Notificaciones**: cada vez que cambias algo, la app calcula los avisos de los próximos 45 días y los deja en la tabla `notification_queue`. Cada minuto, la función `send-push` envía los que han llegado a su hora a todos tus dispositivos con las notificaciones activadas.

## Limitaciones de las notificaciones

- **iPhone / iPad**: solo con iOS 16.4 o posterior, y solo si abres la web en Safari → Compartir → *Añadir a pantalla de inicio* y activas los avisos desde ese icono. Los botones "Posponer" y "Hecho" dentro de la notificación no aparecen en iPhone (al tocarla se abre la actividad).
- **Android**: funcionan en Chrome, instalada o no. Si el ahorro de batería es agresivo, pueden llegar con algo de retraso.
- **Ordenador**: Chrome, Edge, Firefox y Safari (macOS 13+). El navegador tiene que estar abierto (aunque la pestaña no).
- Los avisos de actividades repetidas se calculan para los próximos 45 días; basta con abrir la app de vez en cuando para que se renueven.

## Puesta en marcha (resumen técnico)

1. Crear proyecto en Supabase → SQL Editor → ejecutar `supabase/schema.sql`.
2. Copiar *Project URL* y *anon public key* en `js/config.js`.
3. Generar claves VAPID (`npx web-push generate-vapid-keys`), poner la pública en `js/config.js`.
4. Crear la Edge Function `send-push` con el código de `supabase/functions/send-push/index.ts` y los secretos `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`.
5. Activar las extensiones `pg_cron` y `pg_net` y ejecutar `supabase/cron.sql` con tus datos.
6. Publicar la carpeta en un hosting estático con HTTPS (GitHub Pages, Netlify, Vercel…).
7. En Supabase → Authentication → URL Configuration, poner la dirección de la app como *Site URL*.
