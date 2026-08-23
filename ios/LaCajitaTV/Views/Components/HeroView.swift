import SwiftUI

struct HeroView: View {
    let item: MediaItem?
    let isFavorite: Bool
    let isFullscreen: Bool
    let onToggleFavorite: (MediaItem) -> Void
    let onOpenInfo: (MediaItem) -> Void
    let onToggleFullscreen: () -> Void
    let onEnded: () -> Void

    var body: some View {
        VStack(spacing: 0) {
            PlaybackContainerView(
                item: item,
                isFullscreen: isFullscreen,
                onToggleFullscreen: onToggleFullscreen,
                onEnded: onEnded
            )

            if !isFullscreen, let currentItem = item {
                HStack(spacing: 12) {
                    if let thumbStr = currentItem.thumbnail, let thumbURL = URL(string: thumbStr) {
                        AsyncImage(url: thumbURL) { image in
                            image
                                .resizable()
                                .aspectRatio(contentMode: .fill)
                        } placeholder: {
                            Color.gray.opacity(0.3)
                        }
                        .frame(width: 44, height: 44)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                    }

                    VStack(alignment: .leading, spacing: 2) {
                        Text(currentItem.formattedDuration)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(currentItem.isLive ? .red : Color(red: 0.22, green: 0.74, blue: 0.97))

                        Text(currentItem.title)
                            .font(.system(size: 15, weight: .bold))
                            .foregroundColor(.white)
                            .lineLimit(1)
                    }

                    Spacer()

                    HStack(spacing: 8) {
                        Button {
                            onToggleFavorite(currentItem)
                        } label: {
                            Image(systemName: isFavorite ? "heart.fill" : "heart")
                                .font(.system(size: 18))
                                .foregroundColor(isFavorite ? Color(red: 0.96, green: 0.25, blue: 0.37) : .gray)
                        }

                        Button {
                            onOpenInfo(currentItem)
                        } label: {
                            Image(systemName: "info.circle")
                                .font(.system(size: 18))
                                .foregroundColor(.gray)
                        }
                    }
                }
                .padding(.horizontal, 16)
                .padding(.vertical, 12)
                .background(Color(red: 0.12, green: 0.16, blue: 0.23))
            }
        }
    }
}
