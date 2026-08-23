import SwiftUI

struct SkeletonView: View {
    @State private var isAnimating = false

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            // Hero Video placeholder
            Rectangle()
                .fill(Color(red: 0.12, green: 0.16, blue: 0.23))
                .aspectRatio(16/9, contentMode: .fit)
                .opacity(isAnimating ? 0.5 : 1.0)

            // Tabs placeholder
            HStack(spacing: 8) {
                ForEach(0..<4, id: \.self) { _ in
                    Capsule()
                        .fill(Color(red: 0.20, green: 0.25, blue: 0.33))
                        .frame(width: 80, height: 34)
                        .opacity(isAnimating ? 0.5 : 1.0)
                }
            }
            .padding(.horizontal, 16)

            // Rows placeholder
            VStack(spacing: 8) {
                ForEach(0..<5, id: \.self) { _ in
                    RoundedRectangle(cornerRadius: 12)
                        .fill(Color(red: 0.12, green: 0.16, blue: 0.23))
                        .frame(height: 70)
                        .opacity(isAnimating ? 0.5 : 1.0)
                        .padding(.horizontal, 16)
                }
            }

            Spacer()
        }
        .background(Color(red: 0.06, green: 0.09, blue: 0.16).ignoresSafeArea())
        .onAppear {
            withAnimation(Animation.easeInOut(duration: 0.8).repeatForever(autoreverses: true)) {
                isAnimating = true
            }
        }
    }
}
