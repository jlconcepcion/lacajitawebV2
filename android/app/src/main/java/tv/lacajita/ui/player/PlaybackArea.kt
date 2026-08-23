package tv.lacajita.ui.player

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fullscreen
import androidx.compose.material.icons.filled.FullscreenExit
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import tv.lacajita.data.model.MediaItem
import tv.lacajita.ui.theme.LiveRed
import tv.lacajita.ui.theme.PrimaryCyan

@Composable
fun PlaybackArea(
    item: MediaItem?,
    isFullscreen: Boolean,
    onToggleFullscreen: () -> Unit,
    modifier: Modifier = Modifier,
    onEnded: () -> Unit = {},
    onProgress: (Float) -> Unit = {}
) {
    if (item == null) {
        Box(
            modifier = modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
                .background(Color.Black)
        )
        return
    }

    val streamUrl = item.effectiveStreamUrl
    val embedUrl = item.effectiveEmbedUrl
    var localProgress by remember(item.id, item.selectedEpisode?.id) { mutableFloatStateOf(0f) }

    Box(
        modifier = modifier
            .fillMaxWidth()
            .then(
                if (isFullscreen) Modifier.fillMaxHeight()
                else Modifier.aspectRatio(16f / 9f)
            )
            .background(Color.Black)
    ) {
        when {
            !streamUrl.isNullOrBlank() -> {
                NativeVideoPlayer(
                    videoUrl = streamUrl,
                    modifier = Modifier.fillMaxSize(),
                    onEnded = onEnded,
                    onProgress = { prog ->
                        localProgress = prog
                        onProgress(prog)
                    }
                )
            }
            !embedUrl.isNullOrBlank() -> {
                WebEmbedPlayer(
                    embedContent = embedUrl,
                    modifier = Modifier.fillMaxSize()
                )
            }
            else -> {
                AsyncImage(
                    model = item.thumbnail,
                    contentDescription = item.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
            }
        }

        // Top-left LIVE badge
        if (item.isLive) {
            Surface(
                color = LiveRed,
                shape = RoundedCornerShape(4.dp),
                modifier = Modifier
                    .padding(12.dp)
                    .align(Alignment.TopStart)
            ) {
                Text(
                    text = "LIVE",
                    color = Color.White,
                    fontSize = 11.sp,
                    style = MaterialTheme.typography.labelSmall,
                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                )
            }
        }

        // Top-right / Bottom-right Fullscreen Button
        IconButton(
            onClick = onToggleFullscreen,
            modifier = Modifier
                .padding(8.dp)
                .align(Alignment.TopEnd)
                .background(Color(0x80000000), shape = RoundedCornerShape(8.dp))
        ) {
            Icon(
                imageVector = if (isFullscreen) Icons.Default.FullscreenExit else Icons.Default.Fullscreen,
                contentDescription = "Pantalla completa",
                tint = Color.White
            )
        }

        // Bottom progress line
        if (!item.isLive) {
            LinearProgressIndicator(
                progress = { localProgress },
                modifier = Modifier
                    .fillMaxWidth()
                    .height(3.dp)
                    .align(Alignment.BottomCenter),
                color = PrimaryCyan,
                trackColor = Color(0x33FFFFFF)
            )
        }
    }
}
