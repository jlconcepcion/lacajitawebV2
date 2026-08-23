import SwiftUI

struct MainView: View {
    @StateObject private var viewModel = ContentViewModel()
    @Environment(\.horizontalSizeClass) private var horizontalSizeClass

    var body: some View {
        ZStack {
            Color(red: 0.06, green: 0.09, blue: 0.16)
                .ignoresSafeArea()

            if viewModel.isLoading {
                SkeletonView()
            } else if let error = viewModel.errorMessage, viewModel.feed == nil {
                VStack(spacing: 16) {
                    Text("⚠️")
                        .font(.system(size: 48))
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
                        .foregroundColor(Color(red: 0.06, green: 0.09, blue: 0.16))
                        .padding(.horizontal, 20)
                        .padding(.vertical, 10)
                        .background(Color(red: 0.22, green: 0.74, blue: 0.97))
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
                        CategoryTabsView(
                            categories: viewModel.categories,
                            activeCategory: viewModel.activeTab,
                            favCount: viewModel.favoritesStore.favoriteIds.count,
                            onSelect: { cat in
                                viewModel.activeTab = cat
                                viewModel.searchQuery = ""
                            }
                        )

                        SearchBarView(text: $viewModel.searchQuery)

                        let items = viewModel.displayedItems
                        let isFavTab = viewModel.activeTab == "Favoritos"

                        if items.isEmpty {
                            VStack(spacing: 12) {
                                Spacer()
                                if isFavTab && viewModel.searchQuery.isEmpty {
                                    Image(systemName: "heart")
                                        .font(.system(size: 40))
                                        .foregroundColor(.gray)
                                    Text("Aún no tienes favoritos")
                                        .font(.system(size: 16, weight: .bold))
                                        .foregroundColor(.white)
                                    Text("Toca el corazón en cualquier canal o programa para guardarlo aquí.")
                                        .font(.system(size: 13))
                                        .foregroundColor(.gray)
                                        .multilineTextAlignment(.center)
                                        .padding(.horizontal, 32)
                                } else {
                                    Image(systemName: "magnifyingglass")
                                        .font(.system(size: 40))
                                        .foregroundColor(.gray)
                                    Text("No se encontraron resultados")
                                        .font(.system(size: 16, weight: .bold))
                                        .foregroundColor(.white)
                                    Text("Intenta con otra búsqueda.")
                                        .font(.system(size: 13))
                                        .foregroundColor(.gray)
                                }
                                Spacer()
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                        } else {
                            ScrollView {
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(viewModel.searchQuery.isEmpty ? viewModel.activeTab : "Resultados para \"\(viewModel.searchQuery)\"")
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
                                            ForEach(items) { item in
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
                                        .padding(.horizontal, 8)
                                    } else {
                                        LazyVStack(alignment: .leading, spacing: 0) {
                                            ForEach(items) { item in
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
                                    }
                                }
                                .padding(.bottom, 24)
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
}
