package tv.lacajita.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Info
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil3.compose.AsyncImage
import tv.lacajita.data.model.MediaItem
import tv.lacajita.ui.player.PlaybackArea
import tv.lacajita.ui.theme.*

@Composable
fun HeroSection(
    item: MediaItem?,
    isFavorite: Boolean,
    isFullscreen: Boolean,
    onToggleFavorite: (MediaItem) -> Unit,
    onOpenInfo: (MediaItem) -> Unit,
    onToggleFullscreen: () -> Unit,
    modifier: Modifier = Modifier,
    onEnded: () -> Unit = {},
    onProgress: (Float) -> Unit = {}
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(BackgroundDark)
    ) {
        PlaybackArea(
            item = item,
            isFullscreen = isFullscreen,
            onToggleFullscreen = onToggleFullscreen,
            onEnded = onEnded,
            onProgress = onProgress
        )

        if (!isFullscreen && item != null) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(SurfaceDark)
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    val thumb = item.selectedEpisode?.thumbnail ?: item.thumbnail
                    if (!thumb.isNullOrBlank()) {
                        AsyncImage(
                            model = thumb,
                            contentDescription = item.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier
                                .size(44.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(SurfaceElevated)
                        )
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        if (item.formattedDuration.isNotBlank()) {
                            Text(
                                text = item.formattedDuration,
                                style = MaterialTheme.typography.bodyMedium.copy(
                                    color = if (item.isLive) LiveRed else PrimaryCyan,
                                    fontWeight = FontWeight.SemiBold
                                )
                            )
                        }
                        Text(
                            text = if (item.isSeriesItem && item.selectedEpisode != null && item.selectedEpisode.title.isNotBlank())
                                "${item.title} - ${item.selectedEpisode.title}"
                            else
                                item.title,
                            style = MaterialTheme.typography.titleLarge.copy(
                                fontWeight = FontWeight.Bold,
                                color = TextPrimary
                            ),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Row(
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = { onToggleFavorite(item) }
                    ) {
                        Icon(
                            imageVector = if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                            contentDescription = if (isFavorite) "Quitar de favoritos" else "Agregar a favoritos",
                            tint = if (isFavorite) SecondaryPink else TextSecondary
                        )
                    }

                    IconButton(
                        onClick = { onOpenInfo(item) }
                    ) {
                        Icon(
                            imageVector = Icons.Default.Info,
                            contentDescription = "Información",
                            tint = TextSecondary
                        )
                    }
                }
            }
        }
    }
}
