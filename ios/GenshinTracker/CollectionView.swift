import SwiftUI

/// Tout le jeu, possédé ou non (web/components/GameCollection.jsx).
struct CollectionView: View {
    enum Tab: String, CaseIterable, Identifiable { case characters, weapons, artifacts; var id: String { rawValue } }
    struct Filters: Equatable { var owned = ""; var rarity = ""; var element = ""; var weapon = ""; var minC = 0; var maxC = 6; var minR = 1; var search = "" }

    @Environment(AppModel.self) private var model
    @State private var tab = Tab.characters
    @State private var f = Filters()
    @State private var open: String?

    /// Le Voyageur est toujours débloqué : une seule fiche « Voyageur », Lumine masquée.
    static func hidden(_ key: String) -> Bool { key.hasPrefix("Traveler") || key.hasPrefix("Manekin") || key == "Lumine" }

    private struct Owned {
        var characters: [String: Character] = [:]
        var scannedTraveler: Character?
        var weapons: [String: (best: Weapon, copies: Int)] = [:]
        var artifacts: [String: (pieces: Int, maxed: Int)] = [:]
        func count(_ tab: Tab) -> Int { tab == .characters ? characters.count : tab == .weapons ? weapons.count : artifacts.count }
    }

    private func owned(_ data: GameData) -> Owned {
        var o = Owned()
        for c in data.characters where !Self.hidden(c.key) { o.characters[c.key] = c }
        o.scannedTraveler = data.characters.first { $0.key.hasPrefix("Traveler") }
        o.characters["Aether"] = o.scannedTraveler ?? Character(key: "Aether", constellation: 0)
        for w in data.weapons {
            if let e = o.weapons[w.key] {
                o.weapons[w.key] = ((w.refinement ?? 1) > (e.best.refinement ?? 1) ? w : e.best, e.copies + 1)
            } else { o.weapons[w.key] = (w, 1) }
        }
        for a in data.artifacts {
            var e = o.artifacts[a.setKey] ?? (0, 0)
            e.pieces += 1
            if a.rarity == 5 && a.level == 20 { e.maxed += 1 }
            o.artifacts[a.setKey] = e
        }
        return o
    }

    private func all(_ tab: Tab) -> [(key: String, name: String, rarity: Int, image: String?, element: String?, weapon: String?)] {
        let c = model.catalogue
        switch tab {
        case .characters:
            return c.characters.filter { !Self.hidden($0.key) }.map { k, r in (k, k == "Aether" ? t("Voyageur") : r.name ?? k, r.rarity ?? 0, r.portrait, r.element, r.weapon) }
        case .weapons:
            return c.weapons.map { k, r in (k, r.name ?? k, r.rarity ?? 0, r.image, nil, r.weapon) }
        case .artifacts:
            return c.artifacts.map { k, r in (k, r.name ?? k, r.rarity ?? 0, r.pieces?["flower"]?.image ?? r.pieces?.values.first?.image, nil, nil) }
        }
    }

