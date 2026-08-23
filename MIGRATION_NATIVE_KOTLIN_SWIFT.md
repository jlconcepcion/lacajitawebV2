# Guía Técnica de Migración: LaCajitaTV / Preview IPTV a Nativo (Kotlin & Swift)

Este documento detalla el análisis de la arquitectura actual del proyecto (**React + Vite + Capacitor**) y proporciona la guía paso a paso, especificación de contratos, modelos de datos y código de referencia para reescribir la aplicación a código nativo en:
- **Android / Android TV:** Kotlin + Jetpack Compose + Jetpack Media3 (ExoPlayer)
- **iOS / iPadOS / tvOS:** Swift + SwiftUI + AVKit (AVPlayer)

---

## Tabla de Contenidos
1. [Diagnóstico de la Arquitectura Actual vs. Nativa](#1-diagnóstico-de-la-arquitectura-actual-vs-nativa)
2. [Matriz de Equivalencias Tecnológicas](#2-matriz-de-equivalencias-tecnológicas)
3. [Especificación de API y Modelos de Datos](#3-especificación-de-api-y-modelos-de-datos)
4. [Arquitectura e Implementación en Android (Kotlin)](#4-arquitectura-e-implementación-en-android-kotlin)
5. [Arquitectura e Implementación en iOS / Apple (Swift)](#5-arquitectura-e-implementación-en-ios--apple-swift)
6. [Manejo de Casos Críticos de Negocio](#6-manejo-de-casos-críticos-de-negocio)
7. [Plan de Migración por Fases](#7-plan-de-migración-por-fases)

---

## 1. Diagnóstico de la Arquitectura Actual vs. Nativa

### Limitaciones Actuales (Capacitor + WebView)
- **Rendimiento de Video HLS:** La decodificación HLS depende de `hls.js` dentro del motor WebKit/Chromium, lo que aumenta el consumo de batería y la latencia de buffering.
- **Streams HTTP Mixtos (Cleartext):** Para permitir streams IPTV en HTTP plano se requirió forzar `MIXED_CONTENT_ALWAYS_ALLOW` en la WebView.
- **Gestión de Pantalla Completa & Rotación:** Manejar el CustomViewCallback de WebView y la orientación de pantalla requiere puentes complejos.
- **Soporte para TV (D-Pad / Control Remoto):** La navegación por foco en HTML/CSS es frágil en comparación con el sistema de foco nativo de Android TV / tvOS.

### Beneficios de la Migración Nativa
- **Reproducción HLS Ultrarrápida:** Uso de decodificadores de hardware directos mediante **ExoPlayer / Media3** (Android) y **AVPlayer** (Apple).
- **Soporte Picture-in-Picture (PiP) y Background Playback:** Integración directa con el sistema operativo sin hacks.
- **Experiencia de Usuario Fluida (60/120 FPS):** Cero sobrecarga de renderizado web en listados EPG y animaciones de tabs.
- **Soporte Natural para Android TV y Apple TV:** Reutilización de hasta el 90% del código de UI mediante Jetpack Compose for TV y SwiftUI para tvOS.

---

## 2. Matriz de Equivalencias Tecnológicas

| Módulo / Funcionalidad | Actual (Web / Capacitor) | Android Nativo (Kotlin) | iOS / Apple Nativo (Swift) |
| :--- | :--- | :--- | :--- |
| **Lenguaje** | JavaScript / React 18 | **Kotlin 2.x** | **Swift 6 / 5.10** |
| **UI Framework** | HTML5 + CSS3 (Flexbox/Grid) | **Jetpack Compose** | **SwiftUI** |
| **Reproductor de Video HLS / VOD** | `hls.js` + `<video>` nativo | `androidx.media3:media3-exoplayer` + `media3-ui` | `AVKit` (`AVPlayer`, `VideoPlayer`) |
| **Reproductor de Embeds Web** | `<iframe>` sandboxed | `AndroidView` envolviendo `WebView` seguro | `UIViewRepresentable` envolviendo `WKWebView` |
| **Cliente HTTP / API** | `fetch` + `AbortController` | `Retrofit 2` + `OkHttp 3` | `URLSession` con `async/await` |
| **Serialización JSON** | `JSON.parse` / `fetch.json()` | `Kotlinx.serialization` o `Moshi` | `Codable` (`JSONDecoder`) |
| **Carga y Caché de Imágenes** | `<img>` con `loading="lazy"` | `Coil 3` (`AsyncImage`) | `Kingfisher` o `AsyncImage` |
| **Persistencia Local (Favoritos)** | `localStorage` | `Jetpack DataStore` (Preferences) o `Room` | `SwiftData` o `UserDefaults` / `@AppStorage` |
| **Feedback Háptico** | `@capacitor/haptics` | `LocalHapticFeedback` / `Vibrator` | `UIImpactFeedbackGenerator` / `SensoryFeedback` |
| **Detección de Conexión** | `window.addEventListener('online')` | `ConnectivityManager.NetworkCallback` | `NWPathMonitor` (`Network.framework`) |
| **Patrón Arquitectónico** | Custom Hooks (`useFeed`, `useFavorites`) | **MVVM / Clean Architecture** (`ViewModel` + `StateFlow`) | **MVVM** con `@Observable` (`Observation` framework) |

---

## 3. Especificación de API y Modelos de Datos

### Configuración del Backend
* **Base URL:** `https://tvappbuilder.com/API/V1/embed`
* **App ID / Church:** `141`
* **Headers requeridos:** `Accept: application/json`

### Endpoints
1. **Feed Principal:** `GET /feed.php?church=141`
2. **Episodios:** `GET /episodes.php?church=141&item_id={ID}`

---

### Modelos de Dominio

#### En Kotlin (`Kotlinx.serialization`):
```kotlin
package tv.lacajita.data.model

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class FeedResponse(
    @SerialName("heroContent") val heroContent: MediaItem? = null,
    @SerialName("liveFeed") val liveFeed: MediaItem? = null,
    @SerialName("categories") val categories: List<Category> = emptyList()
)

@Serializable
data class Category(
    @SerialName("name") val name: String,
    @SerialName("content") val content: List<MediaItem> = emptyList()
)

@Serializable
data class MediaItem(
    @SerialName("id") val id: String,
    @SerialName("title") val title: String,
    @SerialName("description") val description: String? = null,
    @SerialName("thumbnail") val thumbnail: String? = null,
    @SerialName("category") val category: String? = null,
    @SerialName("duration") val duration: Long? = null,
    @SerialName("type") val type: String? = null,
    @SerialName("is_series") val isSeries: Boolean = false,
    @SerialName("stream_url") val streamUrl: String? = null,
    @SerialName("file_url") val fileUrl: String? = null,
    @SerialName("embed_url") val embedUrl: String? = null
) {
    val isLive: Boolean
        get() = type == "live_feed" || (!isSeries && duration == null && streamUrl != null)

    val playbackUrl: String?
        get() = streamUrl ?: fileUrl
}

@Serializable
data class EpisodesResponse(
    @SerialName("success") val success: Boolean = false,
    @SerialName("episodes") val episodes: List<Episode> = emptyList()
)

@Serializable
data class Episode(
    @SerialName("id") val id: String,
    @SerialName("episode_number") val episodeNumber: Int? = null,
    @SerialName("title") val title: String,
    @SerialName("description") val description: String? = null,
    @SerialName("stream_url") val streamUrl: String? = null,
    @SerialName("file_url") val fileUrl: String? = null,
    @SerialName("embed_url") val embedUrl: String? = null
) {
    val playbackUrl: String?
        get() = streamUrl ?: fileUrl
}
```

#### En Swift (`Codable`):
```swift
import Foundation

struct FeedResponse: Codable {
    let heroContent: MediaItem?
    let liveFeed: MediaItem?
    let categories: [Category]
}

struct Category: Codable, Identifiable {
    var id: String { name }
    let name: String
    let content: [MediaItem]
}

struct MediaItem: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let description: String?
    let thumbnail: String?
    let category: String?
    let duration: TimeInterval?
    let type: String?
    let isSeries: Bool
    let streamUrl: String?
    let fileUrl: String?
    let embedUrl: String?

    enum CodingKeys: String, CodingKey {
        case id, title, description, thumbnail, category, duration, type
        case isSeries = "is_series"
        case streamUrl = "stream_url"
        case fileUrl = "file_url"
        case embedUrl = "embed_url"
    }

    var isLive: Bool {
        type == "live_feed" || (!isSeries && duration == nil && streamUrl != nil)
    }

    var playbackUrl: String? {
        streamUrl ?? fileUrl
    }
}

struct EpisodesResponse: Codable {
    let success: Bool
    let episodes: [Episode]
}

struct Episode: Codable, Identifiable, Hashable {
    let id: String
    let episodeNumber: Int?
    let title: String
    let description: String?
    let streamUrl: String?
    let fileUrl: String?
    let embedUrl: String?

    enum CodingKeys: String, CodingKey {
        case id, title, description
        case episodeNumber = "episode_number"
        case streamUrl = "stream_url"
        case fileUrl = "file_url"
        case embedUrl = "embed_url"
    }

    var playbackUrl: String? {
        streamUrl ?? fileUrl
    }
}
```

---

## 4. Arquitectura e Implementación en Android (Kotlin)

### Estructura de Módulos / Paquetes Recomendada
```text
tv.lacajita.app/
├── data/
│   ├── api/          # ApiService (Retrofit), OkHttpClient
│   ├── model/        # DTOs y Entities
│   ├── repository/   # MediaRepositoryImpl, FavoritesRepositoryImpl
│   └── local/        # DataStore (Preferences) para Favoritos
├── domain/
│   ├── model/        # Modelos limpios de dominio
│   └── repository/   # Interfaces de repositorios
├── ui/
│   ├── player/       # ExoPlayer Compose View, WebView Embed Player
│   ├── components/   # EPGRow, CategoryTabs, SearchBar, InfoDialog
│   ├── theme/        # Color, Type, Theme (Modo Oscuro Glassmorphism)
│   ├── viewmodel/    # MainViewModel, MainUiState
│   └── MainActivity.kt
└── util/
    ├── NetworkMonitor.kt
    └── HapticsHelper.kt
```

### Dependencias Esenciales (`build.gradle.kts`)
```kotlin
dependencies {
    // Jetpack Compose & Material 3
    implementation(platform("androidx.compose:compose-bom:2024.09.00"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.5")

    // Media3 (ExoPlayer & HLS)
    implementation("androidx.media3:media3-exoplayer:1.4.1")
    implementation("androidx.media3:media3-exoplayer-hls:1.4.1")
    implementation("androidx.media3:media3-ui:1.4.1")

    // Networking & Serialización
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-kotlinx-serialization:2.11.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.2")

    // Carga de imágenes con Coil
    implementation("io.coil-kt.coil3:coil-compose:3.0.0-rc01")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.0.0-rc01")

    // DataStore (Favoritos)
    implementation("androidx.datastore:datastore-preferences:1.1.1")
}
```

### Servicio API en Kotlin (`ApiService.kt`)
```kotlin
package tv.lacajita.data.api

import retrofit2.http.GET
import retrofit2.http.Query
import tv.lacajita.data.model.EpisodesResponse
import tv.lacajita.data.model.FeedResponse

interface ApiService {
    @GET("feed.php")
    suspend fun getFeed(
        @Query("church") churchId: String = "141"
    ): FeedResponse

    @GET("episodes.php")
    suspend fun getEpisodes(
        @Query("church") churchId: String = "141",
        @Query("item_id") itemId: String
    ): EpisodesResponse
}
```

### Componente de Reproducción HLS con Media3 (`NativeVideoPlayer.kt`)
```kotlin
package tv.lacajita.ui.player

import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView

@OptIn(UnstableApi::class)
@Composable
fun NativeVideoPlayer(
    videoUrl: String,
    modifier: Modifier = Modifier,
    onEnded: () -> Unit = {},
    onProgress: (Float) -> Unit = {}
) {
    val context = LocalContext.current
    val exoPlayer = remember(videoUrl) {
        ExoPlayer.Builder(context).build().apply {
            val mediaItem = MediaItem.fromUri(videoUrl)
            setMediaItem(mediaItem)
            prepare()
            playWhenReady = true
            addListener(object : Player.Listener {
                override fun onPlaybackStateChanged(state: Int) {
                    if (state == Player.STATE_ENDED) {
                        onEnded()
                    }
                }
            })
        }
    }

    DisposableEffect(exoPlayer) {
        onDispose {
            exoPlayer.release()
        }
    }

    AndroidView(
        factory = { ctx ->
            PlayerView(ctx).apply {
                player = exoPlayer
                useController = true
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
        },
        modifier = modifier
    )
}
```

---

## 5. Arquitectura e Implementación en iOS / Apple (Swift)

### Estructura de Proyecto Xcode Recomendada
```text
LaCajitaTV/
├── App/
│   ├── LaCajitaTVApp.swift
│   └── Config.swift
├── Core/
│   ├── Network/          # APIClient (URLSession), Endpoints
│   ├── Storage/          # FavoritesStore (UserDefaults / SwiftData)
│   └── NetworkMonitor/   # NetworkMonitor (NWPathMonitor)
├── Models/               # MediaItem, Category, Episode, FeedResponse
├── ViewModels/           # ContentViewModel (@Observable)
├── Views/
│   ├── Player/           # NativeVideoPlayerView (AVPlayer), WebEmbedView (WKWebView)
│   ├── Components/       # EPGRowView, TabPillsView, SearchBarView, InfoSheetView
│   └── MainView.swift
└── Resources/            # Assets.xcassets, Fonts
```

### Cliente de Red en Swift con Concurrencia Moderna (`APIClient.swift`)
```swift
import Foundation

enum NetworkError: Error {
    case invalidURL
    case serverError(Int)
    case decodingError
}

final class APIClient {
    static let shared = APIClient()
    private let baseURL = "https://tvappbuilder.com/API/V1/embed"
    private let churchId = "141"
    private let session = URLSession.shared

    func fetchFeed() async throws -> FeedResponse {
        guard let url = URL(string: "\(baseURL)/feed.php?church=\(churchId)") else {
            throw NetworkError.invalidURL
        }

        let (data, response) = try await session.data(from: url)
        guard let httpResponse = response as? HTTPURLResponse, httpResponse.statusCode == 200 else {
            throw NetworkError.serverError((response as? HTTPURLResponse)?.statusCode ?? -1)
        }

        return try JSONDecoder().decode(FeedResponse.self, from: data)
    }

    func fetchEpisodes(for itemId: String) async throws -> [Episode] {
        guard let url = URL(string: "\(baseURL)/episodes.php?church=\(churchId)&item_id=\(itemId)") else {
            throw NetworkError.invalidURL
        }

        let (data, response) = try await session.data(from: url)
        guard let httpResponse = response as? HTTPURLResponse, httpResponse.statusCode == 200 else {
            throw NetworkError.serverError((response as? HTTPURLResponse)?.statusCode ?? -1)
        }

        let result = try JSONDecoder().decode(EpisodesResponse.self, from: data)
        return result.episodes.sorted { ($0.episodeNumber ?? 0) > ($1.episodeNumber ?? 0) }
    }
}
```

### Reproductor de Video Nativo en SwiftUI (`AVPlayerView.swift`)
```swift
import SwiftUI
import AVKit

struct AVPlayerView: UIViewControllerRepresentable {
    let videoURL: URL
    let onEnded: () -> Void

    func makeUIViewController(context: Context) -> AVPlayerViewController {
        let player = AVPlayer(url: videoURL)
        let controller = AVPlayerViewController()
        controller.player = player
        controller.showsPlaybackControls = true
        controller.entersFullScreenWhenPlaybackBegins = false

        NotificationCenter.default.addObserver(
            forName: .AVPlayerItemDidPlayToEndTime,
            object: player.currentItem,
            queue: .main
        ) { _ in
            onEnded()
        }

        player.play()
        return controller
    }

    func updateUIViewController(_ uiViewController: AVPlayerViewController, context: Context) {
        if let currentAsset = (uiViewController.player?.currentItem?.asset as? AVURLAsset),
           currentAsset.url != videoURL {
            let newPlayer = AVPlayer(url: videoURL)
            uiViewController.player = newPlayer
            newPlayer.play()
        }
    }
}
```

### Componente SwiftUI para Embeds (`WebEmbedView.swift`)
```swift
import SwiftUI
import WebKit

struct WebEmbedView: UIViewRepresentable {
    let embedURL: URL

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        let request = URLRequest(url: embedURL)
        uiView.load(request)
    }
}
```

---

## 6. Manejo de Casos Críticos de Negocio

### 1. Loop Automático de Episodios de Series
* **En Android:** Registrar un `Player.Listener` en ExoPlayer escuchando `onPlaybackStateChanged(state == Player.STATE_ENDED)`. El ViewModel calcula el siguiente índice `(currentIdx + 1) % episodes.size` y asigna el nuevo episodio.
* **En iOS:** Escuchar la notificación `.AVPlayerItemDidPlayToEndTime` mediante `NotificationCenter`.

### 2. Soporte para Streams IPTV en HTTP (Tráfico no Seguro)
* **Android:** En `res/xml/network_security_config.xml`, configurar `domain-config` estricto en HTTPS para `tvappbuilder.com` y `base-config` con `cleartextTrafficPermitted="true"` para permitir streams IPTV de terceros sin certificados SSL.
* **iOS:** En `Info.plist`, configurar `NSAppTransportSecurity` con `NSAllowsArbitraryLoadsForMedia` en `true` (requerido por Apple para reproductores de streaming de video).

### 3. Persistencia de Favoritos
* **Android:** Guardar un `Set<String>` con los IDs y una lista serializada en JSON con los metadatos de los ítems en Jetpack DataStore Preferences.
* **iOS:** Usar `UserDefaults` o `@AppStorage` serializando los arrays con `JSONEncoder` / `JSONDecoder`.

### 4. Detección de Conexión en Tiempo Real
* **Android:** Implementar un `Flow<Boolean>` observando `ConnectivityManager.NetworkCallback`.
* **iOS:** Crear un `NetworkMonitor` observable con `NWPathMonitor` que actualice un flag `@Published var isConnected: Bool`.

---

## 7. Plan de Migración por Fases

```mermaid
gantt
    title Plan de Ejecución de Migración Nativa
    dateFormat  YYYY-MM-DD
    section Fase 1: Setup & Core
    Configuración de Proyectos (Android Studio & Xcode) :2026-09-01, 3d
    Modelos de Datos y Capa de Red (Retrofit / URLSession) :2026-09-04, 4d
    section Fase 2: Reproductores
    ExoPlayer HLS & WebView Fallback (Kotlin) :2026-09-08, 5d
    AVPlayer HLS & WKWebView Fallback (Swift) :2026-09-08, 5d
    section Fase 3: UI & EPG
    Jetpack Compose UI (Hero, Tabs, EPG, Search) :2026-09-13, 7d
    SwiftUI Views (Hero, Tabs, EPG, Search) :2026-09-13, 7d
    section Fase 4: Favoritos & Pulido
    Persistencia Local y Haptics :2026-09-20, 3d
    Manejo de Ciclo de Vida, PiP y Rotación :2026-09-23, 4d
    section Fase 5: QA & Release
    Pruebas en Dispositivos Reales (Móvil y TV) :2026-09-27, 5d
    Publicación en Google Play & Apple App Store :2026-10-02, 3d
```

### Checklist de Validación Pre-Lanzamiento
- [ ] Reproducción continua sin cortes de streams en vivo `.m3u8`.
- [ ] Auto-play del siguiente episodio al finalizar el actual.
- [ ] Los favoritos se conservan al cerrar y reabrir la app.
- [ ] El banner de "Sin conexión" aparece inmediatamente al perder internet y se oculta al reconectar.
- [ ] Soporte completo de pantalla completa en orientación horizontal con ocultamiento de barras de sistema.
- [ ] Cumplimiento de políticas de Google Play (Target SDK 34+) y App Store Guidelines (App Tracking Transparency & Media Playback).
