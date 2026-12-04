import SwiftUI

/// Accueil : équivalent natif de la Vue d'ensemble (web/components/Overview.jsx).
struct HomeView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        NavigationStack {
            Group {
                if model.data.isEmpty {
                    List {
                        header
                        Section { NoScanView().listRowBackground(Color.clear) }
                    }
                } else {
                    content
                }
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .refreshable { await model.refresh() }
            .navigationTitle("Accueil")
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
        }
    }

    private var content: some View {
        let data = model.data
        return List {
            header
            CurrenciesSection(materials: data.materials)
            TodaySection()
            if data.materials["Primogem"] != nil { WishesSection() }
            SummarySection(data: data)
            TipsSection(tips: progressionTips(data))
        }
    }

    private var header: some View {
        Section {
            VStack(alignment: .leading, spacing: 6) {
                Text("Bonjour, \(model.account?.user?.name ?? "voyageur")").font(.title2.bold())
                let profile = model.data.profile
                let facts = [profile?.adventureRank.map { "Rang d’aventure \($0)" },
                             profile?.worldLevel.map { "Niveau du monde \($0)" },
                             profile?.uid.map { "UID \($0)" }].compactMap { $0 }
                if !facts.isEmpty { Text(facts.joined(separator: " · ")).font(.subheadline).foregroundStyle(.secondary) }
                if let when = relative(model.data.updatedAt) {
                    Label("Dernier relevé \(when)", systemImage: "clock").font(.footnote).foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 4)
            .accessibilityElement(children: .combine)
        }
        .listRowBackground(Color.clear)
    }
}

/// Bande des monnaies (web/components/Resources.jsx Currencies).
private struct CurrenciesSection: View {
    let materials: [String: Int]
    private let items = [("Primogem", "Primogemmes"), ("IntertwinedFate", "Pierres de la fatalité"), ("AcquaintFate", "Pierres de la destinée"),
                         ("MasterlessStarglitter", "Astéries libres"), ("MasterlessStardust", "Astrions libres"), ("Mora", "Moras")]

    var body: some View {
        if items.contains(where: { materials[$0.0] != nil }) {
            Section("Monnaies") {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 12)], spacing: 12) {
                    ForEach(items, id: \.0) { key, label in
                        let value = materials[key]
                        HStack(spacing: 10) {
                            RemoteImage(path: "/assets/materials/\(key).png").frame(width: 32, height: 32)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(value.map(number) ?? "—").font(.headline.monospacedDigit())
                                Text(label).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                                if key == "Primogem", let value, value >= 160 {
                                    Text("≈ \(number(value / 160)) vœu\(value >= 320 ? "x" : "")").font(.caption2).foregroundStyle(Theme.gold)
                                }
                            }
                            Spacer(minLength: 0)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.vertical, 6)
            }
            .listRowBackground(Theme.card)
        }
    }
}

/// « À faire aujourd'hui » : moras et Boutique de Paimon. Le plan de farm (donjons du jour) reste sur le site.
private struct TodaySection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let tasks = dailyTasks(data: model.data, shopDone: model.prefs.shopDone)
        Section {
            if tasks.isEmpty {
                Label("Rien d’urgent aujourd’hui.", systemImage: "checkmark.circle").foregroundStyle(.secondary)
            }
            ForEach(tasks) { task in
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .top, spacing: 12) {
                        RemoteImage(path: "/assets/materials/\(task.icon).png").frame(width: 32, height: 32)
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(task.title).font(.headline)
                                Spacer()
                                Text(task.level == .urgent ? "Urgent" : "Priorité")
                                    .font(.caption.bold())
                                    .padding(.horizontal, 8).padding(.vertical, 3)
                                    .background(Capsule().fill((task.level == .urgent ? Theme.urgent : Theme.gold).opacity(0.2)))
                                    .foregroundStyle(task.level == .urgent ? Theme.urgent : Theme.gold)
                            }
                            Text(task.text).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    .accessibilityElement(children: .combine)
                    if task.isShop {
                        Button("C’est fait pour ce mois") {
                            Task { await model.savePrefs(["shopDone": monthKey()]) }
                        }
                        .buttonStyle(.bordered)
                        .frame(minHeight: 44)
                    }
                }
                .padding(.vertical, 4)
            }
            Link(destination: API.page("/app")) {
                Label("Plan de farm détaillé sur le site", systemImage: "safari")
            }
            .frame(minHeight: 44)
        } header: {
            Text("À faire aujourd’hui")
        } footer: {
            Text("Nouvelle journée à 4 h, heure du serveur.")
        }
        .listRowBackground(Theme.card)
    }
}

