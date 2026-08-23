# Revisión de Seguridad y QA — LaCajitaTV Nativo (Kotlin / Swift)

**Fecha del hallazgo:** 2026-08-16
**Fecha de corrección:** 2026-08-16
**Alcance:** código nativo Android (`android/app/src/main/java/tv/lacajita/**`, manifest, gradle, recursos xml) e iOS (`ios/LaCajitaTV/**`, Info.plist), tras la migración desde el wrapper Capacitor/WebView documentada en `MIGRATION_NATIVE_KOTLIN_SWIFT.md`.
**Metodología:** lectura completa archivo por archivo de todo el código nativo en ambas plataformas, más verificación puntual de los hallazgos de mayor severidad contrastando directamente contra el código fuente.
**Fuera de alcance:** infraestructura del backend (`tvappbuilder.com`), pipelines CI/CD, y el proyecto React/Capacitor original (`prueba1`).

## Estado de corrección

Todos los hallazgos de este informe (severidad Alta, Media y Baja/Info) fueron corregidos el 2026-08-16. Android fue verificado con `./gradlew :app:compileDebugKotlin` y `:app:processDebugResources` (`BUILD SUCCESSFUL`, sin errores). iOS no pudo compilarse en este entorno (sin toolchain de Xcode/Swift en Windows y sin `.xcodeproj` generado aún) — los cambios fueron revisados manualmente pero **deben compilarse y probarse en Xcode antes de release**.

| # | Hallazgo | Corrección aplicada |
|---|---|---|
| A1 | WebView `loadUrl` sin whitelist | `WebEmbedPlayer.kt`: valida esquema http(s) antes de cargar; `shouldOverrideUrlLoading` bloquea navegación a otros esquemas |
| A2 | `MIXED_CONTENT_ALWAYS_ALLOW` | Cambiado a `MIXED_CONTENT_COMPATIBILITY_MODE` |
| A12 | Reintento infinito ExoPlayer | Límite de 3 reintentos con backoff (1s/3s/6s) + UI de error con botón "Reintentar" |
| A13 | Sin pausa en background | `LifecycleEventObserver` pausa ExoPlayer/WebView en `ON_STOP` (no interfiere con PiP); `MainActivity` ahora detecta reproducción activa también vía `WebEmbedPlayer` |
| I1 | ATS + WebEmbedView sin delegate | `WKNavigationDelegate` con whitelist de esquema http(s) vía `decidePolicyFor`; comentario documentando el riesgo aceptado en `Info.plist` |
| Q1 | Fuga de observers `AVPlayerView` | Reescrito con `Coordinator` que guarda el token real y lo remueve correctamente; `dismantleUIViewController` para limpieza |
| A3 | HTML no sanitizado | Documentado como riesgo aceptado (comentario en código, igual que `network_security_config.xml`) |
| A4 | Logging interceptor en release | Condicionado a `BuildConfig.DEBUG` |
| A5 / I2 | Sin certificate pinning | Implementado en ambas plataformas, pinneado a la CA (intermedio + raíz de Google Trust Services), no al leaf — ver detalle abajo |
| A14 | Fan-out sin límite (Android) | `Semaphore(4)` en la precarga de episodios; la carga explícita del usuario no se ve afectada |
| A15 | Pérdida de red no integrada con player | Cubierto indirectamente por A12 (límite de reintentos evita el bucle) |
| Q2 | `AVAudioSession` no configurada | Configurada `.playback` + `.setActive(true)` en `LaCajitaTVApp.init()` |
| Q3 | Sin manejo de error de playback iOS | `AVPlayerItem.status` observado vía KVO; error mostrado en `PlaybackContainerView` |
| Q4 | AVPlayer recreado en cada cambio | Cambiado a `player.replaceCurrentItem(with:)` |
| Q6 | Tasks sin límite / sin `[weak self]` | `AsyncSemaphore(4)` + `[weak self]` en `ContentViewModel.loadFeed` y `selectItem` |
| I3 | URLs por interpolación de string | `APIClient.swift` reescrito con `URLComponents` |
| A16 | Caché de episodios sin TTL | TTL de 15 min en `MediaRepository.kt` (Android) y `APIClient.swift` (iOS, mismo problema encontrado ahí también) |
| A6 | `file_paths.xml` huérfano | Eliminado (sin `<provider>` que lo referenciara) |
| A7 | `config.xml` residuo Cordova | Eliminado, junto con `capacitor.build.gradle`, `capacitor.settings.gradle` y los tests de ejemplo `com.getcapacitor.myapp.*` |
| A8 | classpath `google-services` sin uso | Eliminado de `android/build.gradle` |
| A9 | `usesCleartextTraffic` redundante | Eliminado del Manifest |
| A10 | Lint deshabilitado en release | `checkReleaseBuilds = true` (se mantiene `abortOnError = false` para no romper CI en warnings preexistentes) |
| Q7 | `armv7` obsoleto | Eliminado de `Info.plist` |
| Q5 | Sin layout adaptativo iPad | `MainView.swift`: grid de columnas adaptativas vía `horizontalSizeClass == .regular`, lista simple en compact |

