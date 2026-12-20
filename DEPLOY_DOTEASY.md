# Guía de Despliegue en Doteasy — LaCajitaTV (Portal Web)

Este documento detalla los pasos para compilar la nueva versión del portal web **LaCajitaTV** y publicarla en **Doteasy**, sustituyendo de forma segura el portal actual con respaldo previo y plan de reversión (*rollback*).

---

## 1. Requisitos previos y preparación local

El proyecto utiliza **React + Vite** y genera un sitio estático puro en la carpeta `dist/`, listo para alojarse en el servidor web de Doteasy (Apache / LiteSpeed en cPanel) sin requerir Node.js en el servidor.

1. Verifica que el archivo `.env` en la raíz del proyecto tenga los valores de producción correctos:
   ```env
   VITE_APP_ID=141
   VITE_API_BASE=https://tvappbuilder.com/API/V1/embed
   VITE_API_VERSION=1.0.0
   VITE_API_TIMEOUT=10000
   ```
2. Abre una terminal en la carpeta del proyecto (`c:\Users\jconc\Desktop\prueba4_web`) y ejecuta las pruebas y la compilación de producción:
   ```powershell
   npm install
   npm test -- --run
   npm run build
   ```
3. Verifica que se haya generado la carpeta `dist/` con la siguiente estructura principal:
   - `dist/index.html`
   - `dist/assets/` *(JS, CSS e imágenes con hash de versión)*
   - `dist/icon-48.png`, `dist/icon-96.png`, `dist/icon-192.png`
   - `dist/manifest.webmanifest`
   - `dist/social-preview.png`

> **Tip para subir rápido:** Selecciona **todo el contenido dentro de `dist/`** (no la carpeta `dist` en sí, sino los archivos y carpetas que están adentro) y comprímelo en un archivo llamado `portal-lacajita.zip`.
> En PowerShell puedes crearlo directamente con:
> ```powershell
> Compress-Archive -Path .\dist\* -DestinationPath .\portal-lacajita.zip -Force
> ```

---

## 2. Respaldo (Backup) del portal actual en Doteasy

Antes de borrar o reemplazar cualquier archivo, realiza un respaldo completo del sitio en producción:

1. Inicia sesión en **Doteasy Member Zone** (`https://member.doteasy.com/`).
2. Entra a tu panel de hosting (**cPanel / Web Hosting Control Panel**) y abre **File Manager (Administrador de Archivos)**.
   - *Activa en Settings (arriba a la derecha) la opción **"Show Hidden Files (dotfiles)"** para ver archivos ocultos como `.htaccess`.*
3. Navega a la carpeta raíz de tu dominio: normalmente es **`/public_html`** (o la carpeta asignada al dominio si es un dominio adicional).
4. Selecciona todos los archivos actuales dentro de `public_html`, haz clic en **Compress (Comprimir)** → elige **Zip Archive** y nómbralo:
   `backup-portal-anterior-YYYY-MM-DD.zip`
5. **Descarga** ese archivo `.zip` a tu computadora como copia de seguridad local y **muévelo** fuera de `public_html` (por ejemplo, a la carpeta raíz de tu cuenta `/home/tu_usuario/`) para que no quede accesible públicamente desde internet.

---

## 3. Limpieza del portal anterior en `public_html`

Para evitar que archivos antiguos interfieran con la nueva versión:

1. Dentro de `/public_html`, identifica carpetas del sistema o servicios que **NO debes borrar**:
   - `.well-known/` *(usada para validación de certificados SSL)*
   - `cgi-bin/` *(carpeta estándar de cPanel)*
   - Cualquier subcarpeta ajena al portal web (por ejemplo, si alojas una API o subdominio en una subcarpeta específica).
2. **Elimina** todos los demás archivos del portal antiguo (`index.php`, `index.html`, carpetas `css/`, `js/`, `images/`, `.htaccess` viejo, etc.).
   - **Importante:** Asegúrate especialmente de que **no quede ningún `index.php` antiguo** en `/public_html`, ya que los servidores de Doteasy suelen priorizar `index.php` sobre `index.html` y seguirían mostrando el sitio anterior.

---

## 4. Publicación de la nueva versión

### Opción A: Mediante el Administrador de Archivos de cPanel (Recomendada)

1. En **File Manager**, dentro de `/public_html`, haz clic en **Upload (Cargar)** y sube el archivo `portal-lacajita.zip` generado en el Paso 1.
2. Vuelve a `/public_html`, haz clic derecho sobre `portal-lacajita.zip` y selecciona **Extract (Extraer)** en `/public_html`.
3. Confirma que `index.html` y la carpeta `assets/` hayan quedado directamente en `/public_html/index.html` y `/public_html/assets/` (y **no** dentro de `/public_html/dist/`).
4. **Elimina** el archivo `portal-lacajita.zip` del servidor una vez extraído.

### Opción B: Mediante FTP / SFTP (FileZilla o WinSCP)

