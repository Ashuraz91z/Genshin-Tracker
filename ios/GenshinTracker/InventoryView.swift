import SwiftUI

/// Inventaire : armes, artéfacts et matériaux relevés, avec les filtres et tris du site (web/components/Inventory.jsx).
struct InventoryView: View {
    @Environment(AppModel.self) private var model
    @State private var category = InventoryItem.Category.weapons
    @State private var filters = InventoryFilters()
    @State private var limit = 60
    @State private var selected: InventoryItem?
    @State private var showFilters = false

    var body: some View {
        NavigationStack {
            Group {
                if model.data.isEmpty { NoScanView() } else { list }
            }
            .screenBackground()
            .refreshable { await model.refresh() }
            .searchable(text: $filters.search, prompt: t("Un nom, un set, une ressource…"))
            .navigationTitle(t("Inventaire"))
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
            .sheet(item: $selected) { item in
                NavigationStack { InventoryDetail(item: item, category: category) }
                    .presentationDetents([.medium, .large])
            }
            .onChange(of: filters) { limit = 60 }
        }
    }

    private var list: some View {
        let data = model.data, catalogue = model.catalogue
        let items = inventoryItems(data, catalogue, category), results = filterInventory(items, filters)
        let equipment = category != .materials
        return List {
            Section {
                Picker(t("Catégorie d’inventaire"), selection: Binding(get: { category }, set: { next in
                    category = next
                    filters = InventoryFilters(sort: next == .materials ? "quantity" : "level")
                })) {
                    ForEach(InventoryItem.Category.allCases) { c in
                        Text("\(c.label) · \(number(c == .materials ? data.materials.count : c == .weapons ? data.weapons.count : data.artifacts.count))").tag(c)
                    }
                }
                .pickerStyle(.segmented)
            }
            .listRowBackground(Color.clear)
            .listRowInsets(EdgeInsets())

            Section {
                DisclosureGroup(isExpanded: $showFilters) {
                    filterControls(items: items, equipment: equipment)
                } label: {
                    Label(t("Filtres et tri"), image: "icon-search")
                }
            }
            .cardRows()

            Section {
                if results.isEmpty {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(t("Aucun objet à afficher")).font(.headline)
                        Text(items.isEmpty ? t("Importez un relevé contenant cette catégorie.") : t("Modifiez ou réinitialisez les filtres pour retrouver vos objets."))
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 6)
                }
                ForEach(results.prefix(limit)) { item in
                    Button { selected = item } label: { ItemRow(item: item, category: category) }
                        .buttonStyle(.plain)
                        .accessibilityHint(t("Voir {name}", ["name": item.name]))
                }
                if results.count > limit {
                    Button(t("Afficher 60 objets de plus ({n} restants)", ["n": number(results.count - limit)])) { limit += 60 }
                        .frame(minHeight: 44)
                }
            } header: {
                HStack {
                    Text(tn(results.count, "{n} résultat", "{n} résultats", ["n": number(results.count)]))
                    Spacer()
                    Text(equipment ? t("Équipements importés · précision OCR à vérifier") : t("Ressources du dernier relevé")).textCase(nil)
                }
            }
            .cardRows()
        }
        .listStyle(.insetGrouped)
        .scrollDismissesKeyboard(.interactively)
    }

    @ViewBuilder
    private func filterControls(items: [InventoryItem], equipment: Bool) -> some View {
        let catalogue = model.catalogue
        Picker(t("Rareté"), selection: $filters.rarity) {
            Text(t("Toutes les raretés")).tag("")
            ForEach([5, 4, 3, 2, 1], id: \.self) { Text(t("{n} étoiles", ["n": $0])).tag(String($0)) }
            Text(t("Non renseignée")).tag("0")
        }
        if category == .artifacts {
            let sets = Set(items.compactMap(\.setKey)).sorted { compareText(catalogue.setName($0), catalogue.setName($1)) < 0 }
            Picker(t("Set"), selection: $filters.set) {
                Text(t("Tous les sets")).tag("")
                ForEach(sets, id: \.self) { Text(catalogue.setName($0)).tag($0) }
            }
            Picker(t("Pièce"), selection: $filters.slot) {
                Text(t("Toutes les pièces")).tag("")
                ForEach(slotOrder, id: \.self) { Text(slotName($0)).tag($0) }
            }
        }
        if equipment {
            let owners = Set(items.compactMap(\.location)).sorted { compareText(catalogue.characterName($0), catalogue.characterName($1)) < 0 }
            Picker(t("Équipement"), selection: $filters.equipped) {
                Text(t("Tous les équipements")).tag("")
                Text(t("Équipés uniquement")).tag("any")
                Text(t("Sans personnage identifié")).tag("none")
                ForEach(owners, id: \.self) { Text(catalogue.characterName($0)).tag($0) }
            }
            LabeledContent(t("Niveau minimum")) {
                TextField(t("Tous"), text: $filters.minLevel).keyboardType(.numberPad).multilineTextAlignment(.trailing)
            }
            LabeledContent(t("Niveau maximum")) {
                TextField(t("Tous"), text: $filters.maxLevel).keyboardType(.numberPad).multilineTextAlignment(.trailing)
            }
        }
        Picker(t("Trier par"), selection: $filters.sort) {
            if equipment {
                Text(t("Niveau décroissant")).tag("level")
                Text(t("Niveau croissant")).tag("levelAsc")
            } else {
                Text(t("Quantité décroissante")).tag("quantity")
            }
            Text(t("Rareté décroissante")).tag("rarity")
            Text(t("Nom A → Z")).tag("name")
            if category == .artifacts {
                Text(t("Valeur CRIT décroissante")).tag("cv")
                Text(t("Set, puis niveau")).tag("set")
            }
        }
        Button(t("Réinitialiser les filtres")) { filters = InventoryFilters(sort: equipment ? "level" : "quantity") }
            .frame(minHeight: 44)
    }
}

