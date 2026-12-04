import SwiftUI

/// Couleurs du site (web/app/globals.css) : bleu nuit et or en sombre, palette claire du site en clair.
enum Theme {
    static let night = dynamic(dark: 0x152238, light: 0xedf1fa)   // fond
    static let card = dynamic(dark: 0x1e2f4d, light: 0xffffff)
    static let gold = dynamic(dark: 0xe7bf7c, light: 0x5765c9)    // accent (or en sombre, indigo en clair comme le site)
    static let urgent = dynamic(dark: 0xf87171, light: 0xab304c)
    static let mint = dynamic(dark: 0x7ed7bd, light: 0x277d70)
    static func rarity(_ rarity: Int?) -> Color {
        switch rarity {
        case 5: Color(hex: 0xc8924a)
        case 4: Color(hex: 0x8b6cc9)
        case 3: Color(hex: 0x4a83b8)
        default: Color.primary.opacity(0.12)
        }
    }

    private static func dynamic(dark: UInt32, light: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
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
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xff) / 255, green: CGFloat((hex >> 8) & 0xff) / 255, blue: CGFloat(hex & 0xff) / 255, alpha: 1)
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
            .background(Theme.night.ignoresSafeArea())
            .toolbarBackground(Theme.night, for: .navigationBar)
    }

    /// Fond de carte des lignes de liste.
    func cardRows() -> some View { listRowBackground(Theme.card) }
}
