import SwiftUI

/// Brand headline font (Baloo 2) — bundled under OFL license, see
/// ios/LaCajitaTV/Resources/Fonts/OFL.txt. Registered via Info.plist UIAppFonts.
/// Mirrors Android's BrandFontFamily in ui/theme/Type.kt.
enum BrandFont {
    static func regular(_ size: CGFloat) -> Font { .custom("Baloo2-Regular", size: size) }
    static func medium(_ size: CGFloat) -> Font { .custom("Baloo2-Medium", size: size) }
    static func semiBold(_ size: CGFloat) -> Font { .custom("Baloo2-SemiBold", size: size) }
    static func bold(_ size: CGFloat) -> Font { .custom("Baloo2-Bold", size: size) }
    static func extraBold(_ size: CGFloat) -> Font { .custom("Baloo2-ExtraBold", size: size) }
}
