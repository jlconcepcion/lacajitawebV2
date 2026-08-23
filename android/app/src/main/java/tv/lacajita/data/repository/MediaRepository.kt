package tv.lacajita.data.repository

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import tv.lacajita.data.api.ApiClient
import tv.lacajita.data.api.ApiService
import tv.lacajita.data.model.Episode
import tv.lacajita.data.model.FeedResponse
import java.util.concurrent.ConcurrentHashMap

private data class CachedEpisodes(val episodes: List<Episode>, val fetchedAtMs: Long)

class MediaRepository(
    private val api: ApiService = ApiClient.service
) {
    private val episodeCache = ConcurrentHashMap<String, CachedEpisodes>()

    suspend fun getFeed(): Result<FeedResponse> = withContext(Dispatchers.IO) {
        try {
            val response = api.getFeed()
            Result.success(response)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun getEpisodes(seriesId: String): Result<List<Episode>> = withContext(Dispatchers.IO) {
        episodeCache[seriesId]?.let { cached ->
            val age = System.currentTimeMillis() - cached.fetchedAtMs
            if (age < EPISODE_CACHE_TTL_MS) {
                return@withContext Result.success(cached.episodes)
            }
        }

        try {
            val response = api.getEpisodes(seriesId = seriesId)
            val episodes = if (response.success && response.episodes.isNotEmpty()) {
                val hasNumbers = response.episodes.any { (it.episodeNumber ?: 0) > 0 }
                if (hasNumbers) {
                    response.episodes.sortedByDescending { it.episodeNumber ?: 0 }
                } else {
                    response.episodes
                }
            } else {
                emptyList()
            }
            episodeCache[seriesId] = CachedEpisodes(episodes, System.currentTimeMillis())
            Result.success(episodes)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    companion object {
        private const val EPISODE_CACHE_TTL_MS = 15 * 60 * 1000L
    }
}
