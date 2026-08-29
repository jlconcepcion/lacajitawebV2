import SwiftUI

struct InfoSheetView: View {
    let item: MediaItem
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    if let thumbStr = item.thumbnail, let thumbURL = URL(string: thumbStr) {
                        AsyncImage(url: thumbURL) { image in
                            image
                                .resizable()
                                .aspectRatio(contentMode: .fill)
                        } placeholder: {
                            Color.gray.opacity(0.3)
                        }
                        .frame(maxWidth: .infinity)
                        .frame(height: 200)
                        .clipShape(RoundedRectangle(cornerRadius: 12))
                    }

                    Text(item.title)
                        .font(BrandFont.bold(20))
                        .foregroundColor(.white)

                    HStack(spacing: 8) {
                        if let cat = item.category, !cat.isEmpty {
                            Text(cat)
                                .font(.system(size: 12, weight: .semibold))
                                .foregroundColor(LCColor.primaryPurple)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(LCColor.surfaceElevated)
                                .cornerRadius(6)
                        }

                        if !item.formattedDuration.isEmpty {
                            Text(item.formattedDuration)
                                .font(.system(size: 12, weight: .medium))
                                .foregroundColor(item.isLive ? LCColor.liveRed : .gray)
                        }
                    }

                    Text(item.description ?? "No hay descripción disponible para este contenido.")
                        .font(.system(size: 14))
                        .foregroundColor(Color.gray.opacity(0.9))
                        .lineSpacing(4)

                    Spacer(minLength: 24)
                }
                .padding(16)
            }
            .background(LCColor.backgroundDark.ignoresSafeArea())
            .navigationTitle("Información")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button("Cerrar") {
                        dismiss()
                    }
                    .foregroundColor(LCColor.primaryPurple)
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
