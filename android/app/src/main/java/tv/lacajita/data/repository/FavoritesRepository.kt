package tv.lacajita.data.repository

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.core.stringSetPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import tv.lacajita.data.model.MediaItem

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "lacajita_preferences")

class FavoritesRepository(private val context: Context) {

    private val json = Json { ignoreUnknownKeys = true; isLenient = true }

    companion object {
        private val KEY_FAV_IDS = stringSetPreferencesKey("fav_ids")
        private val KEY_FAV_ITEMS = stringPreferencesKey("fav_items_json")
    }

    val favoriteIdsFlow: Flow<Set<String>> = context.dataStore.data.map { preferences ->
        preferences[KEY_FAV_IDS] ?: emptySet()
    }

    val favoriteItemsFlow: Flow<List<MediaItem>> = context.dataStore.data.map { preferences ->
        val jsonStr = preferences[KEY_FAV_ITEMS]
        if (!jsonStr.isNullOrBlank()) {
            try {
                json.decodeFromString<List<MediaItem>>(jsonStr)
            } catch (e: Exception) {
                emptyList()
            }
        } else {
            emptyList()
        }
    }

    suspend fun toggleFavorite(item: MediaItem) {
        context.dataStore.edit { preferences ->
            val currentIds = (preferences[KEY_FAV_IDS] ?: emptySet()).toMutableSet()
            val currentJson = preferences[KEY_FAV_ITEMS]
            val currentItems: MutableList<MediaItem> = try {
                if (!currentJson.isNullOrBlank()) {
                    json.decodeFromString<List<MediaItem>>(currentJson).toMutableList()
                } else {
                    mutableListOf()
                }
            } catch (e: Exception) {
                mutableListOf()
            }

            if (currentIds.contains(item.id)) {
                currentIds.remove(item.id)
                currentItems.removeAll { it.id == item.id }
            } else {
                currentIds.add(item.id)
                currentItems.removeAll { it.id == item.id }
                currentItems.add(item)
            }

            preferences[KEY_FAV_IDS] = currentIds
            preferences[KEY_FAV_ITEMS] = json.encodeToString(currentItems)
        }
    }
}