1. En cPanel → **FTP Accounts**, obtén el servidor (`ftp.tudominio.com`), usuario, contraseña y puerto (`21` para FTPS explícito o `22` para SFTP).
2. Conéctate con FileZilla o WinSCP y abre la carpeta remota `/public_html`.
3. Sube todo el contenido interior de `c:\Users\jconc\Desktop\prueba4_web\dist\` directamente dentro de `/public_html`.

---

## 5. Configuración de `.htaccess` (HTTPS, Caché y Seguridad)

En `/public_html`, crea o edita el archivo **`.htaccess`** y coloca la siguiente configuración optimizada para el hosting Apache/LiteSpeed de Doteasy:

```apache
# 1. Forzar conexión segura HTTPS
<IfModule mod_rewrite.c>
  RewriteEngine On

  RewriteCond %{HTTPS} !=on
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]

  # 2. Enlaces compartidos dinámicos con miniatura Open Graph (para contenidos nuevos)
  RewriteBase /
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteRule ^s/(series|ch|content)-([a-zA-Z0-9_-]+)\.html$ /og-preview.php?kind=$1&id=$2 [QSA,L]

  # 3. Soporte SPA (redirigir rutas virtuales a index.html si no son archivos reales)
  RewriteRule ^index\.html$ - [L]
  RewriteCond %{REQUEST_FILENAME} !-f
  RewriteCond %{REQUEST_FILENAME} !-d
  RewriteRule . /index.html [L]
</IfModule>

# 3. Priorizar index.html
DirectoryIndex index.html

# 4. Cabeceras de seguridad HTTP
<IfModule mod_headers.c>
  Header always set X-Content-Type-Options "nosniff"
  Header always set X-Frame-Options "SAMEORIGIN"
  Header always set Referrer-Policy "strict-origin-when-cross-origin"

  # No cachear index.html para que futuras actualizaciones se reflejen de inmediato
  <FilesMatch "^index\.html$">
    Header set Cache-Control "no-cache, no-store, must-revalidate"
    Header set Pragma "no-cache"
    Header set Expires "0"
  </FilesMatch>

  # Cachear por 1 año los bundles estáticos con hash en /assets/
  <FilesMatch "\.(js|css|png|jpg|jpeg|webp|svg|woff2)$">
    Header set Cache-Control "public, max-age=31536000, immutable"
  </FilesMatch>
</IfModule>
```

> **Nota sobre iconos en la raíz:** Si en el futuro reemplazas `icon-48.png`, `icon-96.png`, `icon-192.png` o `social-preview.png` manteniendo el mismo nombre, cambia temporalmente su versión o recarga con `Ctrl + F5`.

---

## 6. Lista de verificación post-despliegue (QA en vivo)

Una vez subidos los archivos, abre una **ventana de incógnito** en tu navegador e ingresa a tu dominio para validar:

- [ ] **Candado SSL activo:** El dominio carga automáticamente con `https://` sin advertencias de contenido mixto.
- [ ] **Identidad visual:** Se muestran correctamente el isotipo redondeado en el encabezado, el favicon en la pestaña del navegador y la nueva paleta morada con degradados.
- [ ] **Modo Claro / Oscuro:** El botón de cambio de tema alterna correctamente entre ambos modos y conserva la preferencia al recargar.
- [ ] **Live TV:** El canal en vivo reproduce el stream HLS (`.m3u8`) en el reproductor principal.
- [ ] **Series y Episodios:** El menú desplegable de *Series* filtra categorías, carga los capítulos y reproduce el episodio seleccionado.
- [ ] **Anuncios Pre-roll VAST:** Al abrir un contenido de una categoría con anuncio VAST configurado, se reproduce el anuncio con cuenta regresiva / botón *Saltar anuncio* y luego inicia el contenido (o pasa directo al contenido si el anuncio falla).
- [ ] **Caché limpia:** Recarga con `Ctrl + F5` en tu navegador habitual para confirmar que no quede en caché el portal antiguo.

---

## 7. Plan de reversión rápida (Rollback)

Si necesitas restaurar el portal anterior de inmediato:

1. Entra al **File Manager** de cPanel → `/public_html`.
2. Elimina los archivos recién subidos (`index.html`, `assets/`, `icon-*.png`, `manifest.webmanifest`, `social-preview.png`, `.htaccess`).
3. Mueve de regreso `backup-portal-anterior-YYYY-MM-DD.zip` a `/public_html`, haz clic derecho → **Extract (Extraer)** y luego borra el `.zip`.
4. El portal anterior quedará operativo nuevamente en menos de 1 minuto.

---

## Anexo: Alternativa si Doteasy solo gestiona el Dominio (DNS) y deseas alojar en GitHub Pages

Si en Doteasy únicamente tienes registrado el dominio (sin plan de Web Hosting) y prefieres que el sitio se actualice automáticamente desde GitHub Pages con cada `git push`:

1. En **Doteasy Member Zone** → **Domain Management** → **DNS Management** de tu dominio:
   - Para el dominio raíz (`@`), crea 4 registros tipo **`A`** apuntando a las IPs oficiales de GitHub Pages:
     - `185.199.108.153`
     - `185.199.109.153`
     - `185.199.110.153`
     - `185.199.111.153`
   - Para el subdominio `www`, crea un registro **`CNAME`** que apunte a `jlconcepcion.github.io`.
2. Agrega un archivo llamado `CNAME` (sin extensión) dentro de la carpeta `public/` de este proyecto con tu dominio (ejemplo: `www.tudominio.com`) para que Vite lo incluya siempre en `dist/CNAME`.
3. En GitHub → `Settings` → `Pages` → **Custom domain**, escribe tu dominio, guarda y activa **Enforce HTTPS** cuando termine la propagación DNS.
