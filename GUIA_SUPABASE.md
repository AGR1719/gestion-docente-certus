# Conectar con Supabase

1. **Proyecto:** crea uno en supabase.com.
2. **Base de datos:** SQL Editor, pega todo `sql/schema.sql` y pulsa Run. Es para un proyecto nuevo (ejecútalo una sola vez).
3. **Primer administrador** (en SQL Editor, con tu correo en minúsculas):
   `insert into public.perfiles (correo, nombre, rol) values ('tu.correo@certus.edu.pe', 'Tu Nombre', 'administrador');`
4. **Claves:** Settings > API Keys. Copia la clave *publishable* (`sb_publishable_...`) y la Project URL (botón Connect) en `js/config.js`. Nunca pongas la clave *secret* ni `service_role`.
5. **Correo y contraseña:** Authentication > Providers (Sign In) > Email activado, con **Confirm email activado** y mínimo 8 caracteres. Sin confirmación, cualquiera podría registrarse con el correo de otro.
6. **Envío de correos:** Authentication > Emails > SMTP Settings. Configura un SMTP propio (Brevo, Resend, o Gmail con contraseña de aplicación). El de Supabase solo envía a los miembros de tu organización, con un límite muy bajo.
   Para probar sin SMTP: Authentication > Users > Add user, marcando *Auto Confirm User*.
7. **Google:** en Google Cloud Console configura la pantalla de consentimiento y crea un *OAuth client ID* de tipo Web, con URI de redirección `https://TU-PROYECTO.supabase.co/auth/v1/callback`. Pega el Client ID y Secret en Authentication > Providers > Google. Si la app está en modo *Testing*, agrega los usuarios de prueba.
8. **URLs:** Authentication > URL Configuration. En *Site URL* pon la dirección de tu web y en *Redirect URLs* agrega `http://localhost:8000/**` y `https://TU-WEB/**`.
9. **Probar en tu PC:** `py -m http.server 8000` y abre http://localhost:8000
10. **Publicar:** sube la carpeta a GitHub. En Render: New > Web Service, tu repositorio, Runtime Docker. Luego repite el paso 8 con la dirección final.

## Comprobaciones
- Un `@gmail.com` no puede entrar.
- Un correo institucional sin rol ve "no tiene acceso habilitado".
- Supervisor B ve lo que registró supervisor A, pero no puede modificarlo.
- Un docente solo ve lo suyo.
- Los cambios de rol y accesos denegados aparecen en la tabla `auditoria`.
