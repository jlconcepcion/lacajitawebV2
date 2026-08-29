import SwiftUI

struct MainView: View {
    @StateObject private var viewModel = ContentViewModel()
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    var body: some View {
        ZStack {
            LCColor.backgroundDark
                .ignoresSafeArea()

            if viewModel.isLoading {
                SkeletonView()
            } else if let error = viewModel.errorMessage, viewModel.feed == nil {
                VStack(spacing: 16) {
                    Image(systemName: "cloud.slash")
                        .font(.system(size: 44))
                        .foregroundColor(LCColor.liveRed)
                    Text("Error al cargar contenido")
                        .font(.headline)
                        .foregroundColor(.white)
                    Text(error)
                        .font(.subheadline)
                        .foregroundColor(.gray)
                        .multilineTextAlignment(.center)
                        .padding(.horizontal, 32)
                    Button {
                        Task {
                            await viewModel.loadFeed()
                        }
                    } label: {
                        HStack {
                            Image(systemName: "arrow.clockwise")
                            Text("Reintentar")
                        }
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(LCColor.textPrimary)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 10)
                        .background(LCColor.primaryPurple)
                        .cornerRadius(8)
                    }
                }
            } else {
                VStack(spacing: 0) {
                    OfflineBannerView(isConnected: viewModel.networkMonitor.isConnected)

                    if !viewModel.isFullscreen {
                        HeaderView(favCount: viewModel.favoritesStore.favoriteIds.count)
                    }

                    HeroView(
                        item: viewModel.selectedItem,
                        isFavorite: viewModel.selectedItem != nil && viewModel.favoritesStore.isFavorite(viewModel.selectedItem!.id),
                        isFullscreen: viewModel.isFullscreen,
                        onToggleFavorite: { item in
                            viewModel.toggleFavorite(item)
                        },
                        onOpenInfo: { item in
                            viewModel.infoModalItem = item
                        },
                        onToggleFullscreen: {
                            withAnimation {
                                viewModel.isFullscreen.toggle()
                            }
                        },
                        onEnded: {
                            viewModel.handleEpisodeEnded()
                        }
                    )

                    if !viewModel.isFullscreen {
                        ScrollViewReader { proxy in
                            CategoryTabsView(
                                categories: viewModel.categories,
                                activeCategory: viewModel.activeTab,
                                favCount: viewModel.favoritesStore.favoriteIds.count,
                                onSelect: { cat in
                                    viewModel.activeTab = cat
                                    // Tabs are a scroll shortcut, not an exclusive filter (finding #1):
                                    // jump the carousel list to that category's section instead of
                                    // replacing content.
                                    withAnimation {
                                        proxy.scrollTo("section-\(cat)", anchor: .top)
                                    }
                                }
                            )

                            SearchBarView(text: $viewModel.searchQuery)

                            let isSearching = !viewModel.searchQuery.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                            let searchResults = viewModel.searchResults
                            let sections = viewModel.carouselSections

                            if isSearching && searchResults.isEmpty {
                                emptyState(
                                    systemImage: "magnifyingglass",
                                    title: "No se encontraron resultados",
                                    subtitle: "Intenta con otra búsqueda."
                                )
                            } else if !isSearching && sections.isEmpty {
                                emptyState(
                                    systemImage: "heart",
                                    title: "Aún no tienes favoritos",
                                    subtitle: "Toca el corazón en cualquier canal o programa para guardarlo aquí."
                                )
                            } else if isSearching {
                                // Cross-category search results: flat list (a carousel-per-match
                                // makes no sense here).
                                ScrollView {
                                    VStack(alignment: .leading, spacing: 0) {
                                        Text("Resultados para \"\(viewModel.searchQuery)\"")
                                            .font(.system(size: 14, weight: .bold))
                                            .foregroundColor(.white)
                                            .padding(.horizontal, 16)
                                            .padding(.vertical, 8)

                                        // iPad/regular width: multi-column grid instead of a single
                                        // full-width column stretched across a much wider screen.
                                        if horizontalSizeClass == .regular {
                                            LazyVGrid(
                                                columns: [GridItem(.adaptive(minimum: 420, maximum: 560), spacing: 8)],
                                                spacing: 8
                                            ) {
                                                ForEach(searchResults) { item in
                                                    searchResultRow(item)
                                                }
                                            }
                                            .padding(.horizontal, 8)
                                        } else {
                                            LazyVStack(alignment: .leading, spacing: 0) {
                                                ForEach(searchResults) { item in
                                                    searchResultRow(item)
                                                }
                                            }
                                        }
                                    }
                                    .padding(.bottom, 24)
                                }
                            } else {
                                // Main browse: every category stacked as its own horizontal
                                // carousel (finding #1), with the tabs above acting as a
                                // jump-to-section shortcut rather than a filter.
                                ScrollView {
                                    LazyVStack(alignment: .leading, spacing: 0) {
                                        ForEach(sections, id: \.title) { section in
                                            CategoryCarouselSectionView(
                                                title: section.title,
                                                items: section.items,
                                                selectedItemId: viewModel.selectedItem?.id,
                                                favoriteIds: viewModel.favoritesStore.favoriteIds,
                                                onSelect: { selectedItem in
                                                    viewModel.selectItem(selectedItem)
                                                },
                                                onToggleFavorite: { favItem in
                                                    viewModel.toggleFavorite(favItem)
                                                }
                                            )
                                        }
                                    }
                                    .padding(.bottom, 24)
                                }
                            }
                        }
                    }
                }
            }
        }
        .sheet(item: $viewModel.infoModalItem) { item in
            InfoSheetView(item: item)
        }
        .task {
            await viewModel.loadFeed()
        }
    }

    @ViewBuilder
    private func emptyState(systemImage: String, title: String, subtitle: String) -> some View {
        VStack(spacing: 12) {
            Spacer()
            Image(systemName: systemImage)
                .font(.system(size: 40))
                .foregroundColor(.gray)
            Text(title)
                .font(.system(size: 16, weight: .bold))
                .foregroundColor(.white)
            Text(subtitle)
                .font(.system(size: 13))
                .foregroundColor(.gray)
                .multilineTextAlignment(.center)
                .padding(.horizontal, 32)
            Spacer()
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    @ViewBuilder
    private func searchResultRow(_ item: MediaItem) -> some View {
        EPGRowView(
            item: item,
            episodes: viewModel.seriesEpisodes[item.id],
            isSelected: viewModel.selectedItem?.id == item.id,
            selectedEpisodeId: viewModel.selectedItem?.selectedEpisode?.id,
            isFavorite: viewModel.favoritesStore.isFavorite(item.id),
            onSelect: { selectedItem, ep in
                viewModel.selectItem(selectedItem, episode: ep)
            },
            onToggleFavorite: { favItem in
                viewModel.toggleFavorite(favItem)
            }
        )
    }
}
