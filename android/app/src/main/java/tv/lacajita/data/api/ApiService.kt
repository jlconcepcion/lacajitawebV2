package tv.lacajita.data.api

import retrofit2.http.GET
import retrofit2.http.Headers
import retrofit2.http.Query
import tv.lacajita.data.model.EpisodesResponse
import tv.lacajita.data.model.FeedResponse

interface ApiService {

    @Headers("Accept: application/json")
    @GET("feed.php")
    suspend fun getFeed(
        @Query("church") churchId: String = "141"
    ): FeedResponse

    @Headers("Accept: application/json")
    @GET("episodes.php")
    suspend fun getEpisodes(
        @Query("church") churchId: String = "141",
        @Query("series_id") seriesId: String
    ): EpisodesResponse
}
