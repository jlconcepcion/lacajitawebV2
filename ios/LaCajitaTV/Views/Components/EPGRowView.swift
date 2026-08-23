import SwiftUI

struct EPGRowView: View {
    let item: MediaItem
    let episodes: [Episode]?
    let isSelected: Bool
    let selectedEpisodeId: String?
    let isFavorite: Bool
    let onSelect: (MediaItem, Episode?) -> Void
    let onToggleFavorite: (MediaItem) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Button {
                let generator = UIImpactFeedbackGenerator(style: .light)
                generator.impactOccurred()
                onSelect(item, nil)
            } label: {
                HStack(spacing: 12) {
                    // Thumbnail
                    ZStack(alignment: .topLeading) {
                        if let thumbStr = item.thumbnail, let thumbURL = URL(string: thumbStr) {
                            AsyncImage(url: thumbURL) { image in
                                image
                                    .resizable()
                                    .aspectRatio(contentMode: .fill)
                            } placeholder: {
                                Color.gray.opacity(0.3)
                            }
                            .frame(width: 80, height: 50)
                            .clipShape(RoundedRectangle(cornerRadius: 8))
                        } else {
                            Color.gray.opacity(0.3)
                                .frame(width: 80, height: 50)
                                .clipShape(RoundedRectangle(cornerRadius: 8))
                        }

                        if item.isLive {
                            Text("LIVE")
                                .font(.system(size: 8, weight: .bold))
                                .foregroundColor(.white)
                                .padding(.horizontal, 4)
                                .padding(.vertical, 1)
                                .background(Color.red)
                                .cornerRadius(3)
                                .padding(3)
                        }
                    }

                    // Metadata
                    VStack(alignment: .leading, spacing: 3) {
                        Text(item.title)
                            .font(.system(size: 14, weight: .bold))
                            .foregroundColor(.white)
                            .lineLimit(1)

                        HStack(spacing: 6) {
                            if let cat = item.category, !cat.isEmpty {
                                Text(cat)
                                    .font(.system(size: 11))
                                    .foregroundColor(Color.gray)
                            }

                            if !item.formattedDuration.isEmpty {
                                Text("•  \(item.formattedDuration)")
                                    .font(.system(size: 11, weight: item.isLive ? .bold : .regular))
                                    .foregroundColor(item.isLive ? .red : .gray)
                            }

                            if item.isSeriesItem {
                                Text("SERIE")
                                    .font(.system(size: 9, weight: .bold))
                                    .foregroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
                                    .padding(.horizontal, 4)
                                    .padding(.vertical, 1)
                                    .background(Color(red: 0.22, green: 0.74, blue: 0.97).opacity(0.2))
                                    .cornerRadius(3)
                            }
                        }
                    }

                    Spacer()

                    // Favorite Button
                    Button {
                        onToggleFavorite(item)
                    } label: {
                        Image(systemName: isFavorite ? "heart.fill" : "heart")
                            .font(.system(size: 16))
                            .foregroundColor(isFavorite ? Color(red: 0.96, green: 0.25, blue: 0.37) : .gray)
                            .padding(8)
                    }
                }
            }
            .buttonStyle(PlainButtonStyle())

            // Series Episode chips
            if item.isSeriesItem {
                if let eps = episodes, !eps.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("Episodios disponibles (\(eps.count)):")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundColor(.gray)

                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack(spacing: 6) {
                                ForEach(Array(eps.enumerated()), id: \.element.id) { idx, ep in
                                    let isEpSelected = isSelected && selectedEpisodeId == ep.id

                                    Button {
                                        let generator = UIImpactFeedbackGenerator(style: .light)
                                        generator.impactOccurred()
                                        onSelect(item, ep)
                                    } label: {
                                        HStack(spacing: 4) {
                                            if isEpSelected {
                                                Image(systemName: "play.fill")
                                                    .font(.system(size: 8))
                                            }
                                            Text(ep.title.isEmpty ? "Episodio \(ep.episodeNumber ?? idx + 1)" : ep.title)
                                                .font(.system(size: 11, weight: isEpSelected ? .bold : .regular))
                                        }
                                        .padding(.horizontal, 8)
                                        .padding(.vertical, 4)
                                        .foregroundColor(isEpSelected ? Color(red: 0.06, green: 0.09, blue: 0.16) : .white)
                                        .background(isEpSelected ? Color(red: 0.22, green: 0.74, blue: 0.97) : Color(red: 0.20, green: 0.25, blue: 0.33))
                                        .cornerRadius(6)
                                    }
                                }
                            }
                        }
                    }
                } else {
                    Text(isSelected ? "Cargando episodios..." : "Toca para ver episodios")
                        .font(.system(size: 11))
                        .foregroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
                }
            }
        }
        .padding(12)
        .background(isSelected ? Color(red: 0.20, green: 0.25, blue: 0.33) : Color(red: 0.09, green: 0.13, blue: 0.20))
        .overlay(
            RoundedRectangle(cornerRadius: 12)
                .stroke(isSelected ? Color(red: 0.22, green: 0.74, blue: 0.97) : Color.white.opacity(0.08), lineWidth: 1)
        )
        .cornerRadius(12)
        .padding(.horizontal, 16)
        .padding(.vertical, 4)
    }
}
