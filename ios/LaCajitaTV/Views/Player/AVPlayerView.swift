import SwiftUI
import AVKit

struct AVPlayerView: UIViewControllerRepresentable {
    let videoURL: URL
    let onEnded: () -> Void
    var onError: ((String) -> Void)? = nil

    func makeCoordinator() -> Coordinator {
        Coordinator(onEnded: onEnded, onError: onError)
    }

    func makeUIViewController(context: Context) -> AVPlayerViewController {
        let player = AVPlayer(url: videoURL)
        let controller = AVPlayerViewController()
        controller.player = player
        controller.showsPlaybackControls = true
        controller.entersFullScreenWhenPlaybackBegins = false

        context.coordinator.attach(to: player, item: player.currentItem)
        player.play()
        return controller
    }

    func updateUIViewController(_ uiViewController: AVPlayerViewController, context: Context) {
        guard let player = uiViewController.player else { return }
        let currentURL = (player.currentItem?.asset as? AVURLAsset)?.url
        guard currentURL != videoURL else { return }

        let newItem = AVPlayerItem(url: videoURL)
        context.coordinator.attach(to: player, item: newItem)
        player.replaceCurrentItem(with: newItem)
        player.play()
    }

    static func dismantleUIViewController(_ uiViewController: AVPlayerViewController, coordinator: Coordinator) {
        coordinator.cleanup()
        uiViewController.player?.pause()
        uiViewController.player = nil
    }

    /// Owns the notification token and KVO observation for the *current* AVPlayerItem so they can be
    /// torn down correctly on item swap or view teardown (previously `removeObserver(self, ...)` was a
    /// no-op because `self` was never the registered observer, leaking one observer per channel change).
    final class Coordinator: NSObject {
        private let onEnded: () -> Void
        private let onError: ((String) -> Void)?
        private var endObserver: NSObjectProtocol?
        private var statusObservation: NSKeyValueObservation?

        init(onEnded: @escaping () -> Void, onError: ((String) -> Void)?) {
            self.onEnded = onEnded
            self.onError = onError
        }

        func attach(to player: AVPlayer, item: AVPlayerItem?) {
            removeObservers()

            endObserver = NotificationCenter.default.addObserver(
                forName: .AVPlayerItemDidPlayToEndTime,
                object: item,
                queue: .main
            ) { [weak self] _ in
                self?.onEnded()
            }

            statusObservation = item?.observe(\.status, options: [.new]) { [weak self] observedItem, _ in
                if observedItem.status == .failed {
                    let message = observedItem.error?.localizedDescription ?? "Error de reproducción"
                    self?.onError?(message)
                }
            }
        }

        func removeObservers() {
            if let endObserver {
                NotificationCenter.default.removeObserver(endObserver)
            }
            endObserver = nil
            statusObservation?.invalidate()
            statusObservation = nil
        }

        func cleanup() {
            removeObservers()
        }

        deinit {
            removeObservers()
        }
    }
}
