import SwiftUI

/// Inventaire : matériaux, armes et artéfacts relevés (web/components/Inventory.jsx, en plus simple).
struct InventoryView: View {
    enum Category: String, CaseIterable, Identifiable {
        case materials = "Matériaux", weapons = "Armes", artifacts = "Artéfacts"
        var id: String { rawValue }
    }
    enum ArtifactSort: String, CaseIterable, Identifiable {
        case level = "Niveau", cv = "Valeur CRIT"
        var id: String { rawValue }
    }

    @Environment(AppModel.self) private var model
    @State private var category = Category.materials
    @State private var search = ""
    @State private var slot: String?
    @State private var sort = ArtifactSort.level
    @State private var unequippedOnly = false

    private var query: String { search.trimmingCharacters(in: .whitespaces) }
    private func matches(_ text: String) -> Bool { query.isEmpty || text.localizedStandardContains(query) }

    var body: some View {
        NavigationStack {
            Group {
                if model.data.isEmpty { NoScanView() } else { list }
            }
            .screenBackground()
            .refreshable { await model.refresh() }
            .searchable(text: $search, prompt: "Rechercher par nom")
            .navigationTitle("Inventaire")
            .toolbar {
                if category == .artifacts {
                    ToolbarItem(placement: .topBarTrailing) { artifactMenu }
                }
            }
        }
    }

    private var list: some View {
        List {
            Section {
                Picker("Catégorie", selection: $category) {
                    ForEach(Category.allCases) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets(top: 0, leading: 0, bottom: 0, trailing: 0))

            switch category {
            case .materials: materials
            case .weapons: weapons
            case .artifacts: artifacts
            }
        }
        .listStyle(.insetGrouped)
    }

    private var artifactMenu: some View {
        Menu {
            Picker("Emplacement", selection: $slot) {
                Text("Tous les emplacements").tag(String?.none)
                ForEach(slotOrder, id: \.self) { Text(slotNames[$0] ?? $0).tag(String?.some($0)) }
            }
            Picker("Trier par", selection: $sort) {
                ForEach(ArtifactSort.allCases) { Text($0.rawValue).tag($0) }
            }
            Toggle("Non équipés seulement", isOn: $unequippedOnly)
        } label: {
            Label("Filtrer les artéfacts", systemImage: "line.3.horizontal.decrease.circle")
        }
    }

    @ViewBuilder private var materials: some View {
        let catalogue = model.catalogue
        let items = model.data.materials
            .map { (key: $0.key, count: $0.value, item: catalogue.materials[$0.key]) }
            .filter { matches($0.item?.name ?? $0.key) }
            // Rareté décroissante puis nom croissant (les noms sont croisés exprès).
            .sorted { ($0.item?.rarity ?? 0, $1.item?.name ?? $1.key) > ($1.item?.rarity ?? 0, $0.item?.name ?? $0.key) }
        Section("\(number(items.count)) matériaux") {
            ForEach(items, id: \.key) { entry in
                HStack(spacing: 12) {
                    RemoteImage(path: entry.item?.image ?? "/assets/materials/\(entry.key).png").frame(width: 40, height: 40)
                        .background(Theme.rarity(entry.item?.rarity).opacity(0.35)).clipShape(RoundedRectangle(cornerRadius: 8))
                    Text(entry.item?.name ?? entry.key)
                    Spacer()
                    Text(number(entry.count)).font(.body.monospacedDigit()).foregroundStyle(.secondary)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .listRowBackground(Theme.card)
    }

    @ViewBuilder private var weapons: some View {
        let catalogue = model.catalogue
        let items = model.data.weapons.enumerated()
            .map { (id: $0.offset, weapon: $0.element, item: catalogue.weapons[$0.element.key]) }
            .filter { matches($0.item?.name ?? $0.weapon.key) }
            .sorted { ($0.weapon.level ?? 0, $0.item?.rarity ?? 0) > ($1.weapon.level ?? 0, $1.item?.rarity ?? 0) }
        Section("\(number(items.count)) armes") {
            ForEach(items, id: \.id) { entry in
                HStack(spacing: 12) {
                    RemoteImage(path: entry.item?.image).frame(width: 44, height: 44)
                        .background(Theme.rarity(entry.item?.rarity).opacity(0.35)).clipShape(RoundedRectangle(cornerRadius: 8))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(entry.item?.name ?? entry.weapon.key).font(.headline)
                        Text("Niv. \(entry.weapon.level ?? 1) · R\(entry.weapon.refinement ?? 1)\(entry.item?.weapon.map { " · \($0)" } ?? "")")
                            .font(.subheadline).foregroundStyle(.secondary)
                        if let owner = entry.weapon.location, !owner.isEmpty {
                            Text("Équipée par \(catalogue.characterName(owner))").font(.caption).foregroundStyle(Theme.gold)
                        }
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .listRowBackground(Theme.card)
    }

    @ViewBuilder private var artifacts: some View {
        let catalogue = model.catalogue
        let items = model.data.artifacts.enumerated()
            .filter { slot == nil || $0.element.slotKey == slot }
            .filter { !unequippedOnly || ($0.element.location ?? "").isEmpty }
            .filter { matches(catalogue.setName($0.element.setKey) + " " + (catalogue.artifactName($0.element) ?? "")) }
            .sorted {
                sort == .cv
                    ? (critValue($0.element), $0.element.level ?? 0) > (critValue($1.element), $1.element.level ?? 0)
                    : ($0.element.level ?? 0, $0.element.rarity ?? 0) > ($1.element.level ?? 0, $1.element.rarity ?? 0)
            }
        Section("\(number(items.count)) artéfacts") {
            ForEach(items, id: \.offset) { entry in ArtifactRow(artifact: entry.element) }
        }
        .listRowBackground(Theme.card)
    }
}

private extension Catalogue {
    func artifactName(_ artifact: Artifact) -> String? { artifacts[artifact.setKey]?.pieces?[artifact.slotKey]?.name }
}
