import SwiftUI

/// Carousel-sized card (~160x90pt) used inside CategoryCarouselSectionView, per
/// UI_UX_REVIEW.md finding #2 — the previous 80x50pt EPGRowView thumbnail read as
/// an icon rather than a poster.
struct CarouselCardView: View {
    let item: MediaItem
    let isSelected: Bool
    let isFavorite: Bool
    let onSelect: () -> Void
    let onToggleFavorite: () -> Void

    @FocusState private var isFocused: Bool

    var body: some View {
        Button(action: onSelect) {
            VStack(alignment: .leading, spacing: 6) {
                ZStack(alignment: .topLeading) {
                    if let thumbStr = item.thumbnail, let thumbURL = URL(string: thumbStr) {
                        AsyncImage(url: thumbURL) { image in
                            image
                                .resizable()
                                .aspectRatio(contentMode: .fill)
                        } placeholder: {
                            LCColor.surfaceElevated
                        }
                    } else {
                        LCColor.surfaceElevated
                    }

                    if item.isLive {
                        Text("LIVE")
                            .font(.system(size: 9, weight: .bold))
                            .foregroundColor(.white)
                            .padding(.horizontal, 5)
                            .padding(.vertical, 2)
                            .background(LCColor.liveRed)
                            .cornerRadius(4)
                            .padding(6)
                    }

                    HStack {
                        Spacer()
                        Button(action: onToggleFavorite) {
                            Image(systemName: isFavorite ? "heart.fill" : "heart")
                                .font(.system(size: 14))
                                .foregroundColor(isFavorite ? LCColor.secondaryPink : .white)
                                .padding(6)
                        }
                    }
                }
                .frame(width: 160, height: 90)
                .clipShape(RoundedRectangle(cornerRadius: 10))
                .overlay(
                    RoundedRectangle(cornerRadius: 10)
                        .stroke(isSelected ? LCColor.primaryPurple : Color.clear, lineWidth: 1)
                )

                Text(item.title)
                    .font(BrandFont.semiBold(13))
                    .foregroundColor(.white)
                    .lineLimit(1)

                if !item.formattedDuration.isEmpty {
                    Text(item.formattedDuration)
                        .font(.system(size: 11))
                        .foregroundColor(item.isLive ? LCColor.liveRed : LCColor.textMuted)
                }
            }
            .frame(width: 160, alignment: .leading)
        }
        .buttonStyle(PlainButtonStyle())
        .focused($isFocused)
        .scaleEffect(isFocused ? 1.08 : 1.0)
        .animation(.easeOut(duration: 0.15), value: isFocused)
    }
}
