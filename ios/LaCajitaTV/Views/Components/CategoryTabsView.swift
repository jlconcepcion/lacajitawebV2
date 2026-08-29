import SwiftUI

struct CategoryTabsView: View {
    let categories: [String]
    let activeCategory: String
    let favCount: Int
    let onSelect: (String) -> Void

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(categories, id: \.self) { category in
                    CategoryTabButton(
                        category: category,
                        isActive: activeCategory == category,
                        favCount: favCount,
                        onSelect: onSelect
                    )
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
        }
    }
}

private struct CategoryTabButton: View {
    let category: String
    let isActive: Bool
    let favCount: Int
    let onSelect: (String) -> Void

    @FocusState private var isFocused: Bool

    var body: some View {
        let isFavTab = category == "Favoritos"

        Button {
            let generator = UIImpactFeedbackGenerator(style: .light)
            generator.impactOccurred()
            onSelect(category)
        } label: {
            HStack(spacing: 6) {
                Text(category)
                    .font(.system(size: 13, weight: isActive ? .bold : .medium))
                    .foregroundColor(LCColor.textPrimary)

                if isFavTab && favCount > 0 {
                    Text("\(favCount)")
                        .font(.system(size: 10, weight: .bold))
                        .foregroundColor(isActive ? LCColor.primaryPurple : .white)
                        .padding(.horizontal, 5)
                        .padding(.vertical, 2)
                        .background(isActive ? LCColor.backgroundDark : LCColor.secondaryPink)
                        .clipShape(Capsule())
                }
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 8)
            .background(isActive ? LCColor.primaryPurple : LCColor.surfaceElevated)
            .clipShape(Capsule())
            .overlay(
                Capsule().stroke(isFocused ? LCColor.primaryPurple : Color.clear, lineWidth: 2)
            )
        }
        .focused($isFocused)
        .scaleEffect(isFocused ? 1.08 : 1.0)
        .animation(.easeOut(duration: 0.15), value: isFocused)
    }
}
