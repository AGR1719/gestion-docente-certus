# Gestión del Legajo Docente · CERTUS

Aplicación web (HTML + CSS + JavaScript, sin compilación) basada en los casos de uso CUS-001 a CUS-016,
los diagramas de actividad/flujo y los requerimientos RF1–RF6 / RNF1–RNF6 del proyecto.

## Cómo abrirla
- **VS Code:** instala la extensión *Live Server*, clic derecho en `index.html` → *Open with Live Server*.
- **Con Node.js:** `npx serve` en esta carpeta.
- **Con Python:** `python -m http.server 8000` (o `py -m http.server 8000` en Windows).

La conexión con Supabase se explica en `GUIA_SUPABASE.md`.

## Despliegue con Docker / Render
`docker build -t certus-legajo . && docker run -p 8080:80 certus-legajo`
En Render: New → Web Service → este repositorio → Runtime **Docker**.

## Seguridad aplicada
**Acceso y sesión**
- Solo cuentas `@certus.edu.pe` con rol asignado y acceso habilitado; el dominio se valida en el navegador **y** en la base de datos (trigger sobre `auth.users`).
- El rol sale siempre de la base de datos, no del navegador. La app lo revalida cada 5 minutos y al volver a la pestaña.
- Cierre automático por 15 minutos de inactividad (aviso al minuto 14). Al cerrar sesión se borran los datos de sesión.

**Control de permisos (RBAC)**
- Menús y rutas por rol, y políticas RLS en PostgreSQL por tabla: aunque alguien manipule la web, la base de datos rechaza lo que su rol no permite.
- El docente solo puede cambiar teléfono, dirección y fecha de nacimiento (lo refuerza un trigger en la base de datos).

**Datos y archivos**
- Todo texto mostrado se escapa (anti-XSS); solo se envían columnas conocidas; límites de longitud en campos.
- Archivos: solo PDF, Word, JPG y PNG, máx. 5 MB, nombre saneado, bucket privado y descargas con URL firmada de 60 s.

**Navegador y servidor**
- Content-Security-Policy, anti-clickjacking, `nosniff`, Referrer-Policy y Permissions-Policy (en las páginas y en `nginx.conf`). HSTS en el servidor.
- nginx oculta su versión y no sirve `sql/`, `Dockerfile` ni archivos ocultos.

**Pendiente recomendado para producción**
- Fijar integridad (SRI) de las librerías externas. Genera el hash y añádelo como `integrity="sha384-..." crossorigin="anonymous"` en los `<script>` de `index.html` y `app.html`:
  `curl -s URL | openssl dgst -sha384 -binary | openssl base64 -A`
  (o descarga ambas librerías a `js/vendor/` y cámbialas a rutas locales).
- Servir siempre por HTTPS y activar la verificación en dos pasos en las cuentas administradoras de Google.

## Estructura
- `index.html` acceso · `app.html` aplicación · `css/styles.css`
- `js/api.js` datos y autenticación · `js/views.js` pantallas · `js/app.js` router, permisos y sesión · `js/ui.js` utilidades
- `sql/schema.sql` base de datos y políticas · `nginx.conf` + `Dockerfile` despliegue
