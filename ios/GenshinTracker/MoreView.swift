import SafariServices
import SwiftUI

/// Sections du site qui ne tiennent pas dans la barre d'onglets (web/components/Tracker.jsx `sections`, pages /aide et /roadmap).
enum MoreSection: String, Hashable, CaseIterable {
    case advice, collection, primos, sync, settings, help, roadmap
    var title: String {
        switch self {
        case .advice: t("Conseils")
        case .collection: t("Collection")
        case .primos: t("Primos")
        case .sync: t("Synchronisation")
        case .settings: t("Paramètres")
        case .help: t("Aide et contact")
        case .roadmap: t("Roadmap")
        }
    }
    var subtitle: String {
        switch self {
        case .advice: t("Recommandations selon votre équipe principale et toute votre box.")
        case .collection: t("Personnages, armes et sets du jeu : possédés, manquants, constellations et raffinements.")
        case .primos: t("Vos vœux à venir")
        case .sync: t("Vos appareils et la provenance de chaque relevé.")
        case .settings: t("Compte, sécurité, données et affichage.")
        case .help: t("Questions fréquentes, et un formulaire pour nous écrire.")
        case .roadmap: t("Ce qui arrive ensuite sur Genshin Tracker.")
        }
    }
    var icon: String {
        switch self {
        case .advice: "icon-bulb"
        case .collection: "icon-star"
        case .primos: "icon-calendar"
        case .sync: "icon-refresh"
        case .settings: "icon-settings"
        case .help: "icon-info"
        case .roadmap: "icon-arrow"
        }
    }
}

struct MoreView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        @Bindable var model = model
        NavigationStack(path: $model.morePath) {
            List {
                Section {
                    ForEach([MoreSection.advice, .collection, .primos, .sync], id: \.self, content: row)
                } header: { Text(t("Carnet d’aventure")) }
                    .cardRows()
                Section {
                    ForEach([MoreSection.settings, .help, .roadmap], id: \.self, content: row)
                } header: { Text(t("Compte")) }
                    .cardRows()
                LegalSection().cardRows()
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .navigationTitle(t("Plus"))
            .navigationDestination(for: MoreSection.self) { section in
                switch section {
                case .advice: AdviceView()
                case .collection: CollectionView()
                case .primos: PrimosView()
                case .sync: SyncView()
                case .settings: SettingsView()
                case .help: HelpView()
                case .roadmap: RoadmapView()
                }
            }
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
        }
    }

    private func row(_ section: MoreSection) -> some View {
        NavigationLink(value: section) {
            HStack(spacing: 14) {
                Icon(section.icon, size: 22).foregroundStyle(Theme.gold).frame(width: 28).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(section.title).font(.headline)
                    Text(section.subtitle).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                }
            }
            .padding(.vertical, 4)
        }
    }
}

/// Pages légales du site (web/components/LegalLinks.jsx), ouvertes dans l'app sans quitter le carnet.
struct LegalSection: View {
    @State private var page: URL?

    var body: some View {
        Section {
            ForEach([("Mentions légales", "/mentions-legales"), ("Confidentialité", "/confidentialite"), ("Cookies et stockage local", "/cookies"),
                     ("Conditions d’utilisation", "/conditions-utilisation"), ("Crédits et licences", "/mentions-legales#credits")], id: \.1) { title, path in
                Button { page = API.page(path) } label: {
                    HStack {
                        Text(t(title)).foregroundStyle(.primary)
                        Spacer()
                        Icon("icon-arrow", size: 14).foregroundStyle(.tertiary).accessibilityHidden(true)
                    }
                    .frame(minHeight: 44)
                    .contentShape(Rectangle())
                }
            }
        } header: {
            Text(t("Informations légales"))
        } footer: {
            Text(t("Compagnon communautaire non affilié à HoYoverse. Illustrations © HoYoverse. Données du jeu : genshin-db (MIT). Simulation : gcsim (AGPL-3.0)."))
        }
        .sheet(item: $page) { SafariView(url: $0).ignoresSafeArea() }
    }
}

extension URL: @retroactive Identifiable { public var id: String { absoluteString } }

/// Page du site dans Safari, à l'intérieur de l'app.
struct SafariView: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> SFSafariViewController { SFSafariViewController(url: url) }
    func updateUIViewController(_ controller: SFSafariViewController, context: Context) {}
}
