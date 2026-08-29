import SwiftUI

struct OfflineBannerView: View {
    let isConnected: Bool

    var body: some View {
        if !isConnected {
            HStack {
                Image(systemName: "wifi.slash")
                    .font(.system(size: 12, weight: .bold))
                Text("Sin conexión a internet. Verificando red...")
                    .font(.system(size: 12, weight: .bold))
            }
            .foregroundColor(.white)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 6)
            .background(LCColor.liveRed)
            .transition(.move(edge: .top).combined(with: .opacity))
        }
    }
}
