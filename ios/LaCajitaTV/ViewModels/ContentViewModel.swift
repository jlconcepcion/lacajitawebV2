import Foundation
import SwiftUI
import Combine

/// Caps concurrent background episode preloads so a catalog with many series
/// doesn't fire dozens of simultaneous requests at app startup.
private actor AsyncSemaphore {
    private var permits: Int
    private var waiters: [CheckedContinuation<Void, Never>] = []

    init(permits: Int) { self.permits = permits }

    func acquire() async {
        if permits > 0 {
            permits -= 1
            return
        }
        await withCheckedContinuation { waiters.append($0) }
    }

    func release() {
        if waiters.isEmpty {
            permits += 1
        } else {
            waiters.removeFirst().resume()
        }
    }
}

@MainActor
final class ContentViewModel: ObservableObject {
    @Published var feed: FeedResponse?
    @Published var selectedItem: MediaItem?
    @Published var activeTab: String = "Favoritos"
    @Published var searchQuery: String = ""
    @Published var seriesEpisodes: [String: [Episode]] = [:]
    @Published var isLoading: Bool = true
    @Published var errorMessage: String?
    @Published var isFullscreen: Bool = false
    @Published var infoModalItem: MediaItem?

    private let apiClient = APIClient.shared
    let favoritesStore = FavoritesStore.shared
    let networkMonitor = NetworkMonitor.shared
    private let episodePreloadSemaphore = AsyncSemaphore(permits: 4)

    var categories: [String] {
        let feedCats = feed?.categories.map { $0.name } ?? []
        return ["Favoritos"] + feedCats
    }

    var displayedItems: [MediaItem] {
        let baseList: [MediaItem]
        if activeTab == "Favoritos" {
            baseList = favoritesStore.favoriteItems
        } else {
            baseList = feed?.categories.first(where: { $0.name == activeTab })?.content ?? []
        }

        if !searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            let q = searchQuery.lowercased()
            return baseList.filter { $0.title.lowercased().contains(q) }
        }
        return baseList
    }

    /// Sections rendered as horizontal carousels on the main feed (finding #1):
    /// Favoritos first (when non-empty), then every backend category in order.
    var carouselSections: [(title: String, items: [MediaItem])] {
        var sections: [(title: String, items: [MediaItem])] = []
        if !favoritesStore.favoriteItems.isEmpty {
            sections.append(("Favoritos", favoritesStore.favoriteItems))
        }
        for category in feed?.categories ?? [] {
            sections.append((category.name, category.content))
        }
        return sections
    }

    /// Searches across every category and favorites, used once the tabs stop being exclusive filters.
    var searchResults: [MediaItem] {
        let q = searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !q.isEmpty else { return [] }
        let all = (feed?.categories.flatMap { $0.content } ?? []) + favoritesStore.favoriteItems
        var seen = Set<String>()
        return all.filter { seen.insert($0.id).inserted && $0.title.lowercased().contains(q) }
    }

    func loadFeed() async {
        isLoading = true
        errorMessage = nil

        do {
            let response = try await apiClient.fetchFeed()
            self.feed = response
            self.activeTab = response.categories.first?.name ?? "Favoritos"
            let initial = response.heroContent ?? response.liveFeed ?? response.categories.first?.content.first
            self.selectedItem = initial
            self.isLoading = false

            // Preload all series episodes in background, throttled via episodePreloadSemaphore.
            let allSeries = response.categories.flatMap { $0.content }.filter { $0.isSeriesItem }
            for series in allSeries {
                Task { [weak self] in
                    guard let self else { return }
                    await self.episodePreloadSemaphore.acquire()
                    await self.loadEpisodes(for: series.id)
                    if initial?.id == series.id && self.selectedItem?.selectedEpisode == nil {
                        if let firstEp = self.seriesEpisodes[series.id]?.first {
                            var updated = series
                            updated.selectedEpisode = firstEp
                            self.selectedItem = updated
                        }
                    }
                    await self.episodePreloadSemaphore.release()
                }
            }
        } catch {
            self.isLoading = false
            self.errorMessage = error.localizedDescription
        }
    }

    func selectItem(_ item: MediaItem, episode: Episode? = nil) {
        if item.isSeriesItem && episode == nil {
            if let cached = seriesEpisodes[item.id], let firstEp = cached.first {
                var updated = item
                updated.selectedEpisode = firstEp
                self.selectedItem = updated
            } else {
                self.selectedItem = item
                Task { [weak self] in
                    guard let self else { return }
                    await self.loadEpisodes(for: item.id)
                    if let firstEp = self.seriesEpisodes[item.id]?.first {
                        var updated = item
                        updated.selectedEpisode = firstEp
                        self.selectedItem = updated
                    }
                }
            }
        } else if let ep = episode {
            var updated = item
            updated.selectedEpisode = ep
            self.selectedItem = updated
        } else {
            self.selectedItem = item
        }
    }

    func loadEpisodes(for seriesId: String) async {
        if seriesEpisodes[seriesId] != nil { return }
        do {
            let eps = try await apiClient.fetchEpisodes(for: seriesId)
            self.seriesEpisodes[seriesId] = eps
        } catch {
            print("Error loading episodes for \(seriesId): \(error)")
        }
    }

    func handleEpisodeEnded() {
        guard let current = selectedItem, current.isSeriesItem else { return }
        guard let episodes = seriesEpisodes[current.id], !episodes.isEmpty else { return }

        let currentIdx = episodes.firstIndex(where: { $0.id == current.selectedEpisode?.id }) ?? -1
        let nextIdx = (currentIdx + 1) % episodes.count
        let nextEp = episodes[nextIdx]
        selectItem(current, episode: nextEp)
    }

    func toggleFavorite(_ item: MediaItem) {
        let generator = UIImpactFeedbackGenerator(style: .medium)
        generator.impactOccurred()
        favoritesStore.toggleFavorite(item)
    }
}