    var body: some View {
        let data = model.data, catalogue = model.catalogue, mine = owned(data)
        let q = f.search.trimmingCharacters(in: .whitespaces).lowercased(with: appLocale)
        let entries = all(tab)
        let rows = entries.filter { e in
            let have = ownedEntry(mine, e.key)
            if f.owned == "yes" && !have || f.owned == "no" && have { return false }
            if !q.isEmpty && !e.name.lowercased(with: appLocale).contains(q) { return false }
            if !f.rarity.isEmpty && String(e.rarity) != f.rarity { return false }
            if tab == .characters {
                if !f.element.isEmpty && elementName(e.element) != f.element || !f.weapon.isEmpty && e.weapon != f.weapon { return false }
                if let c = mine.characters[e.key], (c.constellation ?? 0) < f.minC || (c.constellation ?? 0) > f.maxC { return false }
                if !have && f.minC != 0 { return false }
            }
            if tab == .weapons {
                if !f.weapon.isEmpty && e.weapon != f.weapon { return false }
                if let w = mine.weapons[e.key], (w.best.refinement ?? 1) < f.minR { return false }
                if !have && f.minR != 1 { return false }
            }
            return true
        }
        .sorted { a, b in a.rarity != b.rarity ? a.rarity > b.rarity : compareText(a.name, b.name) < 0 }
        let pct = Int((100 * Double(mine.count(tab)) / Double(max(1, entries.count))).rounded())
        let weaponTypes = Set(catalogue.weapons.values.compactMap(\.weapon)).sorted()
        let fiveStars = catalogue.weapons.values.filter { $0.rarity == 5 }.count

        List {
            Section {
                Grid(horizontalSpacing: 12, verticalSpacing: 12) {
                    GridRow {
                        stat("\(mine.characters.count) / \(all(.characters).count)", t("personnages possédés"))
                        stat("\(data.characters.filter { $0.constellation == 6 }.count)", t("personnages C6"))
                    }
                    GridRow {
                        stat("\(mine.weapons.keys.filter { catalogue.weapons[$0]?.rarity == 5 }.count) / \(fiveStars)", t("armes 5★ différentes"))
                        stat("\(mine.artifacts.count) / \(catalogue.artifacts.count)", t("sets d’artéfacts représentés"))
                    }
                }
                .padding(.vertical, 4)
                Picker(t("Catégorie"), selection: $tab) {
                    Text(t("Personnages")).tag(Tab.characters)
                    Text(t("Armes")).tag(Tab.weapons)
                    Text(t("Sets d’artéfacts")).tag(Tab.artifacts)
                }
                .pickerStyle(.segmented)
            }
            .cardRows()

            Section {
                DisclosureGroup(t("Filtres")) {
                    Picker(t("Possession"), selection: $f.owned) {
                        Text(t("Tout le jeu")).tag(""); Text(t("Possédés")).tag("yes"); Text(t("Manquants")).tag("no")
                    }
                    Picker(t("Rareté"), selection: $f.rarity) {
                        Text(t("Toutes")).tag("")
                        ForEach([5, 4, 3], id: \.self) { Text("\($0)★").tag(String($0)) }
                    }
                    if tab == .characters {
                        Picker(t("Élément"), selection: $f.element) {
                            Text(t("Tous")).tag("")
                            ForEach(Element.allCases) { Text($0.name).tag($0.rawValue) }
                        }
                        Picker(t("Constellation min."), selection: $f.minC) { ForEach(0...6, id: \.self) { Text("C\($0)").tag($0) } }
                        Picker(t("Constellation max."), selection: $f.maxC) { ForEach(0...6, id: \.self) { Text("C\($0)").tag($0) } }
                    }
                    if tab != .artifacts {
                        Picker(t("Type d’arme"), selection: $f.weapon) {
                            Text(t("Tous")).tag("")
                            ForEach(weaponTypes, id: \.self) { Text(t($0)).tag($0) }
                        }
                    }
                    if tab == .weapons {
                        Picker(t("Raffinement min."), selection: $f.minR) { ForEach(1...5, id: \.self) { Text("R\($0)").tag($0) } }
                    }
                    Button(t("Réinitialiser")) { f = Filters() }.frame(minHeight: 44)
                }
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("{n} résultat(s) · {pct} % de cette catégorie possédée.", ["n": number(rows.count), "pct": pct])
                         + (f.minC != 0 || f.minR != 1 ? " " + t("Un filtre de constellation ou de raffinement masque les éléments manquants.") : ""))
                        .font(.subheadline).foregroundStyle(.secondary)
                    Gauge(value: Double(pct) / 100)
                }
            }
            .cardRows()

            Section {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 96), spacing: 10)], spacing: 10) {
                    ForEach(rows, id: \.key) { e in
                        let have = ownedEntry(mine, e.key)
                        let card = VStack(spacing: 4) {
                            RemoteImage(path: e.image, grayscale: !have).frame(width: 64, height: 64)
                                .background(Theme.rarity(e.rarity).opacity(have ? 0.45 : 0.15)).clipShape(RoundedRectangle(cornerRadius: 12))
                            Text(e.name).font(.caption.bold()).lineLimit(2).multilineTextAlignment(.center)
                            Stars(count: e.rarity)
                            Text(detail(mine, e.key)).font(.caption2).foregroundStyle(have ? Theme.gold : .secondary).multilineTextAlignment(.center)
                        }
                        .frame(maxWidth: .infinity)
                        .accessibilityElement(children: .combine)
                        if tab == .characters, have, let c = mine.characters[e.key], e.key != "Aether" || mine.scannedTraveler != nil {
                            // Un NavigationLink dans une ligne de List ajoute un chevron et décale la carte.
                            Button { open = e.key == "Aether" ? c.key : e.key } label: { card }.buttonStyle(.plain)
                        } else {
                            card
                        }
                    }
                }
                .padding(.vertical, 6)
            }
            .listRowBackground(Color.clear)
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .searchable(text: $f.search, prompt: t("Rechercher…"))
        .navigationTitle(t("Collection"))
        .navigationDestination(item: $open) { CharacterDetailView(key: $0) }
    }

    private func ownedEntry(_ mine: Owned, _ key: String) -> Bool {
        switch tab { case .characters: mine.characters[key] != nil; case .weapons: mine.weapons[key] != nil; case .artifacts: mine.artifacts[key] != nil }
    }

    private func detail(_ mine: Owned, _ key: String) -> String {
        switch tab {
        case .characters:
            guard let c = mine.characters[key] else { return t("Non possédé") }
            return "C\(c.constellation ?? 0) · \(t("Niv. {n}", ["n": c.level ?? 1]))"
        case .weapons:
            guard let w = mine.weapons[key] else { return t("Non possédé") }
            return "R\(w.best.refinement ?? 1)" + (w.copies > 1 ? " · ×\(w.copies)" : "")
        case .artifacts:
            guard let a = mine.artifacts[key] else { return t("Non possédé") }
            return t("{pieces} pièce(s) · {maxed} 5★ +20", ["pieces": a.pieces, "maxed": a.maxed])
        }
    }

    private func stat(_ value: String, _ label: String) -> some View {
        VStack(spacing: 2) {
            Text(value).font(.headline.monospacedDigit()).foregroundStyle(Theme.gold)
            Text(label).font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .accessibilityElement(children: .combine)
    }
}
