import SwiftUI

struct HeaderView: View {
    let favCount: Int

    var body: some View {
        HStack {
            HStack(spacing: 2) {
                Text("LaCajita")
                    .font(.system(size: 20, weight: .black))
                    .foregroundColor(.white)
                Text("TV")
                    .font(.system(size: 20, weight: .black))
                    .foregroundColor(Color(red: 0.22, green: 0.74, blue: 0.97))
            }

            Spacer()

            if favCount > 0 {
                ZStack {
                    Circle()
                        .fill(Color(red: 0.96, green: 0.25, blue: 0.37))
                        .frame(width: 22, height: 22)
                    Text("\(favCount)")
                        .font(.system(size: 11, weight: .bold))
                        .foregroundColor(.white)
                }
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
        .background(Color(red: 0.06, green: 0.09, blue: 0.16))
    }
}
