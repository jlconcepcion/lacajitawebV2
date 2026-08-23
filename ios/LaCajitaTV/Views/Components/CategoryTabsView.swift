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
                    let isActive = activeCategory == category
                    let isFavTab = category == "Favoritos"

                    Button {
                        let generator = UIImpactFeedbackGenerator(style: .light)
                        generator.impactOccurred()
                        onSelect(category)
                    } label: {
                        HStack(spacing: 6) {
                            Text(category)
                                .font(.system(size: 13, weight: isActive ? .bold : .medium))
                                .foregroundColor(isActive ? Color(red: 0.06, green: 0.09, blue: 0.16) : .white)

                            if isFavTab && favCount > 0 {
                                Text("\(favCount)")
                                    .font(.system(size: 10, weight: .bold))
                                    .foregroundColor(isActive ? Color(red: 0.22, green: 0.74, blue: 0.97) : .white)
                                    .padding(.horizontal, 5)
                                    .padding(.vertical, 2)
                                    .background(isActive ? Color(red: 0.06, green: 0.09, blue: 0.16) : Color(red: 0.96, green: 0.25, blue: 0.37))
                                    .clipShape(Capsule())
                            }
                        }
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(isActive ? Color(red: 0.22, green: 0.74, blue: 0.97) : Color(red: 0.20, green: 0.25, blue: 0.33))
                        .clipShape(Capsule())
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.vertical, 8)
        }
    }
}
