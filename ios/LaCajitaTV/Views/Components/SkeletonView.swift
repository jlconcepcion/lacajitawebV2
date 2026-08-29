import SwiftUI

struct SkeletonView: View {
    @State private var isAnimating = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            // Hero Video placeholder
            Rectangle()
                .fill(LCColor.surfaceDark)
                .aspectRatio(16/9, contentMode: .fit)
                .opacity(isAnimating ? 0.5 : 1.0)

            // Tabs placeholder
            HStack(spacing: 8) {
                ForEach(0..<4, id: \.self) { _ in
                    Capsule()
                        .fill(LCColor.surfaceElevated)
                        .frame(width: 80, height: 34)
                        .opacity(isAnimating ? 0.5 : 1.0)
                }
            }
            .padding(.horizontal, 16)

            // Rows placeholder
            VStack(spacing: 8) {
                ForEach(0..<5, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: 12)
                        .fill(LCColor.surfaceDark)
                        .frame(height: 70)
                        .opacity(isAnimating ? 0.5 : 1.0)
                        .padding(.horizontal, 16)
                }
            }

            Spacer()
        }
        .background(LCColor.backgroundDark.ignoresSafeArea())
        .onAppear {
            withAnimation(Animation.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) {
                isAnimating = true
            }
        }
    }
}
