package tv.lacajita.ui.viewmodel

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import tv.lacajita.data.model.Episode
import tv.lacajita.data.model.FeedResponse
import tv.lacajita.data.model.MediaItem
import tv.lacajita.data.repository.FavoritesRepository
import tv.lacajita.data.repository.MediaRepository
import tv.lacajita.util.NetworkMonitor

data class MainUiState(
    val feed: FeedResponse? = null,
    val selectedItem: MediaItem? = null,
    val activeTab: String = "Favoritos",
    val searchQuery: String = "",
    val favoriteIds: Set<String> = emptySet(),
    val favoriteItems: List<MediaItem> = emptyList(),
    val seriesEpisodes: Map<String, List<Episode>> = emptyMap(),
    val isLoading: Boolean = true,
    val errorMessage: String? = null,
    val isOnline: Boolean = true,
    val isFullscreen: Boolean = false,
    val infoModalItem: MediaItem? = null,
    val detailItem: MediaItem? = null
) {
    val categories: List<String>
        get() {
            val feedCats = feed?.categories?.map { it.name } ?: emptyList()
            return listOf("Favoritos") + feedCats
        }

    val displayedItems: List<MediaItem>
        get() {
            val baseList = if (activeTab == "Favoritos") {
                favoriteItems
            } else {
                feed?.categories?.find { it.name == activeTab }?.content ?: emptyList()
            }

            return if (searchQuery.isNotBlank()) {
                val q = searchQuery.trim().lowercase()
                baseList.filter { it.title.lowercase().contains(q) }
            } else {
                baseList
            }
        }

    /**
     * Sections rendered as horizontal carousels on the main feed (finding #1):
     * Favoritos first (when non-empty), then every backend category in order.
     */
    val carouselSections: List<Pair<String, List<MediaItem>>>
        get() {
            val sections = mutableListOf<Pair<String, List<MediaItem>>>()
            if (favoriteItems.isNotEmpty()) {
                sections += "Favoritos" to favoriteItems
            }
            feed?.categories?.forEach { category ->
                sections += category.name to category.content
            }
            return sections
        }

    /** Searches across every category and favorites, used once the tabs stop being exclusive filters. */
    val searchResults: List<MediaItem>
        get() {
            val q = searchQuery.trim().lowercase()
            if (q.isEmpty()) return emptyList()
            val all = (feed?.categories?.flatMap { it.content } ?: emptyList()) + favoriteItems
            return all.distinctBy { it.id }.filter { it.title.lowercase().contains(q) }
        }
}

class MainViewModel(application: Application) : AndroidViewModel(application) {

    private val mediaRepository = MediaRepository()
    private val favoritesRepository = FavoritesRepository(application)
    private val networkMonitor = NetworkMonitor(application)

    // Caps concurrent "preload episodes" requests fired when a feed with many series loads.
    private val episodePreloadSemaphore = Semaphore(permits = 4)

    private val _uiState = MutableStateFlow(MainUiState())
    val uiState: StateFlow<MainUiState> = _uiState.asStateFlow()

    init {
        observeNetwork()
        observeFavorites()
        loadFeed()
    }

    private fun observeNetwork() {
        viewModelScope.launch {
            networkMonitor.isOnline.collect { online ->
                _uiState.update { it.copy(isOnline = online) }
            }
        }
    }

    private fun observeFavorites() {
        viewModelScope.launch {
            combine(
                favoritesRepository.favoriteIdsFlow,
                favoritesRepository.favoriteItemsFlow
            ) { ids, items ->
                ids to items
            }.collect { (ids, items) ->
                _uiState.update { it.copy(favoriteIds = ids, favoriteItems = items) }
            }
        }
    }