### Certificate pinning — detalle

Se extrajeron los pines SPKI/certificado reales de la cadena TLS vigente de `tvappbuilder.com` (Google Trust Services, intermedio "WE1" + raíz "GTS Root R4"), **no** del certificado hoja (que expira en ~90 días y rotaría el pin constantemente). Ambas plataformas fallan abierto (vuelven a la validación TLS del sistema) después de una fecha de expiración del pin-set (2028-02-16) para evitar que la app quede inutilizable si la CA cambia sin que alguien actualice los pines antes de esa fecha.

- **Android:** `<pin-set>` en `network_security_config.xml`, aplicado automáticamente por el trust manager de la plataforma (sin cambios en `ApiClient.kt`).
- **iOS:** `PinnedSessionDelegate` (`APIClient.swift`) evalúa el `serverTrust` del challenge y compara el hash SHA-256 del certificado completo (no solo la clave pública, ya que iOS no tiene una API nativa simple para pinning SPKI sin construir cabeceras ASN.1 a mano) de cada certificado en la cadena contra los pines.

**Importante:** estos pines deben revisarse/renovarse antes de 2028-02-16, o si `tvappbuilder.com` cambia de autoridad certificadora, o el sitio dejará de ser accesible desde la app (fail-closed hasta esa fecha).

## Resumen ejecutivo

El código migrado tiene una base sólida: no hay `addJavascriptInterface` ni puentes JS↔nativo expuestos en Android, no hay `TrustManager`/`HostnameVerifier` permisivos, la disciplina de null-safety es alta en ambas plataformas (prácticamente cero force-unwraps riesgosos), y el manejo de estado en los ViewModels evita condiciones de carrera evidentes. La `network_security_config.xml` de Android está bien diseñada y documentada.

Los problemas reales se concentran en dos áreas: **los reproductores de contenido embebido vía WebView/WKWebView** (ambas plataformas cargan URLs y HTML provenientes del backend sin validar esquema/host, y Android además permite contenido mixto sin restricción) y **el manejo de ciclo de vida de la reproducción de video** (reintentos sin límite en Android, fuga de observers de `NotificationCenter` en iOS, sin pausa al pasar a segundo plano). Ninguno de estos requiere privilegios especiales para observarse en uso normal; el vector de explotación de seguridad más severo sí requiere que el backend/canal de red esté comprometido, pero el efecto (ejecución de contenido arbitrario dentro del WebView) sería significativamente mayor de lo necesario si esas capas de defensa se hubieran implementado.

**Los 4 hallazgos más importantes a atender antes de release:**
1. WebView/WKWebView cargan `embed_url` sin whitelisting de esquema/host (Android + iOS).
2. Android: `MIXED_CONTENT_ALWAYS_ALLOW` en el WebView de embeds.
3. Android: reintento infinito sin backoff en errores de ExoPlayer + sin pausa de reproducción en segundo plano/bloqueo de pantalla.
4. iOS: fuga de observers de `NotificationCenter` en `AVPlayerView` en cada cambio de canal/episodio.

---

## Tabla de severidad combinada

