package tv.lacajita.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.PlayArrow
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
import tv.lacajita.data.model.Episode
import tv.lacajita.data.model.MediaItem
import tv.lacajita.ui.theme.*

@Composable
fun EPGRow(
    item: MediaItem,
    episodes: List<Episode>?,
    isSelected: Boolean,
    selectedEpisodeId: String?,
    isFavorite: Boolean,
    onSelect: (MediaItem, Episode?) -> Unit,
    onToggleFavorite: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    val borderColor = if (isSelected) PrimaryCyan else GlassBorder

    Card(
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = if (isSelected) SurfaceElevated else SurfaceCard),
        border = BorderStroke(1.dp, borderColor),
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 4.dp)
            .clickable { onSelect(item, null) }
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                // Thumbnail
                Box(
                    modifier = Modifier
                        .size(width = 80.dp, height = 50.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(SurfaceElevated)
                ) {
                    if (!item.thumbnail.isNullOrBlank()) {
                        AsyncImage(
                            model = item.thumbnail,
                            contentDescription = item.title,
                            contentScale = ContentScale.Crop,
                            modifier = Modifier.fillMaxSize()
                        )
                    }

                    if (item.isLive) {
                        Surface(
                            color = LiveRed,
                            shape = RoundedCornerShape(topStart = 0.dp, bottomEnd = 4.dp),
                            modifier = Modifier.align(Alignment.TopStart)
                        ) {
                            Text(
                                text = "LIVE",
                                color = Color.White,
                                fontSize = 8.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                            )
                        }
                    }
                }

                // Info
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = item.title,
                        style = MaterialTheme.typography.titleMedium.copy(
                            fontWeight = FontWeight.Bold,
                            color = TextPrimary
                        ),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )

                    Spacer(modifier = Modifier.height(2.dp))

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (!item.category.isNullOrBlank()) {
                            Text(
                                text = item.category,
                                color = TextMuted,
                                fontSize = 11.sp
                            )
                        }

                        if (!item.formattedDuration.isBlank()) {
                            Text(
                                text = "•  ${item.formattedDuration}",
                                color = if (item.isLive) LiveRed else TextSecondary,
                                fontSize = 11.sp,
                                fontWeight = if (item.isLive) FontWeight.Bold else FontWeight.Normal
                            )
                        }

                        if (item.isSeriesItem) {
                            Surface(
                                color = Color(0x3338BDF8),
                                shape = RoundedCornerShape(4.dp)
                            ) {
                                Text(
                                    text = "SERIE",
                                    color = PrimaryCyan,
                                    fontSize = 9.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 4.dp, vertical = 1.dp)
                                )
                            }
                        }
                    }
                }

                // Favorite button
                IconButton(
                    onClick = { onToggleFavorite(item) },
                    modifier = Modifier.size(36.dp)
                ) {
                    Icon(
                        imageVector = if (isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
                        contentDescription = if (isFavorite) "Quitar de favoritos" else "Agregar a favoritos",
                        tint = if (isFavorite) SecondaryPink else TextSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            // Series Episodes horizontal chips
            if (item.isSeriesItem) {
                Spacer(modifier = Modifier.height(8.dp))
                if (!episodes.isNullOrEmpty()) {
                    Text(
                        text = "Episodios disponibles (${episodes.size}):",
                        fontSize = 11.sp,
                        color = TextMuted,
                        fontWeight = FontWeight.SemiBold
                    )
                    Spacer(modifier = Modifier.height(4.dp))

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        episodes.forEachIndexed { idx, ep ->
                            val isEpSelected = isSelected && selectedEpisodeId == ep.id
                            Surface(
                                color = if (isEpSelected) PrimaryCyan else SurfaceElevated,
                                shape = RoundedCornerShape(6.dp),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable { onSelect(item, ep) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    if (isEpSelected) {
                                        Icon(
                                            imageVector = Icons.Default.PlayArrow,
                                            contentDescription = "Reproduciendo",
                                            tint = BackgroundDark,
                                            modifier = Modifier.size(12.dp)
                                        )
                                    }
                                    Text(
                                        text = ep.title.ifBlank { "Episodio ${ep.episodeNumber ?: idx + 1}" },
                                        color = if (isEpSelected) BackgroundDark else TextPrimary,
                                        fontSize = 11.sp,
                                        fontWeight = if (isEpSelected) FontWeight.Bold else FontWeight.Normal
                                    )
                                }
                            }
                        }
                    }
                } else {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = if (isSelected) "Cargando episodios..." else "Toca para ver episodios",
                            fontSize = 11.sp,
                            color = PrimaryCyan
                        )
                    }
                }
            }
        }
    }
}
