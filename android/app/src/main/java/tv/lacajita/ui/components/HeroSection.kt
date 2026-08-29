package tv.lacajita.ui.components

import androidx.compose.animation.Crossfade
import androidx.compose.animation.core.tween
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
            // Crossfade the metadata bar when the selected item changes (finding #12) —
            // instant recomposition otherwise reads as a jump-cut rather than a selection.
            Crossfade(
                targetState = item,
                animationSpec = tween(durationMillis = 200),
                label = "hero_metadata"
            ) { currentItem ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(SurfaceDark)
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        modifier = Modifier.weight(1f),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        val thumb = currentItem.selectedEpisode?.thumbnail ?: currentItem.thumbnail
                        if (!thumb.isNullOrBlank()) {
                            AsyncImage(
                                model = thumb,
                                contentDescription = currentItem.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(40.dp)
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(SurfaceElevated)
                            )
                        }

                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (currentItem.isSeriesItem && currentItem.selectedEpisode != null && currentItem.selectedEpisode.title.isNotBlank())
                                    "${currentItem.title} - ${currentItem.selectedEpisode.title}"
                                else
                                    currentItem.title,
                                style = MaterialTheme.typography.titleMedium.copy(
                                    fontWeight = FontWeight.Bold,
                                    color = TextPrimary
                                ),
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (currentItem.formattedDuration.isNotBlank()) {
                                Text(
                                    text = currentItem.formattedDuration,
                                    style = MaterialTheme.typography.bodySmall.copy(
                                        color = if (currentItem.isLive) LiveRed else PrimaryPurple,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                )
                            }
                        }
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(0.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        TvIconButton(
                            onClick = { onToggleFavorite(currentItem) },
                            modifier = Modifier.size(36.dp)
                        ) {
                            Icon(
                                imageVector = if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                                contentDescription = if (isFavorite) "Quitar de favoritos" else "Agregar a favoritos",
                                tint = if (isFavorite) SecondaryPink else TextSecondary,
                                modifier = Modifier.size(20.dp)
                            )
                        }

                        TvIconButton(
                            onClick = { onOpenInfo(currentItem) },
                            modifier = Modifier.size(36.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.Info,
                                contentDescription = "Información",
                                tint = TextSecondary,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}
