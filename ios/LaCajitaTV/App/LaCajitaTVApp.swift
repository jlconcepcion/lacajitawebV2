import AVFoundation
import SwiftUI

@main
struct LaCajitaTVApp: App {
    init() {
        // Required for the declared `audio` UIBackgroundMode to actually keep
        // playback alive when the app moves to the background / screen locks.
        do {
            try AVAudioSession.sharedInstance().setCategory(.playback, mode: .moviePlayback)
            try AVAudioSession.sharedInstance().setActive(true)
        } catch {
            print("AVAudioSession configuration failed: \(error.localizedDescription)")
        }
    }

    var body: some Scene {
        WindowGroup {
            MainView()
                .preferredColorScheme(.dark)
        }
    }
}
