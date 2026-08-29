import SwiftUI

extension Color {
    /// Creates a Color from a 6-digit RGB hex string (e.g. "6C3194"), mirroring
    /// Android's Color(0xFF......) tokens in ui/theme/Color.kt so both platforms
    /// stay in sync from a single source value.
    init(hex: UInt32) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}

enum LCColor {
    static let backgroundDark = Color(hex: 0x0F172A)
    static let surfaceDark = Color(hex: 0x1E293B)
    static let surfaceCard = Color(hex: 0x182234)
    static let surfaceElevated = Color(hex: 0x334155)

    static let primaryPurple = Color(hex: 0x6C3194)
    static let primaryPurpleDark = Color(hex: 0x462060)
    static let secondaryPink = Color(hex: 0xF43F5E)
    static let liveRed = Color(hex: 0xEF4444)

    static let textPrimary = Color(hex: 0xF8FAFC)
    static let textSecondary = Color(hex: 0x94A3B8)
    static let textMuted = Color(hex: 0x64748B)
}