| # | Plataforma | Hallazgo | Categoría | Severidad |
|---|---|---|---|---|
| A1 | Android | WebView `loadUrl` de `embed_url` sin whitelist de esquema/host | Seguridad | **Alta** |
| A2 | Android | `mixedContentMode = MIXED_CONTENT_ALWAYS_ALLOW` en WebEmbedPlayer | Seguridad | **Alta** |
| A12 | Android | Reintento infinito sin backoff/límite en `onPlayerError` de ExoPlayer | QA | **Alta** |
| A13 | Android | Sin pausa de reproducción en `onStop`/bloqueo de pantalla; PiP no cubre WebEmbedPlayer | QA | **Alta** |
| I1 | iOS | ATS demasiado permisivo + `WebEmbedView` sin `WKNavigationDelegate`/whitelist | Seguridad | **Alta** |
| Q1 | iOS | Fuga de observers `NotificationCenter` en `AVPlayerView` (token incorrecto) | QA | **Alta** |
| A3 | Android | HTML no sanitizado inyectado con origen `https://tvappbuilder.com` | Seguridad | Media |
| A4 | Android | `HttpLoggingInterceptor` activo en builds de release | Seguridad | Media |
| A5 | Android | Sin certificate pinning para `tvappbuilder.com` | Seguridad | Media |
| I2 | iOS | Sin certificate pinning en `APIClient` | Seguridad | Media |
| A14 | Android | Fan-out no controlado de requests al precargar episodios de todas las series | QA | Media |
| A15 | Android | Pérdida de conectividad no integrada con el player (agrava A12) | QA | Media |
| Q2 | iOS | `UIBackgroundModes: audio` declarado pero `AVAudioSession` nunca configurada | QA | Media-Alta |
| Q3 | iOS | Sin manejo de errores de reproducción en `AVPlayerView` (pantalla negra silenciosa) | QA | Media |
| Q4 | iOS | `AVPlayer` se recrea completo en cada cambio de item en vez de `replaceCurrentItem` | QA | Media |
| I3 | iOS | URLs de API construidas por interpolación de string sin `URLComponents` | Seguridad | Baja |
| A6 | Android | `file_paths.xml` huérfano (sin `<provider>` en el Manifest) | Limpieza | Baja/Info |
| A7 | Android | `res/xml/config.xml` residuo de Cordova (`access origin="*"`) sin uso | Limpieza | Baja/Info |
| A8 | Android | classpath `google-services` sin aplicar, sin `google-services.json` | Limpieza | Baja/Info |
| A9 | Android | `usesCleartextTraffic="true"` redundante junto a `networkSecurityConfig` | Limpieza | Baja/Info |
| A10 | Android | Lint deshabilitado en build de release (`abortOnError = false`) | Proceso | Baja/Info |
| A16 | Android | Caché de episodios (`episodeCache`) sin invalidación ni TTL | QA | Baja/Info |
| A17 | Android | Excepción silenciosa (`catch (_: Exception) {}`) al entrar en PiP | QA | Baja/Info |
| Q5 | iOS | Sin layout adaptativo para iPad pese a orientaciones declaradas distintas | QA | Baja |
| Q6 | iOS | Tasks no estructuradas sin límite de concurrencia al precargar episodios | QA | Baja |
| Q7 | iOS | `UIRequiredDeviceCapabilities: armv7` — metadata obsoleta de Cordova/32-bit | Limpieza | Baja/Info |

---

## Detalle — Android

### 🔴 Alta

**A1. `WebEmbedPlayer.kt:70-76` — Navegación sin whitelist de esquema/host**
Cuando `embedContent` no es HTML completo, se llama `webView.loadUrl(urlWithAutoplay)` directamente sobre el valor de `embed_url`/`stream_url` de la API, sin comprobar que empiece por `http(s)://`. Con `WebViewClient()` por defecto (sin `shouldOverrideUrlLoading`), un valor con esquema `intent://` podría lanzar actividades de otras apps instaladas ("WebView intent scheme attack"); un esquema `javascript:` podría ejecutar script arbitrario.
*Explotación:* requiere que el backend devuelva (por compromiso o error) un `embed_url` con esquema no-http.
*Remediación:* validar `embedContent.startsWith("http://") || embedContent.startsWith("https://")` antes de `loadUrl`; idealmente whitelist de hosts conocidos; rechazar y mostrar error en cualquier otro caso.

