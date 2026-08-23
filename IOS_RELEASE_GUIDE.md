# Guía de Publicación iOS — La Cajita TV (sin Mac propia)

Guía completa para llevar `ios/LaCajitaTV/` (código Swift/SwiftUI ya escrito, migrado desde el wrapper Capacitor) hasta el App Store, **sin tener una computadora con macOS**. El equivalente de esta guía para Android es [BUILD_RELEASE.md](./BUILD_RELEASE.md) / [UPDATE_PLAYSTORE.md](./UPDATE_PLAYSTORE.md).

## 0. Diagnóstico del punto de partida

Hoy `ios/` contiene únicamente código fuente Swift:

```
ios/LaCajitaTV/
├── App/LaCajitaTVApp.swift
├── Core/{Network,NetworkMonitor,Storage}/*.swift
├── Models/MediaModels.swift
├── ViewModels/ContentViewModel.swift
├── Views/{Components,Player}/*.swift, MainView.swift
└── Info.plist
```

**Falta todo lo que normalmente crea Xcode al arrancar un proyecto**, y que no se puede improvisar a mano de forma confiable:

- ❌ `LaCajitaTV.xcodeproj` / `.xcworkspace` (el proyecto de Xcode en sí)
- ❌ `Assets.xcassets` (ícono de la app, colores)
- ❌ `PrivacyInfo.xcprivacy` (manifiesto de privacidad — **obligatorio desde 2024** porque `FavoritesStore` usa `UserDefaults`, una "Required Reason API"; Apple rechaza/advierte builds sin esta declaración)
- ❌ Entitlements (no se necesitan capacidades especiales por ahora: no hay push notifications, iCloud, etc. — solo `UIBackgroundModes: audio`, que se declara en el `Info.plist` y no requiere entitlement aparte)
- ❌ Configuración de firma (Signing & Capabilities: Team, Bundle ID, provisioning profile)

**El obstáculo real de fondo:** generar/editar un `.xcodeproj` de forma confiable requiere Xcode, que solo corre en macOS. No existe un editor de proyecto de Xcode multiplataforma equivalente a lo que es Android Studio/Gradle para Android. Esta guía evita necesitar una Mac física propia usando **XcodeGen** (genera el `.xcodeproj` desde un archivo de texto plano, sin abrir Xcode) + **GitHub Actions con runners macOS** (compila, firma y sube a App Store Connect en la nube).

---

## 1. Las dos rutas posibles

| | Ruta A — 100% sin Mac (recomendada) | Ruta B — Mac rentada por horas |
|---|---|---|
| Cómo se crea el `.xcodeproj` | `XcodeGen` genera el proyecto desde `project.yml` (texto plano, se edita en Windows) | Abrís Xcode una vez en una Mac rentada (MacinCloud, MacStadium) y creás el proyecto con la GUI |
| Dónde se compila/firma/sube | GitHub Actions, runner `macos-14`, 100% automatizado por CI | La misma Mac rentada, manualmente, cada vez que quieras publicar |
| Costo recurrente | Gratis (GitHub Actions da minutos macOS gratis en repos privados limitados; si se agotan, ~US$0.08/min) | ~US$1/hora de Mac rentada, cada vez que publiques |
| Curva de aprendizaje | Más alta al inicio (armar el YAML y el workflow), pero después es `git push` y listo | Más baja al inicio (es la GUI de Xcode de siempre), pero repetitiva cada release |
| Recomendación | Preferible si vas a publicar actualizaciones seguido (como con Android) | Válida como plan B, o para el primer archivo si XcodeGen da problemas |

Esta guía desarrolla la **Ruta A**. La sección 8 resume la Ruta B por si la necesitás como respaldo.

---

## 2. Prerrequisitos de cuenta (independientes de tener o no Mac)

Esto se hace 100% desde el navegador, en cualquier sistema operativo:

