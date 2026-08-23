import Foundation
import Combine

@MainActor
final class FavoritesStore: ObservableObject {
    static let shared = FavoritesStore()

    private let idsKey = "lacajita_fav_ids"
    private let itemsKey = "lacajita_fav_items"

    @Published var favoriteIds: Set<String> = []
    @Published var favoriteItems: [MediaItem] = []

    init() {
        loadFavorites()
    }

    private func loadFavorites() {
        if let storedIds = UserDefaults.standard.stringArray(forKey: idsKey) {
            self.favoriteIds = Set(storedIds)
        }

        if let data = UserDefaults.standard.data(forKey: itemsKey) {
            do {
                self.favoriteItems = try JSONDecoder().decode([MediaItem].self, from: data)
            } catch {
                self.favoriteItems = []
            }
        }
    }

    func isFavorite(_ id: String) -> Bool {
        favoriteIds.contains(id)
    }

    func toggleFavorite(_ item: MediaItem) {
        if favoriteIds.contains(item.id) {
            favoriteIds.remove(item.id)
            favoriteItems.removeAll { $0.id == item.id }
        } else {
            favoriteIds.insert(item.id)
            favoriteItems.removeAll { $0.id == item.id }
            favoriteItems.append(item)
        }

        saveFavorites()
    }

    private func saveFavorites() {
        UserDefaults.standard.set(Array(favoriteIds), forKey: idsKey)

        do {
            let data = try JSONEncoder().encode(favoriteItems)
            UserDefaults.standard.set(data, forKey: itemsKey)
        } catch {
            print("Error saving favorite items: \(error)")
        }
    }
}