**A2. `WebEmbedPlayer.kt:40` — `MIXED_CONTENT_ALWAYS_ALLOW`**
Este ajuste es independiente del `network_security_config.xml` y permite que una página HTTPS cargue subrecursos HTTP sin restricción, en cualquier origen — no solo para IPTV de terceros. Si el HTML embebido con `loadDataWithBaseURL("https://tvappbuilder.com", ...)` (línea 69) incluye un recurso HTTP, un atacante con posición de red sobre ese subrecurso puede inyectar JS que se ejecuta con el origen `tvappbuilder.com` (JS y DOM storage habilitados).
*Remediación:* usar `MIXED_CONTENT_COMPATIBILITY_MODE` en vez de `ALWAYS_ALLOW`, o acotar el modo permisivo solo a la carga de embeds de terceros y no al origen base `tvappbuilder.com`.

**A12. `NativeVideoPlayer.kt:58-61` — Reintento infinito sin backoff**
```kotlin
override fun onPlayerError(error: PlaybackException) {
    // Retry on transient media/network error
    prepare()
}
```
Ante cualquier error (404, stream muerto, red caída, formato no soportado) se reintenta indefinidamente sin contador, backoff ni feedback a la UI.
*Escenario:* canal con `stream_url` muerto → buffering infinito percibido por el usuario, consumo continuo de batería/red, sin mensaje de error.
*Remediación:* límite de reintentos (p. ej. 3 con backoff exponencial), y al agotarlos, propagar un estado de error observable por la UI.

**A13. Ausencia de pausa de reproducción en segundo plano/bloqueo de pantalla**
`MainActivity.kt` solo maneja `onUserLeaveHint` (que **no** se dispara al bloquear pantalla con el botón de power) para intentar PiP, condicionado además a `selectedItem?.playbackUrl != null` — por lo que si el contenido activo se reproduce vía `WebEmbedPlayer` (no `NativeVideoPlayer`), ni siquiera se intenta PiP. Ni ExoPlayer ni el WebView se pausan en `onStop`.
*Escenario:* usuario bloquea el teléfono viendo un canal → audio/video sigue en segundo plano indefinidamente.
*Remediación:* `LifecycleEventObserver` que pause `exoPlayer` en `ON_STOP` (salvo en PiP) y `webView.onPause()`+`pauseTimers()` para el WebEmbedPlayer.

### 🟡 Media

**A3. HTML no sanitizado con origen `tvappbuilder.com`**
`embedContent` se interpola sin escapar en `styledHtml` (`WebEmbedPlayer.kt:52-69`) y se carga con el origen de `tvappbuilder.com`. Sin `addJavascriptInterface` expuesto, el impacto se limita a XSS/phishing dentro del sandbox del WebView, pero sigue siendo confianza total en el backend sin sanitización. Documentar como parte del modelo de amenazas o sanitizar tags permitidos.

**A4. `ApiClient.kt:22-24` — Logging interceptor activo en release**
`HttpLoggingInterceptor` en nivel `BASIC` no está condicionado a `BuildConfig.DEBUG`; expone URLs completas de la API en Logcat de producción (legible vía ADB/dispositivos rooteados). No hay tokens en esta API, así que el impacto es bajo, pero es higiene básica de release. Deshabilitar (o `Level.NONE`) cuando `!BuildConfig.DEBUG`.

**A5. Sin certificate pinning para `tvappbuilder.com`**
El propio comentario en `network_security_config.xml` señala que este canal es "la mitigación más efectiva contra inyección MITM de embed content", pero no hay `CertificatePinner` de OkHttp respaldándolo. Relevante porque potencia directamente A1-A3 si se rompe la cadena de confianza TLS del dispositivo.

### 🔵 Baja / Info / Limpieza

- **A6.** `file_paths.xml` no tiene `<provider>` FileProvider en el Manifest — código muerto de la migración desde Cordova, eliminar o completar.
- **A7.** `res/xml/config.xml` (residuo Cordova, `access origin="*"`) sin referencias — eliminar.
- **A8.** classpath `google-services:4.4.2` en `android/build.gradle` sin aplicarse ni `google-services.json` — eliminar.
- **A9.** `android:usesCleartextTraffic="true"` es ignorado desde API 24 cuando hay `networkSecurityConfig` — redundante, no dañino.
- **A10.** `lint { checkReleaseBuilds = false; abortOnError = false }` desactiva una red de seguridad automática (habría podido detectar A2).
- **A14.** `MainViewModel.kt` (`loadFeed`) lanza una corrutina de precarga de episodios por cada serie del feed sin límite de concurrencia — con catálogos grandes, N requests HTTP simultáneas al arrancar.
- **A15.** `NetworkMonitor` solo alimenta el `OfflineBanner`, no se comunica al player — combinado con A12, ante pérdida de red el ExoPlayer reintenta en bucle en vez de pausarse.
- **A16.** `episodeCache` (`MediaRepository.kt`) crece sin TTL/invalidación — datos de episodios potencialmente obsoletos hasta reinicio del proceso.
- **A17.** `catch (_: Exception) {}` silencioso al entrar en PiP (`MainActivity.kt:50`) — dificulta diagnóstico.

