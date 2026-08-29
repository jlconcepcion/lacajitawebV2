package tv.lacajita.ui.components

import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import tv.lacajita.data.model.MediaItem
import tv.lacajita.ui.theme.TextPrimary

/**
 * One horizontally-scrolling category row inside the main feed, per UI_UX_REVIEW.md
 * finding #1: categories are stacked vertically (one per section) instead of a single
 * tab-filtered list, matching Pluto TV/Tubi/Xumo/Samsung TV Plus.
 */
@Composable
fun CategoryCarouselSection(
    title: String,
    items: List<MediaItem>,
    selectedItemId: String?,
    favoriteIds: Set<String>,
    onSelect: (MediaItem) -> Unit,
    onToggleFavorite: (MediaItem) -> Unit,
    modifier: Modifier = Modifier
) {
    if (items.isEmpty()) return

    Column(modifier = modifier.padding(vertical = 8.dp)) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleLarge.copy(
                fontWeight = FontWeight.Bold,
                color = TextPrimary
            ),
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)
        )

        LazyRow(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            contentPadding = PaddingValues(horizontal = 16.dp)
        ) {
            items(items = items, key = { it.id }) { item ->
                CarouselCard(
                    item = item,
                    isSelected = selectedItemId == item.id,
                    isFavorite = favoriteIds.contains(item.id),
                    onSelect = { onSelect(item) },
                    onToggleFavorite = { onToggleFavorite(item) }
                )
            }
        }
    }
}
