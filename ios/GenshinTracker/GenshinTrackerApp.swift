import SwiftUI

@main
struct GenshinTrackerApp: App {
    @State private var model = AppModel()

    init() {
        // Portraits et icônes viennent du site : un cache disque généreux évite de les retélécharger.
        URLCache.shared = URLCache(memoryCapacity: 32 << 20, diskCapacity: 200 << 20)
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(model)
                .tint(Theme.gold)
                .preferredColorScheme(.dark)
                .environment(\.locale, french)
        }
    }
}

enum Theme {
    static let night = Color(hex: 0x152238)   // fond du site
    static let card = Color(hex: 0x1e2f4d)
    static let gold = Color(hex: 0xe7bf7c)    // accent du site
    static let urgent = Color(hex: 0xf87171)
    static func rarity(_ rarity: Int?) -> Color {
        switch rarity {
        case 5: Color(hex: 0xc8924a)
        case 4: Color(hex: 0x8b6cc9)
        case 3: Color(hex: 0x4a83b8)
        default: Color.white.opacity(0.12)
        }
    }
}

extension Color {
    init(hex: UInt32) {
        self.init(red: Double((hex >> 16) & 0xff) / 255, green: Double((hex >> 8) & 0xff) / 255, blue: Double(hex & 0xff) / 255)
    }
}

extension View {
    /// Fond bleu nuit du site derrière les listes et les barres.
    func screenBackground() -> some View {
        scrollContentBackground(.hidden)
            .background(Theme.night.ignoresSafeArea())
            .toolbarBackground(Theme.night, for: .navigationBar)
    }
}

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Group {
            if !model.signedIn {
                LoginView()
            } else if let account = model.account {
                if account.locked { LockedView() } else { MainTabs() }
            } else if let error = model.loadError {
                StatusView(symbol: "icon-refresh", title: "Impossible de charger votre carnet", message: error) {
                    Button("Réessayer") { Task { await model.refresh() } }.buttonStyle(.borderedProminent)
                    Button("Se déconnecter", role: .destructive) { Task { await model.logout() } }
                }
            } else {
                ProgressView("Chargement de votre carnet…")
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(Theme.night.ignoresSafeArea())
        .task { await model.start() }
        .alert("Une erreur est survenue", isPresented: Binding(get: { model.notice != nil }, set: { if !$0 { model.notice = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(model.notice ?? "")
        }
    }
}

struct MainTabs: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.tab) {
            HomeView().tabItem { Label("Accueil", image: "icon-dashboard") }.tag(Tab.home)
            CharactersView().tabItem { Label("Personnages", image: "icon-users") }.tag(Tab.characters)
            InventoryView().tabItem { Label("Inventaire", image: "icon-box") }.tag(Tab.inventory)
            PrimosView().tabItem { Label("Primos", image: "icon-star") }.tag(Tab.primos)
            SettingsView().tabItem { Label("Réglages", image: "icon-settings") }.tag(Tab.settings)
        }
        .toolbarBackground(Theme.night, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
    }
}

/// Compte sans essai ni abonnement actif : l'API ne renvoie pas l'inventaire. Rien à acheter dans l'app.
struct LockedView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        StatusView(symbol: "icon-lock", title: "Accès au carnet suspendu",
                   message: "L’essai gratuit de ce compte est terminé et aucun abonnement n’est actif. La gestion du compte se fait sur genshin-tracker.com.") {
            Link("Ouvrir genshin-tracker.com", destination: API.page("/parametres")).buttonStyle(.borderedProminent)
            Button("Actualiser") { Task { await model.refresh() } }.buttonStyle(.bordered)
            Button("Se déconnecter", role: .destructive) { Task { await model.logout() } }
        }
    }
}

// MARK: - Petits composants partagés

/// Image servie par le site, avec une place réservée pendant le chargement.
struct RemoteImage: View {
    let path: String?

    var body: some View {
        AsyncImage(url: API.asset(path)) { phase in
            if let image = phase.image {
                image.resizable().scaledToFit()
            } else {
                Color.white.opacity(0.06)
            }
        }
        .accessibilityHidden(true)
    }
}

/// Écran plein pour les états vides, d'erreur ou verrouillés.
struct StatusView<Actions: View>: View {
    let symbol: String
    let title: String
    let message: String
    @ViewBuilder var actions: Actions

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Icon(symbol, size: 44).foregroundStyle(Theme.gold).accessibilityHidden(true)
                Text(title).font(.title3.bold()).multilineTextAlignment(.center)
                Text(message).foregroundStyle(.secondary).multilineTextAlignment(.center)
                VStack(spacing: 12) { actions }.controlSize(.large).padding(.top, 8)
            }
            .padding(32)
            .frame(maxWidth: 520)
            .frame(maxWidth: .infinity)
            .padding(.top, 60)
        }
        .background(Theme.night.ignoresSafeArea())
    }
}

extension StatusView where Actions == EmptyView {
    init(symbol: String, title: String, message: String) {
        self.init(symbol: symbol, title: title, message: message) { EmptyView() }
    }
}

/// Aucun relevé Kamera encore reçu sur ce compte.
struct NoScanView: View {
    var body: some View {
        ContentUnavailableView {
            Label("Pas encore de relevé", image: "icon-box")
        } description: {
            Text("Vos personnages, armes et artéfacts apparaîtront ici après votre premier scan avec Kamera FR (application Windows), à relier depuis le site.")
        } actions: {
            Link("Relier Kamera sur le site", destination: API.page("/sync"))
        }
    }
}

struct ElementBadge: View {
    let element: Element?

    var body: some View {
        if let element {
            Icon(element.symbol, size: 15)
                .foregroundStyle(Color(hex: element.hex))
                .frame(width: 26, height: 26)
                .background(Circle().fill(Theme.night.opacity(0.85)))
                .accessibilityLabel(element.rawValue)
        }
    }
}

struct Stars: View {
    let count: Int?

    var body: some View {
        if let count, count > 0 {
            HStack(spacing: 1) {
                ForEach(0..<count, id: \.self) { _ in Image(systemName: "star.fill") }
            }
            .font(.caption2)
            .foregroundStyle(Theme.gold)
            .accessibilityElement()
            .accessibilityLabel("\(count) étoiles")
        }
    }
}

/// Icône du site (web/components/Icon.jsx), en trait fin comme sur genshin-tracker.com. Suit la taille du texte.
struct Icon: View {
    let name: String
    @ScaledMetric private var size: CGFloat

    init(_ name: String, size: CGFloat = 20) {
        self.name = name
        _size = ScaledMetric(wrappedValue: size)
    }

    var body: some View {
        Image(name).resizable().scaledToFit().frame(width: size, height: size)
    }
}
