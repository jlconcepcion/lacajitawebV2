package tv.lacajita.ui.player

import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.ui.PlayerView
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

private const val MAX_RETRIES = 3
private val RETRY_BACKOFF_MS = longArrayOf(1000, 3000, 6000)

// Some third-party/IPTV hosts hotlink-block requests that don't look like a real browser and
// reject ExoPlayer's default "AndroidXMedia3/*" UA outright, failing playback with no visible
// reason. A standard mobile Chrome UA passes those checks without affecting hosts that don't care.
private const val PLAYER_USER_AGENT =
    "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) " +
        "Chrome/120.0.0.0 Mobile Safari/537.36"

@OptIn(UnstableApi::class)
@Composable
fun NativeVideoPlayer(
    videoUrl: String,
    modifier: Modifier = Modifier,
    onEnded: () -> Unit = {},
    onProgress: (Float) -> Unit = {},
    onError: () -> Unit = {}
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var retryCount by remember(videoUrl) { mutableIntStateOf(0) }
    var playbackFailed by remember(videoUrl) { mutableStateOf(false) }

    fun buildPlayer(): ExoPlayer {
        val httpDataSourceFactory = DefaultHttpDataSource.Factory()
            .setUserAgent(PLAYER_USER_AGENT)
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(15000)
            .setReadTimeoutMs(20000)

        return ExoPlayer.Builder(context).build().apply {
            val mediaItem = MediaItem.fromUri(videoUrl)
            // Case-insensitive: some sources serve playlists as e.g. ".M3U8" or through panels
            // that uppercase the path, which the previous exact-case check silently missed and
            // routed into the progressive path where an HLS playlist can't be parsed as media.
            val isHls = videoUrl.contains(".m3u8", ignoreCase = true) ||
                videoUrl.contains("manifest", ignoreCase = true)
            val mediaSource = if (isHls) {
                HlsMediaSource.Factory(httpDataSourceFactory)
                    .setAllowChunklessPreparation(true)
                    .createMediaSource(mediaItem)
            } else {
                // Progressive sources (e.g. direct .mov/.mp4 files) also need the lenient
                // timeouts and cross-protocol redirect handling, otherwise CDN redirects or
                // slow-to-respond hosts silently fail against ExoPlayer's stock 8s defaults.
                val dataSourceFactory = DefaultDataSource.Factory(context, httpDataSourceFactory)
                ProgressiveMediaSource.Factory(dataSourceFactory)
                    .createMediaSource(mediaItem)
            }
            setMediaSource(mediaSource)

            prepare()
            playWhenReady = true
        }
    }

    var exoPlayer by remember(videoUrl) { mutableStateOf(buildPlayer()) }

    fun attachListener(player: ExoPlayer) {
        player.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_ENDED) {
                    onEnded()
                } else if (state == Player.STATE_READY) {
                    retryCount = 0
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                if (retryCount < MAX_RETRIES) {
                    val delayMs = RETRY_BACKOFF_MS.getOrElse(retryCount) { RETRY_BACKOFF_MS.last() }
                    retryCount += 1
                    scope.launch {
                        delay(delayMs)
                        player.prepare()
                    }
                } else {
                    playbackFailed = true
                    onError()
                }
            }
        })
    }

    LaunchedEffect(exoPlayer) {
        attachListener(exoPlayer)
    }

    // Periodic progress updates
    LaunchedEffect(exoPlayer) {
        while (isActive) {
            val duration = exoPlayer.duration
            val currentPosition = exoPlayer.currentPosition
            if (duration > 0) {
                onProgress((currentPosition.toFloat() / duration.toFloat()).coerceIn(0f, 1f))
            }
            delay(500)
        }
    }

    DisposableEffect(exoPlayer) {
        onDispose {
            exoPlayer.stop()
            exoPlayer.release()
        }
    }

    // Pause when the app truly leaves the foreground (not during PiP, which keeps
    // the activity visible and only triggers ON_PAUSE, not ON_STOP).
    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(exoPlayer, lifecycleOwner) {
        var wasPlayingBeforeStop = false
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_STOP -> {
                    wasPlayingBeforeStop = exoPlayer.playWhenReady
                    exoPlayer.playWhenReady = false
                }
                Lifecycle.Event.ON_START -> {
                    if (wasPlayingBeforeStop) {
                        exoPlayer.playWhenReady = true
                    }
                }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    if (playbackFailed) {
        Box(
            modifier = modifier.fillMaxSize().background(Color.Black),
            contentAlignment = Alignment.Center
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(text = "No se pudo reproducir este contenido", color = Color.White)
                Button(
                    modifier = Modifier.padding(top = 12.dp),
                    onClick = {
                        retryCount = 0
                        playbackFailed = false
                        exoPlayer = buildPlayer()
                    }
                ) {
                    Text("Reintentar")
                }
            }
        }
        return
    }

    AndroidView(
        factory = { ctx ->
            PlayerView(ctx).apply {
                player = exoPlayer
                useController = true
                setShowBuffering(PlayerView.SHOW_BUFFERING_WHEN_PLAYING)
                layoutParams = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            }
        },
        update = { playerView ->
            if (playerView.player != exoPlayer) {
                playerView.player = exoPlayer
            }
        },
        modifier = modifier
    )
}
