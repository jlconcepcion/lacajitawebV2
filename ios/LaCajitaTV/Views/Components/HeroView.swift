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
                        .frame(width: 60, height: 60)
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                    }

                    VStack(alignment: .leading, spacing: 2) {
                        Text(currentItem.formattedDuration)
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundColor(currentItem.isLive ? LCColor.liveRed : LCColor.primaryPurple)

                        Text(currentItem.title)
                            .font(BrandFont.bold(18))
                            .foregroundColor(.white)
                            .lineLimit(1)

                        Button {
                            onOpenInfo(currentItem)
                        } label: {
                            HStack(spacing: 4) {
                                Image(systemName: "play.fill")
                                    .font(.system(size: 11))
                                Text("Ver ahora")
                                    .font(.system(size: 13, weight: .semibold))
                            }
                            .foregroundColor(LCColor.primaryPurple)
                        }
                    }

                    Spacer()

                    HStack(spacing: 8) {
                        Button {
                            onToggleFavorite(currentItem)
                        } label: {
                            Image(systemName: isFavorite ? "heart.fill" : "heart")
                                .font(.system(size: 18))
                                .foregroundColor(isFavorite ? LCColor.secondaryPink : .gray)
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
                .padding(.vertical, 14)
                .background(LCColor.surfaceDark)
                .id(currentItem.id)
                .transition(.opacity)
                .animation(.easeInOut(duration: 0.2), value: currentItem.id)
            }
        }
    }
}