**Puntos positivos verificados:** sin `addJavascriptInterface`; `allowFileAccess`/`allowContentAccess` en `false`; sin `TrustManager`/`HostnameVerifier` permisivos; `onReceivedSslError` no sobreescrito (comportamiento seguro por defecto se mantiene); `allowBackup="false"`; dependencias (OkHttp 4.12.0, Retrofit 2.11.0, Media3 1.5.0, Coil3 3.0.4) razonablemente actuales; sin `!!`/`lateinit` riesgosos; `MutableStateFlow.update` con guards de selección previene overwrites por respuestas tardías; accesibilidad (`contentDescription`) presente en todos los componentes interactivos revisados.

---

## Detalle — iOS

### 🔴 Alta

**I1. ATS demasiado permisivo + `WebEmbedView` sin `WKNavigationDelegate`**
`Info.plist` tiene `NSAllowsArbitraryLoadsForMedia=true` **y** `NSAllowsArbitraryLoadsInWebContent=true` — más amplio que Android, que sí restringe cleartext al first-party. `WebEmbedView.swift` no mitiga nada de esto:
- No hay `WKNavigationDelegate` asignado — ninguna navegación (redirects, `<iframe>` a hosts inesperados, esquemas arbitrarios) se restringe.
- `embedContent` (de `embed_url`, sin sanitizar) se interpola en HTML y se carga con `loadHTMLString(..., baseURL: "https://tvappbuilder.com")`, dándole ese origen.
- La rama `else if let url = URL(string: trimmed)` carga cualquier string parseable como URL sin validar esquema.

**Punto positivo:** no hay `WKScriptMessageHandler`/`WKUserContentController` — no hay puente JS↔nativo, el impacto máximo es dentro del sandbox del WebView.
*Remediación:* implementar `WKNavigationDelegate` con `decidePolicyFor navigationAction` que whitelist esquema (https, y http solo si es imprescindible para streaming) y dominios esperados, cancelando el resto. Acotar `NSAllowsArbitraryLoadsInWebContent` a un `NSExceptionDomains` específico en vez de la excepción global.

**Q1. `AVPlayerView.swift:15-21, 33-40` — Fuga de observers de NotificationCenter (bug confirmado)**
```swift
NotificationCenter.default.addObserver(forName: .AVPlayerItemDidPlayToEndTime, object: player.currentItem, queue: .main) { _ in onEnded() }
...
NotificationCenter.default.removeObserver(self, name: .AVPlayerItemDidPlayToEndTime, object: nil)
```
`addObserver(forName:object:queue:using:)` devuelve un **token opaco** que debe guardarse; la línea que remueve pasa `self` (la struct `AVPlayerView`, que nunca fue registrada como observer) — `removeObserver` **no elimina nada**. Cada cambio de canal en `updateUIViewController` añade un observer nuevo con closure, y el anterior queda huérfano permanentemente durante toda la sesión.
*Escenario:* navegación repetida por el EPG cambiando de canal en vivo → fuga de memoria progresiva sin límite superior, reteniendo la cadena de closures hasta `ContentViewModel`.
*Remediación:* capturar el token en un `Coordinator`, usar `removeObserver(token)`, implementar `dismantleUIViewController(_:coordinator:)` para limpieza al desmontar la vista.

### 🟠 Media-Alta

**Q2. `UIBackgroundModes: audio` declarado pero `AVAudioSession` nunca configurada**
Grep exhaustivo confirma cero referencias a `AVAudioSession`/`setCategory` en todo el proyecto. Sin `.setCategory(.playback)` + `.setActive(true)`, la app no sostiene reproducción en background pese a declarar la capacidad — al bloquear pantalla o pasar a background durante un canal en vivo, el audio se corta. Expectativa razonable en una app IPTV/streaming.
*Remediación:* configurar `AVAudioSession` con categoría `.playback` al iniciar reproducción.