private struct ItemRow: View {
    let item: InventoryItem
    let category: InventoryItem.Category
    @Environment(AppModel.self) private var model

    var body: some View {
        HStack(spacing: 12) {
            ZStack {
                if item.image != nil { RemoteImage(path: item.image) } else { Icon(category.icon, size: 22).foregroundStyle(.secondary) }
            }
            .frame(width: 48, height: 48)
            .background(Theme.rarity(item.rarity).opacity(0.4))
            .clipShape(RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(item.name).font(.headline).lineLimit(1)
                    if item.lock { Icon("icon-lock", size: 12).foregroundStyle(.secondary).accessibilityLabel(t("Verrouillé")) }
                }
                Text(category == .artifacts ? "\(slotName(item.slotKey ?? "")) · \(item.setName)" : category == .weapons ? t(item.weaponType ?? "") : t("Matériau"))
                    .font(.subheadline).foregroundStyle(.secondary).lineLimit(1)
                HStack(spacing: 6) {
                    if item.rarity > 0 { Stars(count: item.rarity) } else { Text(t("Non référencé")).font(.caption2).foregroundStyle(.secondary) }
                    if category != .materials {
                        Text(item.location.map { model.catalogue.characterName($0) } ?? t("Association non renseignée"))
                            .font(.caption).foregroundStyle(item.location == nil ? Color.secondary : Theme.gold).lineLimit(1)
                    }
                }
            }
            Spacer(minLength: 4)
            VStack(alignment: .trailing, spacing: 4) {
                Text(category == .artifacts ? "+\(item.level ?? 0)" : category == .weapons ? t("Niv. {n}", ["n": item.level ?? 1]) : "× " + number(item.count ?? 0))
                    .font(.subheadline.bold().monospacedDigit())
                if let a = item.artifact { CvBadge(artifact: a) }
            }
        }
        .padding(.vertical, 2)
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
    }
}

