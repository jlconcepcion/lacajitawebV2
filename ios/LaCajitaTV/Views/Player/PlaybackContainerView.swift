import SwiftUI

struct PlaybackContainerView: View {
    let item: MediaItem?
    let isFullscreen: Bool
    let onToggleFullscreen: () -> Void
    let onEnded: () -> Void

    @State private var playbackErrorMessage: String?

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.black

            if let currentItem = item {
                if let streamStr = currentItem.effectiveStreamUrl, let streamURL = URL(string: streamStr) {
                    AVPlayerView(
                        videoURL: streamURL,
                        onEnded: onEnded,
                        onError: { message in playbackErrorMessage = message }
                    )

                    if let playbackErrorMessage {
                        VStack(spacing: 8) {
                            Text("No se pudo reproducir este contenido")
                                .foregroundColor(.white)
                            Text(playbackErrorMessage)
                                .font(.caption)
                                .foregroundColor(.white.opacity(0.7))
                        }
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Color.black)
                    }
                } else if let embedStr = currentItem.effectiveEmbedUrl, !embedStr.isEmpty {
                    WebEmbedView(embedContent: embedStr)
                } else if let thumbStr = currentItem.thumbnail, let thumbURL = URL(string: thumbStr) {
                    AsyncImage(url: thumbURL) { image in
                        image
                            .resizable()
                            .aspectRatio(contentMode: .fit)
                    } placeholder: {
                        Color(red: 0.12, green: 0.16, blue: 0.23)
                    }
                }
            }

            // Top-left LIVE badge
            if item?.isLive == true {
                Text("LIVE")
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(.white)
                    .padding(.horizontal, 6)
                    .padding(.vertical, 3)
                    .background(Color.red)
                    .cornerRadius(4)
                    .padding(12)
            }

            // Top-right Fullscreen Button
            HStack {
                Spacer()
                Button(action: onToggleFullscreen) {
                    Image(systemName: isFullscreen ? "arrow.down.right.and.arrow.up.left" : "arrow.up.left.and.arrow.down.right")
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(.white)
                        .padding(8)
                        .background(Color.black.opacity(0.6))
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                }
                .padding(12)
            }
        }
        .aspectRatio(16/9, contentMode: isFullscreen ? .fill : .fit)
        .onChange(of: item?.id) { _ in
            playbackErrorMessage = nil
        }
    }
}
