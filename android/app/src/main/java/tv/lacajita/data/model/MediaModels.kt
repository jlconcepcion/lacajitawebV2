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
    @SerialName("id") val id: String? = null,
    @SerialName("name") val name: String,
    @SerialName("content") val content: List<MediaItem> = emptyList()
)

@Serializable
data class MediaItem(
    @SerialName("id") val id: String,
    @SerialName("title") val title: String = "",
    @SerialName("description") val description: String? = null,
    @SerialName("thumbnail") val thumbnail: String? = null,
    @SerialName("category") val category: String? = null,
    @SerialName("duration") val duration: Long? = null,
    @SerialName("type") val type: String? = null,
    @SerialName("is_series") val isSeries: Boolean = false,
    @SerialName("episode_count") val episodeCount: Int? = null,
    @SerialName("stream_url") val streamUrl: String? = null,
    @SerialName("file_url") val fileUrl: String? = null,
    @SerialName("embed_url") val embedUrl: String? = null,
    val selectedEpisode: Episode? = null
) {
    val isSeriesItem: Boolean
        get() = isSeries || type == "video_series" || (episodeCount ?: 0) > 0

    val isLive: Boolean
        get() = type == "live_feed" ||
                (!isSeriesItem && (duration == null || duration <= 0L) && !streamUrl.isNullOrBlank()) ||
                (category?.contains("live", ignoreCase = true) == true)

    val effectiveStreamUrl: String?
        get() = if (isSeriesItem && selectedEpisode != null) {
            selectedEpisode.playbackUrl
        } else {
            streamUrl?.takeIf { it.isNotBlank() } ?: fileUrl?.takeIf { it.isNotBlank() }
        }

    val effectiveEmbedUrl: String?
        get() = if (isSeriesItem && selectedEpisode != null) {
            selectedEpisode.embedUrl?.takeIf { it.isNotBlank() }
        } else {
            embedUrl?.takeIf { it.isNotBlank() }
        }

    val playbackUrl: String?
        get() = effectiveStreamUrl

    val formattedDuration: String
        get() {
            if (isLive) return "En Vivo"

            // If it's a series and has a selected episode with duration
            if (isSeriesItem) {
                val epDur = selectedEpisode?.duration
                if (epDur != null && epDur > 0L) {
                    val mins = epDur / 60
                    return if (mins > 0) "$mins min" else "$epDur seg"
                }
                val count = episodeCount
                if (count != null && count > 0) {
                    return "$count ${if (count == 1) "episodio" else "episodios"}"
                }
                return "Serie"
            }

            val dur = duration
            if (dur != null && dur > 0L) {
                val mins = dur / 60
                return if (mins > 0) "$mins min" else "$dur seg"
            }

            return ""
        }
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
    @SerialName("title") val title: String = "",
    @SerialName("description") val description: String? = null,
    @SerialName("thumbnail") val thumbnail: String? = null,
    @SerialName("duration") val duration: Long? = null,
    @SerialName("type") val type: String? = null,
    @SerialName("stream_url") val streamUrl: String? = null,
    @SerialName("file_url") val fileUrl: String? = null,
    @SerialName("embed_url") val embedUrl: String? = null
) {
    val playbackUrl: String?
        get() = streamUrl?.takeIf { it.isNotBlank() } ?: fileUrl?.takeIf { it.isNotBlank() }

    val formattedDuration: String
        get() {
            val dur = duration
            if (dur != null && dur > 0L) {
                val mins = dur / 60
                return if (mins > 0) "$mins min" else "$dur seg"
            }
            return ""
        }
}
