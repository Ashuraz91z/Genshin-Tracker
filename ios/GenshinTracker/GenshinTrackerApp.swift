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
                .preferredColorScheme(model.appearance.scheme)
                .environment(\.locale, model.language.locale)
                .id(model.language)
                .onOpenURL { url in model.resetToken = resetToken(in: url) ?? model.resetToken }
        }
    }
}

/// Jeton d'un lien « /mot-de-passe?token=… » (lien universel du site ou schéma genshintracker://).
func resetToken(in url: URL) -> String? {
    let parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
    guard url.path.hasSuffix("mot-de-passe") || url.host == "mot-de-passe" else { return nil }
    return parts?.queryItems?.first { $0.name == "token" }?.value
}

struct RootView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        Group {
            if !model.signedIn {
                LoginView()
            } else if let account = model.account {
                if account.locked { LockedView() } else { MainTabs() }
            } else if let error = model.loadError {
                StatusView(symbol: "icon-refresh", title: t("Impossible de charger votre carnet"), message: error) {
                    Button(t("Réessayer")) { Task { await model.refresh() } }.buttonStyle(.borderedProminent)
                    Button(t("Se déconnecter"), role: .destructive) { Task { await model.logout() } }
                }
            } else {
                ProgressView(t("Ouverture de votre carnet…"))
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
        .background(SiteBackground())
        .task { await model.start() }
        .alert(t("Une erreur est survenue"), isPresented: Binding(get: { model.notice != nil }, set: { if !$0 { model.notice = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(model.notice ?? "")
        }
        .overlay(alignment: .bottom) {
            if let toast = model.toast {
                Text(toast)
                    .font(.subheadline)
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .background(Capsule().fill(Theme.card).shadow(radius: 8))
                    .padding(.bottom, 90).padding(.horizontal)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .accessibilityAddTraits(.isStaticText)
            }
        }
        .animation(.easeOut(duration: 0.25), value: model.toast)
        .sheet(isPresented: Binding(get: { model.resetToken != nil }, set: { if !$0 { model.resetToken = nil } })) {
            ResetPasswordView(token: model.resetToken ?? "")
        }
    }
}

struct MainTabs: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        TabView(selection: $model.tab) {
            HomeView().tabItem { Label(t("Accueil"), image: "icon-dashboard") }.tag(AppTab.home)
            CharactersView().tabItem { Label(t("Personnages"), image: "icon-users") }.tag(AppTab.characters)
            TeamsView().tabItem { Label(t("Équipes"), image: "icon-sword") }.tag(AppTab.teams)
            InventoryView().tabItem { Label(t("Inventaire"), image: "icon-box") }.tag(AppTab.inventory)
            MoreView().tabItem { Label(t("Plus"), image: "icon-settings") }.tag(AppTab.more)
        }
        .modifier(SidebarOnPad())
        .toolbarBackground(Theme.night, for: .tabBar)
        .toolbarBackground(.visible, for: .tabBar)
    }
}

/// Barre latérale sur iPad (iOS 18 et plus), barre d'onglets sur iPhone.
private struct SidebarOnPad: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 18.0, *) { content.tabViewStyle(.sidebarAdaptable) } else { content }
    }
}

/// Compte sans essai ni abonnement actif : l'API ne renvoie pas l'inventaire.
/// Aucun achat ni lien d'achat dans l'app (règles de l'App Store) : l'accès se gère sur le site.
struct LockedView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        StatusView(symbol: "icon-lock", title: t("Accès au carnet suspendu"),
                   message: t("L’essai gratuit de ce compte est terminé et aucun abonnement n’est actif. Vos personnages, équipements et équipes sont conservés. L’accès se gère sur le site Genshin Tracker.")) {
            Button(t("Actualiser")) { Task { await model.refresh() } }.buttonStyle(.borderedProminent)
            Button(t("Se déconnecter"), role: .destructive) { Task { await model.logout() } }
        }
    }
}

// MARK: - Petits composants partagés

/// Image servie par le site, avec une place réservée pendant le chargement.
struct RemoteImage: View {
    let path: String?
    var grayscale = false

    var body: some View {
        AsyncImage(url: API.asset(path)) { phase in
            if let image = phase.image {
                image.resizable().scaledToFit().grayscale(grayscale ? 1 : 0).opacity(grayscale ? 0.5 : 1)
            } else {
                Color.primary.opacity(0.06)
            }
        }
        .accessibilityHidden(true)
    }
}

/// Portrait rond d'un personnage.
struct Portrait: View {
    let key: String
    var size: CGFloat = 36
    var grayscale = false
    @Environment(AppModel.self) private var model

    var body: some View {
        RemoteImage(path: model.catalogue.characters[key]?.portrait, grayscale: grayscale)
            .frame(width: size, height: size)
            .background(Theme.rarity(model.catalogue.characters[key]?.rarity).opacity(0.45))
            .clipShape(Circle())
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
        .background(SiteBackground())
    }
}

extension StatusView where Actions == EmptyView {
    init(symbol: String, title: String, message: String) {
        self.init(symbol: symbol, title: title, message: message) { EmptyView() }
    }
}

