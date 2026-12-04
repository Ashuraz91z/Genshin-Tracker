import SwiftUI

/// Couleurs du site, thème « Liquid Glass » de web/app/globals.css (:root clair, [data-theme=dark] sombre).
enum Theme {
    static let night = dynamic(dark: 0x101622, light: 0xedf1fa)                       // --bg
    static let card = dynamic(dark: 0x202b40, light: 0xffffff, alpha: 0xbb, lightAlpha: 0xb8) // --surface (verre)
    static let cardHigh = dynamic(dark: 0x2b3852, light: 0xffffff, alpha: 0xf0, lightAlpha: 0xed) // --surface-high
    static let gold = dynamic(dark: 0xbac4ff, light: 0x5765c9)                        // --gold (accent)
    static let text = dynamic(dark: 0xf0f3fc, light: 0x202c48)                        // --text
    static let muted = dynamic(dark: 0xb2bed4, light: 0x586780)                       // --muted
    static let urgent = dynamic(dark: 0xffacb9, light: 0xab304c)                      // --red
    static let mint = dynamic(dark: 0x80dbc6, light: 0x277d70)                        // --mint
    /// Opacité du halo de lumière en haut d'écran (--orb-opacity).
    static let orb = dynamic(dark: 0xbac4ff, light: 0x5765c9, alpha: UInt32(0.26 * 0.22 * 255), lightAlpha: UInt32(0.26 * 0.55 * 255))
    static func rarity(_ rarity: Int?) -> Color {
        switch rarity {
        case 5: Color(hex: 0xc49b60)   // .rarity-5 du site
        case 4: Color(hex: 0xa18ac7)   // .rarity-4
        case 3: Color(hex: 0x4a83b8)
        default: Color.primary.opacity(0.12)
        }
    }

    private static func dynamic(dark: UInt32, light: UInt32, alpha: UInt32 = 0xff, lightAlpha: UInt32 = 0xff) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark, alpha: alpha) : UIColor(hex: light, alpha: lightAlpha) })
    }
}

/// Thème choisi dans les réglages (« Automatique » suit l'appareil), comme le réglage Affichage du site.
enum Appearance: String, CaseIterable, Identifiable {
    case system, light, dark
    var id: String { rawValue }
    var scheme: ColorScheme? { self == .light ? .light : self == .dark ? .dark : nil }
    var label: String { self == .light ? "Clair" : self == .dark ? "Sombre" : "Automatique" }
    var icon: String { self == .light ? "icon-sun" : self == .dark ? "icon-moon" : "icon-monitor" }
}

extension UIColor {
    convenience init(hex: UInt32, alpha: UInt32 = 0xff) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: CGFloat(alpha) / 255)
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255)
    }
}

extension View {
    /// Fond du site derrière les listes et les barres.
    func screenBackground() -> some View {
        scrollContentBackground(.hidden)
            .background(SiteBackground())
            .toolbarBackground(Theme.night, for: .navigationBar)
    }

    /// Fond de carte des lignes de liste.
    func cardRows() -> some View { listRowBackground(Theme.card) }
}

/// Fond du site : --bg et le halo radial en haut (body:before, ellipse 80 % × 55 % centrée à -12 %).
struct SiteBackground: View {
    var body: some View {
        GeometryReader { geo in
            let h = max(geo.size.height, 1)
            ZStack {
                Theme.night
                RadialGradient(colors: [Theme.orb, .clear], center: UnitPoint(x: 0.5, y: -0.12), startRadius: 0, endRadius: h * 0.55 * 0.7)
                    // dessiné en cercle sur une largeur de 0,55 h / 0,8, puis resserré pour finir pile à la largeur de l'écran
                    .frame(width: h * 0.55 / 0.8, height: h)
                    .scaleEffect(x: geo.size.width * 0.8 / (h * 0.55), y: 1)
            }
            .frame(width: geo.size.width, height: geo.size.height)
            .clipped()
        }
        .ignoresSafeArea()
    }
}