/// Détail d'un objet (panneau « inventory-detail » du site).
private struct InventoryDetail: View {
    let item: InventoryItem
    let category: InventoryItem.Category
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let catalogue = model.catalogue
        List {
            Section {
                HStack(spacing: 16) {
                    RemoteImage(path: item.image).frame(width: 96, height: 96)
                        .background(Theme.rarity(item.rarity).opacity(0.45)).clipShape(RoundedRectangle(cornerRadius: 16))
                    VStack(alignment: .leading, spacing: 6) {
                        Text(item.rarity > 0 ? t("{n} ÉTOILES", ["n": item.rarity]) : t("RARETÉ INCONNUE")).font(.caption.bold()).foregroundStyle(Theme.gold)
                        Text(item.name).font(.title3.bold())
                        Text(!item.setName.isEmpty ? item.setName : t(item.weaponType ?? "Matériau")).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .accessibilityElement(children: .combine)
                if category != .materials {
                    if let owner = item.location {
                        NavigationLink(value: owner) {
                            HStack { Portrait(key: owner, size: 28); Text(catalogue.characterName(owner)) }
                        }
                    } else {
                        Text(t("Association non renseignée")).foregroundStyle(.secondary)
                    }
                }
            }
            Section {
                if category == .materials {
                    LabeledContent(t("Quantité"), value: number(item.count ?? 0))
                } else {
                    LabeledContent(t("Niveau"), value: "\(item.level ?? 0)")
                    if let w = item.weapon {
                        LabeledContent(t("Raffinement"), value: "R\(w.refinement ?? 1)")
                    }
                    if let a = item.artifact {
                        LabeledContent(t("Pièce"), value: slotName(a.slotKey))
                        LabeledContent(t("Valeur CRIT"), value: "\(decimal(item.cv)) · \(t(critGrade(item.cv).label))")
                        LabeledContent(t("Statistique principale"), value: statName(a.mainStatKey))
                    }
                    LabeledContent(t("Verrouillé"), value: item.lock ? t("Oui") : t("Non"))
                }
            }
            if let a = item.artifact {
                Section(t("Sous-statistiques")) { Substats(stats: a.substats ?? []) }
            }
        }
        .cardRows()
        .screenBackground()
        .navigationTitle(item.name)
        .navigationBarTitleDisplayMode(.inline)
        .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
        .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Fermer")) { dismiss() } } }
    }
}

/// Valeur CRIT d'une pièce, teintée selon la note (CvBadge du site).
struct CvBadge: View {
    let artifact: Artifact
    var large = false

    var body: some View {
        let cv = critValue(artifact), grade = critGrade(cv)
        let color: Color = switch grade.tier { case "s": Theme.gold; case "a": Theme.mint; case "b": .blue; default: .secondary }
        Text(large ? decimal(cv) : t("CV") + " " + decimal(cv))
            .font((large ? Font.headline : .caption).bold().monospacedDigit())
            .padding(.horizontal, 7).padding(.vertical, 3)
            .background(Capsule().fill(color.opacity(0.18)))
            .foregroundStyle(color)
            .accessibilityLabel(t("Valeur CRIT {cv} · {grade} (2 × Taux CRIT + DGT CRIT)", ["cv": decimal(cv), "grade": t(grade.label)]))
    }
}

/// Liste des sous-statistiques, CRIT en évidence.
struct Substats: View {
    let stats: [Substat]

    var body: some View {
        if stats.isEmpty {
            Text(t("Aucune sous-statistique relevée")).font(.subheadline).foregroundStyle(.secondary)
        }
        ForEach(stats, id: \.key) { s in
            LabeledContent(statName(s.key), value: statValue(s.key, s.value))
                .foregroundStyle(s.key.hasPrefix("crit") ? Theme.gold : .primary)
        }
    }
}
