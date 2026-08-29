import SwiftUI

struct HeaderView: View {
    let favCount: Int

    var body: some View {
        HStack {
            HStack(spacing: 2) {
                Text("LaCajita")
                    .font(BrandFont.extraBold(20))
                    .foregroundColor(.white)
                Text("TV")
                    .font(BrandFont.extraBold(20))
                    .foregroundColor(LCColor.primaryPurple)
            }

            Spacer()

            if favCount > 0 {
                ZStack {
                    Circle()
                        .fill(LCColor.secondaryPink)
                        .frame(width: 22, height: 22)
                    Text("\(favCount)")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(.white)
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(LCColor.backgroundDark)
    }
}