1. **Apple Developer Program**: [developer.apple.com/programs](https://developer.apple.com/programs/enroll/) — US$99/año. Requiere Apple ID con 2FA activado. La aprobación puede tardar de minutos a 48 h.
2. **App Store Connect**: una vez aprobada la membresía, entrás a [appstoreconnect.apple.com](https://appstoreconnect.apple.com) y creás el registro de la app:
   - **Bundle ID**: registralo primero en *Certificates, Identifiers & Profiles → Identifiers* como `tv.lacajita.app` (mismo identificador que Android usa como `applicationId`, por consistencia de marca — no es obligatorio que coincidan, pero es buena práctica).
   - **Nueva app** en App Store Connect: nombre "LaCajitaTV", plataforma iOS, bundle ID el que registraste, SKU (interno, ej. `lacajitatv-ios`).
3. **App Store Connect API Key** (reemplaza usuario/contraseña para subir builds, y es lo que usará el CI): *App Store Connect → Users and Access → Integrations → App Store Connect API → Generate API Key*. Descargás un archivo `.p8` — **guardalo ya, Apple solo lo muestra una vez**. Anotá el `Key ID` y el `Issuer ID`.

---

## 3. Certificado de distribución y perfil de aprovisionamiento (sin Mac)

Tradicionalmente esto se hace con Keychain Access (solo macOS), pero se puede hacer 100% con `openssl` (disponible en Windows vía Git Bash, que ya usás en este proyecto):

### 3.1 Generar la solicitud de certificado (CSR)

```bash
openssl genrsa -out ios_distribution.key 2048
openssl req -new -key ios_distribution.key -out ios_distribution.csr \
  -subj "/emailAddress=TU_EMAIL_APPLE_ID, CN=LaCajita Distribution, C=US"
```

Guardá `ios_distribution.key` fuera del repo (es tu clave privada — equivalente al `.jks` de Android, si se pierde no podés reusar el mismo certificado).

### 3.2 Subir el CSR a Apple

En *Certificates, Identifiers & Profiles → Certificates → +* elegí **Apple Distribution**, subí `ios_distribution.csr`, descargá el `.cer` resultante.

### 3.3 Armar el `.p12` (certificado + clave privada, lo que pide el CI)

```bash
openssl x509 -in distribution.cer -inform DER -out distribution.pem -outform PEM
openssl pkcs12 -export -out ios_distribution.p12 \
  -inkey ios_distribution.key -in distribution.pem \
  -passout pass:UNA_CONTRASEÑA_SEGURA
```

### 3.4 Provisioning Profile

En *Profiles → +* → **App Store** → elegí el Bundle ID `tv.lacajita.app` → elegí el certificado de distribución recién creado → descargá el `.mobileprovision`.

Guardá `ios_distribution.p12` y el `.mobileprovision` — se suben como *secrets* de GitHub en el paso 5. **Nunca los comitees al repo** (mismo criterio que ya aplicamos con `keystore.properties`/`lacajita-key.jks` en Android — agregalos a `.gitignore` si los ponés en la carpeta del proyecto).

---

## 4. Generar el proyecto Xcode con XcodeGen (sin abrir Xcode)

`XcodeGen` lee un `project.yml` en texto plano y genera el `.xcodeproj`. El **generado en sí solo corre en macOS** (usa librerías internas de Xcode), pero **vos escribís y versionás el `project.yml` en Windows sin problema** — el paso de generación queda delegado al runner de CI (sección 5).

Crear `ios/project.yml`:

```yaml
name: LaCajitaTV
options:
  bundleIdPrefix: tv.lacajita
  deploymentTarget:
    iOS: "16.0"
settings:
  MARKETING_VERSION: "6"
  CURRENT_PROJECT_VERSION: "411"
targets:
  LaCajitaTV:
    type: application
    platform: iOS
    sources:
      - path: LaCajitaTV
        excludes:
          - "Info.plist"
    info:
      path: LaCajitaTV/Info.plist
      properties:
        CFBundleDisplayName: LaCajitaTV
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: tv.lacajita.app
        PRODUCT_NAME: LaCajitaTV
        SWIFT_VERSION: "5.0"
        TARGETED_DEVICE_FAMILY: "1,2"   # iPhone + iPad
        CODE_SIGN_STYLE: Manual
        DEVELOPMENT_TEAM: TU_TEAM_ID    # Membership → Team ID en developer.apple.com
        PROVISIONING_PROFILE_SPECIFIER: "LaCajitaTV App Store"
        CODE_SIGN_IDENTITY: "Apple Distribution"
    entitlements:
      path: LaCajitaTV/LaCajitaTV.entitlements
      properties: {}
schemes:
  LaCajitaTV:
    build:
      targets:
        LaCajitaTV: all
    archive:
      config: Release
```

> **Nota sobre `MARKETING_VERSION`/`CURRENT_PROJECT_VERSION`**: son el equivalente iOS de `versionName`/`versionCode` en Android. Igual que en Play Store, App Store Connect exige que `CURRENT_PROJECT_VERSION` (build number) sea mayor al de cualquier build ya subido — **llevá la cuenta manualmente en App Store Connect antes de cada subida**, para no repetir el problema que tuvimos con Play Store.

También hace falta un `.entitlements` mínimo (vacío, salvo que agreguen capacidades luego):

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict/>
</plist>
```
→ guardar como `ios/LaCajitaTV/LaCajitaTV.entitlements`.

### 4.1 Ícono de la app y Privacy Manifest (obligatorios, faltan hoy)

- **`Assets.xcassets/AppIcon.appiconset`**: necesitás el ícono en varios tamaños. Se puede generar desde Windows con cualquier generador online de app icons de iOS a partir de un PNG 1024×1024 (ej. [appicon.co](https://www.appicon.co/)), sin necesitar Xcode. El resultado (carpeta `AppIcon.appiconset` con los PNGs + `Contents.json`) se copia directo a `ios/LaCajitaTV/Assets.xcassets/`.
- **`PrivacyInfo.xcprivacy`**: como `FavoritesStore` usa `UserDefaults`, hace falta declararlo. Crear `ios/LaCajitaTV/PrivacyInfo.xcprivacy`:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>NSPrivacyTracking</key>
    <false/>
    <key>NSPrivacyTrackingDomains</key>
    <array/>
    <key>NSPrivacyCollectedDataTypes</key>
    <array/>
    <key>NSPrivacyAccessedAPITypes</key>
    <array>
        <dict>
            <key>NSPrivacyAccessedAPIType</key>
            <string>NSPrivacyAccessedAPICategoryUserDefaults</string>
            <key>NSPrivacyAccessedAPITypeReasons</key>
            <array>
                <string>CA92.1</string>
            </array>
        </dict>
    </array>
</dict>
</plist>
```

(`CA92.1` = "acceso para leer/escribir datos de la propia app" — el motivo correcto para el uso que hace `FavoritesStore` de favoritos locales, no trackea al usuario.)

---

## 5. Pipeline en GitHub Actions (compila, firma y sube sin Mac local)

Crear `.github/workflows/ios-release.yml`:

```yaml
name: iOS Release

on:
  workflow_dispatch:   # lo disparás manualmente desde GitHub cuando quieras publicar

jobs:
  build:
    runs-on: macos-14
    steps:
      - uses: actions/checkout@v4

      - name: Instalar XcodeGen
        run: brew install xcodegen

      - name: Generar el proyecto Xcode
        run: cd ios && xcodegen generate

      - name: Importar certificado y perfil
        env:
          P12_BASE64: ${{ secrets.IOS_P12_BASE64 }}
          P12_PASSWORD: ${{ secrets.IOS_P12_PASSWORD }}
          PROFILE_BASE64: ${{ secrets.IOS_PROVISIONING_PROFILE_BASE64 }}
        run: |
          KEYCHAIN_PATH=$RUNNER_TEMP/app-signing.keychain-db
          security create-keychain -p "" "$KEYCHAIN_PATH"
          security set-keychain-settings -lut 21600 "$KEYCHAIN_PATH"
          security unlock-keychain -p "" "$KEYCHAIN_PATH"

          echo "$P12_BASE64" | base64 --decode > $RUNNER_TEMP/cert.p12
          security import $RUNNER_TEMP/cert.p12 -k "$KEYCHAIN_PATH" -P "$P12_PASSWORD" -T /usr/bin/codesign
          security set-key-partition-list -S apple-tool:,apple:,codesign: -s -k "" "$KEYCHAIN_PATH"
          security list-keychain -d user -s "$KEYCHAIN_PATH" $(security list-keychains -d user | tr -d '"')

          mkdir -p ~/Library/MobileDevice/Provisioning\ Profiles
          echo "$PROFILE_BASE64" | base64 --decode > ~/Library/MobileDevice/Provisioning\ Profiles/profile.mobileprovision

      - name: Archivar
        run: |
          cd ios
          xcodebuild -project LaCajitaTV.xcodeproj -scheme LaCajitaTV \
            -configuration Release -archivePath build/LaCajitaTV.xcarchive \
            archive

      - name: Exportar .ipa
        run: |
          cd ios
          cat > ExportOptions.plist <<EOF
          <?xml version="1.0" encoding="UTF-8"?>
          <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
          <plist version="1.0">
          <dict>
              <key>method</key><string>app-store-connect</string>
              <key>teamID</key><string>TU_TEAM_ID</string>
              <key>signingStyle</key><string>manual</string>
          </dict>
          </plist>
          EOF
          xcodebuild -exportArchive -archivePath build/LaCajitaTV.xcarchive \
            -exportPath build/export -exportOptionsPlist ExportOptions.plist

      - name: Subir a App Store Connect
        env:
          API_KEY_BASE64: ${{ secrets.ASC_API_KEY_BASE64 }}
          API_KEY_ID: ${{ secrets.ASC_API_KEY_ID }}
          API_ISSUER_ID: ${{ secrets.ASC_API_ISSUER_ID }}
        run: |
          mkdir -p ~/private_keys
          echo "$API_KEY_BASE64" | base64 --decode > ~/private_keys/AuthKey_$API_KEY_ID.p8
          xcrun altool --upload-app -f ios/build/export/LaCajitaTV.ipa \
            -t ios --apiKey "$API_KEY_ID" --apiIssuer "$API_ISSUER_ID"
```

### 5.1 Secrets a configurar en GitHub (`Settings → Secrets and variables → Actions`)

| Secret | Contenido |
|---|---|
| `IOS_P12_BASE64` | `base64 -w0 ios_distribution.p12` (Git Bash: `openssl base64 -A -in ios_distribution.p12`) |
| `IOS_P12_PASSWORD` | la contraseña que pusiste en el paso 3.3 |
| `IOS_PROVISIONING_PROFILE_BASE64` | `base64` del `.mobileprovision` descargado en el paso 3.4 |
| `ASC_API_KEY_BASE64` | `base64` del archivo `.p8` del paso 2 |
| `ASC_API_KEY_ID` | Key ID de App Store Connect |
| `ASC_API_ISSUER_ID` | Issuer ID de App Store Connect |

Para generar los `base64` desde Git Bash (mismo entorno que ya usás para este proyecto):

```bash
openssl base64 -A -in ios_distribution.p12 -out p12.b64 && cat p12.b64
```

---

## 6. Probar la app sin tener un iPhone/iPad propio

Si tampoco tenés un dispositivo iOS: **TestFlight** solo necesita que alguien (vos con un iPhone prestado, un beta tester, o tu propio dispositivo si lo conseguís más adelante) instale la app de TestFlight y acepte la invitación — no hace falta Mac para eso. Sí es **muy recomendable probar al menos una vez en un dispositivo real** antes de enviar a revisión de Apple, dado que hay comportamiento (AVPlayer, background audio, orientación) que el simulador no reproduce fielmente. Si no tenés forma de conseguir un iPhone prestado, considerá el plan de Mac rentada (sección 8) que suele incluir simuladores, aunque el simulador de Xcode **no reproduce audio en background ni PiP de forma confiable** — para esas áreas específicas sí conviene un dispositivo físico.

---

## 7. Checklist de orden de ejecución

```
CUENTA (una sola vez)
☐ Apple Developer Program activo (US$99/año)
☐ Bundle ID tv.lacajita.app registrado
☐ App creada en App Store Connect
☐ App Store Connect API Key generada (.p8 guardado)

FIRMA (una sola vez, o cuando expire el certificado)
☐ CSR generado con openssl
☐ Certificado de distribución descargado y convertido a .p12
☐ Provisioning profile "App Store" descargado

PROYECTO (una sola vez, se versiona en git)
☐ ios/project.yml creado
☐ LaCajitaTV.entitlements creado
☐ Assets.xcassets/AppIcon.appiconset con ícono 1024×1024 y variantes
☐ PrivacyInfo.xcprivacy creado (UserDefaults declarado)
☐ .github/workflows/ios-release.yml creado
☐ Secrets cargados en GitHub

CADA RELEASE (repetible)
☐ CURRENT_PROJECT_VERSION (build number) incrementado en project.yml — igual que versionCode en Android, nunca puede repetirse ni bajar
☐ MARKETING_VERSION actualizado si corresponde
☐ Ejecutar el workflow (Actions → iOS Release → Run workflow)
☐ Verificar en App Store Connect que el build llegó (tarda ~10-30 min en procesarse)
☐ Enviar a TestFlight / probar en dispositivo real
☐ Completar metadata de la ficha (capturas de pantalla, descripción, política de privacidad — un link público, obligatorio) y enviar a revisión
```

---

## 8. Plan B — Mac rentada (si XcodeGen/CI da demasiada fricción)

Si en algún punto preferís simplemente abrir Xcode con GUI:

1. Contratar una sesión en **MacinCloud** (plan "Pay-As-You-Go", ~US$1/hora) o **MacStadium**.
2. Conectarte por RDP/VNC, instalar Xcode desde el App Store de macOS (puede tardar bastante la primera vez, dejarlo bajando).
3. Crear un proyecto nuevo *App* en Xcode, arrastrar dentro toda la carpeta `LaCajitaTV/` con "Create groups" y "Copy items if needed", agregar el ícono y el Privacy Manifest desde la GUI (*File → New → File → App Icon* / *App Privacy File*).
4. Configurar *Signing & Capabilities* con tu cuenta de Apple Developer logueada (Xcode puede generar el certificado y perfil automáticamente con "Automatically manage signing", más simple que el proceso manual de la sección 3).
5. *Product → Archive*, luego *Distribute App → App Store Connect*.
6. **Antes de cerrar la sesión de la Mac rentada**, hacer commit y push del `.xcodeproj` generado al repo — así las próximas veces podés usar la Ruta A (CI) con el proyecto ya creado, sin volver a pagar por la Mac.

---

**Relacionado**: [BUILD_RELEASE.md](./BUILD_RELEASE.md) · [UPDATE_PLAYSTORE.md](./UPDATE_PLAYSTORE.md) · [SECURITY_QA_REVIEW.md](./SECURITY_QA_REVIEW.md)