    fun loadFeed() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            val result = mediaRepository.getFeed()
            result.onSuccess { feed ->
                val firstCategory = feed.categories.firstOrNull()?.name ?: "Favoritos"

                // Default on launch is the OLMTV live channel specifically (not just any item
                // titled "OLM"), and if that channel isn't in the feed, the next available live
                // TV channel — never a VOD/series item. Exact title match first so an unrelated
                // title that merely contains "olm" doesn't win over the real channel.
                val allCandidates = listOfNotNull(feed.liveFeed, feed.heroContent) +
                    feed.categories.flatMap { it.content }
                val liveChannels = allCandidates.filter { it.isLive }.distinctBy { it.id }

                val olmChannel = liveChannels.firstOrNull {
                    val t = it.title.trim()
                    t.equals("OLM", ignoreCase = true) || t.equals("OLMTV", ignoreCase = true)
                } ?: liveChannels.firstOrNull { it.title.contains("OLM", ignoreCase = true) }

                val initialHero = olmChannel
                    ?: liveChannels.firstOrNull()
                    ?: feed.heroContent
                    ?: feed.liveFeed
                    ?: feed.categories.firstOrNull()?.content?.firstOrNull()

                _uiState.update { state ->
                    state.copy(
                        feed = feed,
                        activeTab = firstCategory,
                        selectedItem = initialHero,
                        isLoading = false,
                        errorMessage = null
                    )
                }

                // Preload all series episodes in background, throttled so a large catalog
                // doesn't fire dozens of simultaneous requests at app startup.
                val allSeries = feed.categories.flatMap { it.content }.filter { it.isSeriesItem }
                allSeries.forEach { seriesItem ->
                    preloadEpisodesForSeries(seriesItem.id) { episodes ->
                        if (initialHero?.id == seriesItem.id && initialHero.selectedEpisode == null) {
                            val firstEp = episodes.firstOrNull()
                            if (firstEp != null) {
                                _uiState.update { s ->
                                    if (s.selectedItem?.id == seriesItem.id) {
                                        s.copy(selectedItem = s.selectedItem?.copy(selectedEpisode = firstEp))
                                    } else s
                                }
                            }
                        }
                    }
                }
            }.onFailure { error ->
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        errorMessage = error.localizedMessage ?: "Error de conexión al cargar el catálogo"
                    )
                }
            }
        }
    }

    fun selectItem(item: MediaItem, episode: Episode? = null) {
        viewModelScope.launch {
            if (item.isSeriesItem && episode == null) {
                // If episodes are already loaded, select first immediately
                val cached = _uiState.value.seriesEpisodes[item.id]
                if (!cached.isNullOrEmpty()) {
                    val firstEp = cached.first()
                    _uiState.update { it.copy(selectedItem = item.copy(selectedEpisode = firstEp)) }
                } else {
                    _uiState.update { it.copy(selectedItem = item) }
                    loadEpisodesForSeries(item.id) { episodes ->
                        val firstEp = episodes.firstOrNull()
                        val selected = if (firstEp != null) item.copy(selectedEpisode = firstEp) else item
                        _uiState.update { s ->
                            if (s.selectedItem?.id == item.id) {
                                s.copy(selectedItem = selected)
                            } else s
                        }
                    }
                }
            } else if (episode != null) {
                _uiState.update { it.copy(selectedItem = item.copy(selectedEpisode = episode)) }
            } else {
                _uiState.update { it.copy(selectedItem = item) }
            }
        }
    }

    /** User-initiated: not throttled, so an explicit selection is never queued behind background preloads. */
    fun loadEpisodesForSeries(seriesId: String, onLoaded: ((List<Episode>) -> Unit)? = null) {
        viewModelScope.launch {
            val result = mediaRepository.getEpisodes(seriesId)
            result.onSuccess { episodes ->
                _uiState.update { state ->
                    state.copy(seriesEpisodes = state.seriesEpisodes + (seriesId to episodes))
                }
                onLoaded?.invoke(episodes)
            }
        }
    }

    /** Background preload: capped to a few concurrent requests via [episodePreloadSemaphore]. */
    private fun preloadEpisodesForSeries(seriesId: String, onLoaded: ((List<Episode>) -> Unit)? = null) {
        viewModelScope.launch {
            val result = episodePreloadSemaphore.withPermit { mediaRepository.getEpisodes(seriesId) }
            result.onSuccess { episodes ->
                _uiState.update { state ->
                    state.copy(seriesEpisodes = state.seriesEpisodes + (seriesId to episodes))
                }
                onLoaded?.invoke(episodes)
            }
        }
    }

    fun onEpisodeEnded() {
        val currentItem = _uiState.value.selectedItem ?: return
        if (!currentItem.isSeriesItem) return

        val episodes = _uiState.value.seriesEpisodes[currentItem.id]
        if (episodes.isNullOrEmpty()) return

        val currentEpId = currentItem.selectedEpisode?.id
        val currentIdx = episodes.indexOfFirst { it.id == currentEpId }
        val safeIdx = if (currentIdx >= 0) currentIdx else -1
        val nextIdx = (safeIdx + 1) % episodes.size
        val nextEp = episodes[nextIdx]

        selectItem(currentItem, nextEp)
    }

    fun setActiveTab(tab: String) {
        _uiState.update { it.copy(activeTab = tab, searchQuery = "") }
        // Preload episodes for series in selected tab
        val seriesInTab = _uiState.value.feed?.categories?.find { it.name == tab }?.content?.filter { it.isSeriesItem } ?: emptyList()
        seriesInTab.forEach { preloadEpisodesForSeries(it.id) }
    }

    fun setSearchQuery(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun toggleFavorite(item: MediaItem) {
        viewModelScope.launch {
            favoritesRepository.toggleFavorite(item)
        }
    }

    fun toggleFullscreen() {
        _uiState.update { it.copy(isFullscreen = !it.isFullscreen) }
    }

    fun openInfoModal(item: MediaItem?) {
        _uiState.update { it.copy(infoModalItem = item) }
    }

    fun closeInfoModal() {
        _uiState.update { it.copy(infoModalItem = null) }
    }

    /** Opens the dedicated series detail screen, loading its episodes if not already cached. */
    fun openSeriesDetail(item: MediaItem) {
        _uiState.update { it.copy(detailItem = item) }
        if (_uiState.value.seriesEpisodes[item.id].isNullOrEmpty()) {
            loadEpisodesForSeries(item.id)
        }
    }

    fun closeSeriesDetail() {
        _uiState.update { it.copy(detailItem = null) }
    }

    /** Plays an episode from the detail screen: selects it into the hero player and closes the screen. */
    fun playEpisodeFromDetail(item: MediaItem, episode: Episode) {
        selectItem(item, episode)
        closeSeriesDetail()
    }

    fun handleBackPressed(): Boolean {
        val state = _uiState.value
        if (state.isFullscreen) {
            _uiState.update { it.copy(isFullscreen = false) }
            return true
        }
        if (state.infoModalItem != null) {
            _uiState.update { it.copy(infoModalItem = null) }
            return true
        }
        if (state.detailItem != null) {
            _uiState.update { it.copy(detailItem = null) }
            return true
        }
        if (state.searchQuery.isNotEmpty()) {
            _uiState.update { it.copy(searchQuery = "") }
            return true
        }
        return false
    }
}
