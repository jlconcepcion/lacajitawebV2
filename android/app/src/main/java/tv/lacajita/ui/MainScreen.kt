package tv.lacajita.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import tv.lacajita.data.model.MediaItem
import tv.lacajita.ui.components.*
import tv.lacajita.ui.theme.*
import tv.lacajita.ui.viewmodel.MainViewModel
import tv.lacajita.util.HapticsHelper

@Composable
fun MainScreen(
    viewModel: MainViewModel,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val uiState by viewModel.uiState.collectAsState()

    BackHandler {
        if (!viewModel.handleBackPressed()) {
            (context as? android.app.Activity)?.moveTaskToBack(true)
        }
    }

    if (uiState.isLoading) {
        SkeletonLoader(modifier = Modifier.statusBarsPadding())
        return
    }

    if (uiState.errorMessage != null && uiState.feed == null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(BackgroundDark)
                .statusBarsPadding()
                .padding(24.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Text(
                    text = "⚠️",
                    fontSize = 48.sp
                )
                Text(
                    text = "Error al cargar contenido",
                    style = MaterialTheme.typography.headlineMedium.copy(
                        fontWeight = FontWeight.Bold,
                        color = TextPrimary
                    )
                )
                Text(
                    text = uiState.errorMessage ?: "",
                    style = MaterialTheme.typography.bodyLarge.copy(
                        color = TextSecondary,
                        textAlign = TextAlign.Center
                    )
                )
                Button(
                    onClick = { viewModel.loadFeed() },
                    colors = ButtonDefaults.buttonColors(containerColor = PrimaryCyan)
                ) {
                    Icon(
                        imageVector = Icons.Default.Refresh,
                        contentDescription = "Reintentar",
                        tint = BackgroundDark
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "Reintentar",
                        color = BackgroundDark,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
        return
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(BackgroundDark)
            .then(
                if (!uiState.isFullscreen) {
                    Modifier
                        .statusBarsPadding()
                        .navigationBarsPadding()
                } else {
                    Modifier
                }
            )
    ) {
        // Offline Banner
        OfflineBanner(isOnline = uiState.isOnline)

        // Header (hidden in Fullscreen)
        if (!uiState.isFullscreen) {
            AppHeader(favCount = uiState.favoriteIds.size)
        }

        // Hero Video Area (fills screen if isFullscreen)
        HeroSection(
            item = uiState.selectedItem,
            isFavorite = uiState.selectedItem?.let { uiState.favoriteIds.contains(it.id) } == true,
            isFullscreen = uiState.isFullscreen,
            onToggleFavorite = { item ->
                HapticsHelper.performMediumFeedback(context = context)
                viewModel.toggleFavorite(item)
            },
            onOpenInfo = { item ->
                HapticsHelper.performLightFeedback(context = context)
                viewModel.openInfoModal(item)
            },
            onToggleFullscreen = {
                viewModel.toggleFullscreen()
            },
            onEnded = {
                viewModel.onEpisodeEnded()
            }
        )

        // EPG Guide Content (hidden when video is fullscreen)
        if (!uiState.isFullscreen) {
            CategoryTabs(
                categories = uiState.categories,
                activeCategory = uiState.activeTab,
                favCount = uiState.favoriteIds.size,
                onCategorySelected = { cat ->
                    HapticsHelper.performLightFeedback(context = context)
                    viewModel.setActiveTab(cat)
                }
            )

            SearchBar(
                query = uiState.searchQuery,
                onQueryChange = { q -> viewModel.setSearchQuery(q) }
            )

            val displayedList = uiState.displayedItems
            val isFavTab = uiState.activeTab == "Favoritos"

            if (displayedList.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(32.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (isFavTab && uiState.searchQuery.isEmpty()) {
                            Icon(
                                imageVector = Icons.Default.FavoriteBorder,
                                contentDescription = null,
                                tint = TextMuted,
                                modifier = Modifier.size(48.dp)
                            )
                            Text(
                                text = "Aún no tienes favoritos",
                                color = TextPrimary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 16.sp
                            )
                            Text(
                                text = "Toca el corazón en cualquier canal o programa para guardarlo aquí.",
                                color = TextSecondary,
                                textAlign = TextAlign.Center,
                                fontSize = 13.sp
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Default.Search,
                                contentDescription = null,
                                tint = TextMuted,
                                modifier = Modifier.size(48.dp)
                            )
                            Text(
                                text = "No se encontraron resultados",
                                color = TextPrimary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 16.sp
                            )
                            Text(
                                text = "Intenta con otra búsqueda.",
                                color = TextSecondary,
                                fontSize = 13.sp
                            )
                        }
                    }
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f)
                        .padding(top = 4.dp, bottom = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    item {
                        Text(
                            text = if (uiState.searchQuery.isNotBlank())
                                "Resultados para \"${uiState.searchQuery}\""
                            else
                                uiState.activeTab,
                            style = MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Bold,
                                color = TextPrimary
                            ),
                            modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                        )
                    }

                    items(
                        items = displayedList,
                        key = { it.id }
                    ) { item ->
                        EPGRow(
                            item = item,
                            episodes = uiState.seriesEpisodes[item.id],
                            isSelected = uiState.selectedItem?.id == item.id,
                            selectedEpisodeId = uiState.selectedItem?.selectedEpisode?.id,
                            isFavorite = uiState.favoriteIds.contains(item.id),
                            onSelect = { selectedItem, ep ->
                                HapticsHelper.performLightFeedback(context = context)
                                viewModel.selectItem(selectedItem, ep)
                            },
                            onToggleFavorite = { favItem ->
                                HapticsHelper.performMediumFeedback(context = context)
                                viewModel.toggleFavorite(favItem)
                            }
                        )
                    }
                }
            }
        }

        // Info Modal Dialog
        uiState.infoModalItem?.let { modalItem ->
            InfoDialog(
                item = modalItem,
                onDismiss = { viewModel.closeInfoModal() }
            )
        }
    }
}