/// Aucun relevé encore reçu sur ce compte.
struct NoScanView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        ContentUnavailableView {
            Label(t("Pas encore de relevé"), image: "icon-box")
        } description: {
            Text(t("Vos personnages, armes et artéfacts apparaîtront ici après votre premier scan avec Kamera FR (application Windows), ou après l’import d’un fichier GOOD."))
        } actions: {
            Button(t("Relier Kamera ou importer un fichier")) { model.tab = .more; model.morePath = [.sync] }
                .buttonStyle(.bordered)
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
                .background(Circle().fill(Color(hex: 0x152238).opacity(0.85)))
                .accessibilityLabel(element.name)
        }
    }
}

struct Stars: View {
    let count: Int?

    var body: some View {
        if let count, count > 0 {
            Text(String(repeating: "★", count: count))
                .font(.caption2)
                .foregroundStyle(Theme.gold)
                .accessibilityLabel(t("{n} étoiles", ["n": count]))
        }
    }
}

/// Pastille « Priorité », « Urgent », note CRIT…
struct Pill: View {
    let text: String
    var color: Color = Theme.gold

    var body: some View {
        Text(text)
            .font(.caption.bold())
            .padding(.horizontal, 8).padding(.vertical, 3)
            .background(Capsule().fill(color.opacity(0.18)))
            .foregroundStyle(color)
    }
}

/// Jauge horizontale (barres du site).
struct Gauge: View {
    let value: Double
    var color: Color = Theme.gold

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .leading) {
                Capsule().fill(Color.primary.opacity(0.1))
                Capsule().fill(color).frame(width: max(4, min(1, max(0, value)) * geo.size.width))
            }
        }
        .frame(height: 6)
        .accessibilityHidden(true)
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

/// Choix parmi quelques options, en pastilles comme sur le site (boutons « aria-pressed »), à la place du contrôle segmenté.
struct Chips<Value: Hashable>: View {
    var title: String?
    @Binding var selection: Value
    let options: [(Value, String)]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if let title { Text(title).font(.caption.weight(.semibold)).foregroundStyle(.secondary) }
            FlowLayout(spacing: 8) {
                    ForEach(options.indices, id: \.self) { i in
                        let (value, label) = options[i], on = value == selection
                        Button { selection = value } label: {
                            Text(label).font(.subheadline.weight(on ? .semibold : .regular)).lineLimit(1)
                                .padding(.horizontal, 14).frame(minHeight: 40)
                                .background(Capsule().fill(on ? Theme.gold : Theme.cardHigh))
                                .foregroundStyle(on ? Theme.night : Theme.text)
                                .contentShape(Capsule())
                        }
                        .buttonStyle(.plain)
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
            }
        }
        .animation(.easeOut(duration: 0.15), value: selection)
    }
}

/// Rangée qui passe à la ligne quand la place manque (flex-wrap du site).
struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let rows = arrange(subviews, width: proposal.width ?? .infinity)
        return CGSize(width: rows.map(\.width).max() ?? 0, height: rows.last.map { $0.y + $0.height } ?? 0)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for row in arrange(subviews, width: bounds.width) {
            var x = bounds.minX
            for i in row.items {
                let size = subviews[i].sizeThatFits(.unspecified)
                subviews[i].place(at: CGPoint(x: x, y: bounds.minY + row.y), proposal: ProposedViewSize(size))
                x += size.width + spacing
            }
        }
    }

    private func arrange(_ subviews: Subviews, width: CGFloat) -> [(items: [Int], width: CGFloat, y: CGFloat, height: CGFloat)] {
        var rows: [(items: [Int], width: CGFloat, y: CGFloat, height: CGFloat)] = []
        var y: CGFloat = 0
        for i in subviews.indices {
            let size = subviews[i].sizeThatFits(.unspecified)
            if var last = rows.popLast() {
                if last.width + spacing + size.width <= width {
                    last.items.append(i); last.width += spacing + size.width; last.height = max(last.height, size.height)
                    rows.append(last); continue
                }
                rows.append(last); y = last.y + last.height + spacing
            }
            rows.append(([i], size.width, y, size.height))
        }
        return rows
    }
}

/// Bascule français / anglais toujours à portée de main (LanguageSwitch du site).
struct LanguageMenu: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        Menu {
            Picker(t("Langue"), selection: Binding(get: { model.language }, set: { model.setLanguage($0) })) {
                ForEach(Language.allCases) { Text($0.name).tag($0) }
            }
        } label: {
            Text(model.language.rawValue.uppercased()).font(.subheadline.bold())
        }
        .accessibilityLabel(t("Langue"))
    }
}

/// Date courte comme le site (« 04 déc., 18:40 »), ou « Pas encore de scan ».
func when(_ text: String?) -> String {
    guard let date = parseDate(text) else { return t("Pas encore de scan") }
    return date.formatted(.dateTime.day(.twoDigits).month(.abbreviated).hour().minute().locale(appLocale))
}

func longDate(_ date: Date, year: Bool = true) -> String {
    year ? date.formatted(.dateTime.day().month(.wide).year().locale(appLocale)) : date.formatted(.dateTime.day().month(.wide).locale(appLocale))
}