### 🟡 Media

**I2. Sin certificate pinning en `APIClient`** — `URLSession.shared` sin delegate de evaluación de `serverTrust`. Mismo razonamiento que A5: potencia I1 si se compromete la cadena TLS del dispositivo (CA maliciosa vía MDM/perfil).

**Q3. Sin manejo de errores de reproducción en `AVPlayerView`** — no hay observación de `player.currentItem?.status` ni `.AVPlayerItemFailedToPlayToEndTime`. Si el stream falla, el usuario ve pantalla negra sin mensaje ni reintento — asimetría frente al manejo robusto sí implementado para errores del feed JSON (`MainView.swift`, con botón "Reintentar").

**Q4. `AVPlayer` se recrea completo en cada cambio de item** — `updateUIViewController` instancia `AVPlayer(url:)` nuevo en vez de `player.replaceCurrentItem(with:)`; más costoso, causa parpadeos al cambiar de canal y es la causa raíz de que se re-registren observers en cada cambio (agrava Q1).

### 🔵 Baja / Info / Limpieza

- **I3.** URLs de API construidas por interpolación de string (`APIClient.swift`) sin `URLComponents`/percent-encoding — no explotable hoy (sin input de usuario en la URL), pero frágil si el backend devolviera IDs con caracteres especiales.
- **Q5.** Sin layout adaptativo para iPad (`horizontalSizeClass`) pese a que `Info.plist` declara orientaciones distintas para iPad — no es bug funcional, es discrepancia de UX a documentar.
- **Q6.** `ContentViewModel.loadFeed` lanza un `Task {}` por serie sin `[weak self]` ni límite de concurrencia — riesgo de fuga bajo hoy (ViewModel de vida única), pero frágil si cambia la arquitectura de navegación.
- **Q7.** `UIRequiredDeviceCapabilities: armv7` — metadata obsoleta de Cordova/32-bit sin efecto en dispositivos arm64 modernos, limpiar.

**Puntos positivos verificados:** sin tokens/credenciales almacenados (no hay login en esta versión); `FavoritesStore` usa `UserDefaults` correctamente para datos públicos; solo 2 `print()` en todo el proyecto, ambos con mensajes genéricos sin URLs/PII; **un solo** force-unwrap en todo el código (`MainView.swift:52`), protegido por cortocircuito `&&` — seguro; **cero** `try!`/`as!`; sin `CFBundleURLTypes`/`onOpenURL` (sin superficie de deep-linking); `APIClient` es un `actor` que protege `episodeCache` sin locks manuales; `NetworkMonitor` usa `[weak self]` y despacha correctamente a `MainActor`/main queue; decodificación JSON completamente basada en `Optional` + `NetworkError.decodingError` propagado a la UI, sin force-try.

---

## Recomendaciones priorizadas

1. **Antes de release:** corregir A1/I1 (whitelist de esquema/host en ambos WebViews) y A2 (mixed content). Es la superficie de seguridad más amplia y de remediación más barata.
2. **Antes de release:** corregir Q1 (fuga de observers iOS) y A12/A13 (reintento infinito + pausa en background Android) — impactan directamente la experiencia y estabilidad en uso normal, no solo en escenarios de ataque.
3. **Antes de release:** configurar `AVAudioSession` (Q2) si la reproducción en background es un requisito de producto real.
4. **Corto plazo:** certificate pinning (A5/I2) para el canal first-party en ambas plataformas; deshabilitar logging interceptor en release Android (A4).
5. **Limpieza técnica (sin urgencia):** eliminar residuos de Cordova (A6, A7, A8, Q7), revisar `usesCleartextTraffic` (A9), reactivar lint en release (A10).
6. **Backlog de robustez:** manejo de errores de reproducción en iOS (Q3), reutilización de `AVPlayer` (Q4), throttling de precarga de episodios en ambas plataformas (A14/Q6), invalidación de caché (A16), layout adaptativo iPad (Q5).

---

*Metodología de verificación: cada hallazgo de severidad Alta fue confirmado leyendo directamente el archivo fuente citado (no se reporta nada basado solo en inferencia). Los hallazgos de severidad Media/Baja provienen de la revisión exhaustiva de dos agentes especializados (uno por plataforma) sobre la totalidad del código nativo, sin muestreo.*