/// Résumé de la prévision (le détail est dans l'onglet Primos).
private struct WishesSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let prefs = model.prefs, banners = nextBanners()
        let target = targetDate(prefs.target, banners: banners)
        let f = forecast(primos: model.data.materials["Primogem"] ?? 0, fates: model.data.materials["IntertwinedFate"] ?? 0,
                         target: target, settings: prefs.sources ?? [:])
        Section("Vos vœux à venir") {
            Button { model.tab = .primos } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("≈ \(number(f.wishes)) vœux").font(.title2.bold()).foregroundStyle(Theme.gold)
                        Text("D’ici le \(target.formatted(.dateTime.day().month(.wide).locale(french))) · dans \(f.days) jour\(f.days > 1 ? "s" : "")")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    Spacer()
                    Image(systemName: "chevron.right").foregroundStyle(.tertiary).accessibilityHidden(true)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("Ouvre l’onglet Primos")
        }
        .listRowBackground(Theme.card)
    }
}

private struct SummarySection: View {
    let data: GameData
    @Environment(AppModel.self) private var model

    var body: some View {
        Section("Votre compte") {
            Grid(horizontalSpacing: 12, verticalSpacing: 12) {
                GridRow {
                    stat("person.2.fill", data.characters.count, "Personnages")
                    stat("shield.lefthalf.filled", data.weapons.count, "Armes")
                }
                GridRow {
                    stat("sparkle", data.artifacts.count, "Artéfacts")
                    stat("shippingbox.fill", data.materials.count, "Matériaux")
                }
            }
            .padding(.vertical, 6)
            HStack {
                ForEach(Element.allCases) { element in
                    let count = data.characters.filter { model.catalogue.element(of: $0.key) == element }.count
                    VStack(spacing: 4) {
                        Image(systemName: element.symbol).foregroundStyle(Color(hex: element.hex))
                        Text("\(count)").font(.footnote.monospacedDigit().bold())
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(element.rawValue) : \(count) personnage\(count > 1 ? "s" : "")")
                }
            }
            LabeledContent("Artéfacts 5★", value: number(data.artifacts.filter { $0.rarity == 5 }.count))
            LabeledContent("Armes équipées", value: number(data.weapons.filter { !($0.location ?? "").isEmpty }.count))
        }
        .listRowBackground(Theme.card)
    }

    private func stat(_ symbol: String, _ count: Int, _ label: String) -> some View {
        HStack(spacing: 10) {
            Image(systemName: symbol).foregroundStyle(Theme.gold).frame(width: 24).accessibilityHidden(true)
            VStack(alignment: .leading) {
                Text(number(count)).font(.headline.monospacedDigit())
                Text(label).font(.caption).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct TipsSection: View {
    let tips: [ProgressTip]
    @Environment(AppModel.self) private var model

    var body: some View {
        if !tips.isEmpty {
            Section("Pistes de progression") {
                ForEach(tips) { tip in
                    NavigationLink(value: tip.key) {
                        HStack(spacing: 12) {
                            RemoteImage(path: model.catalogue.characters[tip.key]?.portrait)
                                .frame(width: 40, height: 40).clipShape(Circle())
                            VStack(alignment: .leading, spacing: 2) {
                                Text(model.catalogue.characterName(tip.key)).font(.headline)
                                Text(tip.text).font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            }
            .listRowBackground(Theme.card)
        }
    }
}
