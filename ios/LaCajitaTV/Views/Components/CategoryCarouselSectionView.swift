import SwiftUI

/// One horizontally-scrolling category row inside the main feed, per UI_UX_REVIEW.md
/// finding #1: categories are stacked vertically (one per section) instead of a single
/// tab-filtered list, matching Pluto TV/Tubi/Xumo/Samsung TV Plus.
struct CategoryCarouselSectionView: View {
    let title: String
    let items: [MediaItem]
    let selectedItemId: String?
    let favoriteIds: Set<String>
    let onSelect: (MediaItem) -> Void
    let onToggleFavorite: (MediaItem) -> Void

    var body: some View {
        if !items.isEmpty {
            VStack(alignment: .leading, spacing: 0) {
                Text(title)
                    .font(BrandFont.bold(18))
                    .foregroundColor(.white)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 8)

                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 12) {
                        ForEach(items) { item in
                            CarouselCardView(
                                item: item,
                                isSelected: selectedItemId == item.id,
                                isFavorite: favoriteIds.contains(item.id),
                                onSelect: { onSelect(item) },
                                onToggleFavorite: { onToggleFavorite(item) }
                            )
                        }
                    }
                    .padding(.horizontal, 16)
                }
            }
            .padding(.vertical, 8)
            .id("section-\(title)")
        }
    }
}
