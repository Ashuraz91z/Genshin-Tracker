import Foundation

// Portage de web/lib/collection.mjs (objets d'inventaire, filtres, équipement d'un personnage)
// et du reste de web/lib/insights.mjs (note CRIT, trésors oubliés, export GOOD).

let elementOrder = Element.allCases

/// Un objet d'inventaire enrichi par le catalogue (inventoryItems).
struct InventoryItem: Identifiable {
    enum Category: String, CaseIterable, Identifiable {
        case weapons, artifacts, materials
        var id: String { rawValue }
        var label: String { t(self == .weapons ? "Armes" : self == .artifacts ? "Artéfacts" : "Matériaux") }
        var icon: String { self == .weapons ? "icon-sword" : self == .artifacts ? "icon-flower" : "icon-box" }
    }
    let id: Int
    var key: String
    var name: String
    var setName = ""
    var rarity: Int
    var image: String?
    var weaponType: String?
    var count: Int?
    var weapon: Weapon?
    var artifact: Artifact?

    var level: Int? { weapon?.level ?? artifact?.level }
    var location: String? { (weapon?.location ?? artifact?.location).flatMap { $0.isEmpty ? nil : $0 } }
    var lock: Bool { weapon?.lock ?? artifact?.lock ?? false }
    var setKey: String? { artifact?.setKey }
    var slotKey: String? { artifact?.slotKey }
    var cv: Double { artifact.map(critValue) ?? 0 }
}

func inventoryItems(_ data: GameData, _ catalogue: Catalogue, _ category: InventoryItem.Category) -> [InventoryItem] {
    switch category {
    case .materials:
        return data.materials.sorted { $0.key < $1.key }.enumerated().map { i, entry in
            let ref = catalogue.materials[entry.key]
            return InventoryItem(id: i, key: entry.key, name: ref?.name ?? entry.key, rarity: ref?.rarity ?? 0,
                                 image: ref?.image ?? "/assets/materials/\(entry.key).png", count: entry.value)
        }
    case .weapons:
        return data.weapons.enumerated().map { i, w in
            let ref = catalogue.weapons[w.key]
            return InventoryItem(id: i, key: w.key, name: ref?.name ?? w.key, rarity: ref?.rarity ?? 0, image: ref?.image, weaponType: ref?.weapon, weapon: w)
        }
    case .artifacts:
        return data.artifacts.enumerated().map { i, a in
            let ref = catalogue.artifacts[a.setKey], piece = ref?.pieces?[a.slotKey]
            return InventoryItem(id: i, key: a.setKey, name: piece?.name ?? ref?.name ?? a.setKey, setName: ref?.name ?? a.setKey,
                                 rarity: a.rarity ?? ref?.rarity ?? 0, image: piece?.image, artifact: a)
        }
    }
}

struct InventoryFilters: Equatable {
    var search = ""
    var rarity = ""          // "", "5"…"1", "0"
    var set = ""
    var slot = ""
    var equipped = ""        // "", "any", "none", clé de personnage
    var sort = "level"       // level, levelAsc, rarity, name, cv, set, quantity
    var minLevel = ""
    var maxLevel = ""
}

func filterInventory(_ items: [InventoryItem], _ f: InventoryFilters) -> [InventoryItem] {
    let query = f.search.trimmingCharacters(in: .whitespaces).lowercased()
    let minLevel = Int(f.minLevel), maxLevel = Int(f.maxLevel)
    let kept = items.filter { item in
        (query.isEmpty || "\(item.name) \(item.setName)".lowercased().contains(query))
            && (f.rarity.isEmpty || String(item.rarity) == f.rarity)
            && (f.set.isEmpty || item.setKey == f.set)
            && (f.slot.isEmpty || item.slotKey == f.slot)
            && (f.equipped.isEmpty || (f.equipped == "none" ? item.location == nil : f.equipped == "any" ? item.location != nil : item.location == f.equipped))
            && (minLevel == nil || (item.level.map { $0 >= minLevel! } ?? false))
            && (maxLevel == nil || (item.level.map { $0 <= maxLevel! } ?? false))
    }
    return stableSorted(kept) { a, b in
        let la = a.level ?? 0, lb = b.level ?? 0
        switch f.sort {
        case "name": return compareText(a.name, b.name)
        case "set": let s = compareText(a.setName, b.setName); return s != 0 ? s : lb - la
        case "rarity": return b.rarity != a.rarity ? b.rarity - a.rarity : lb - la
        case "cv": return b.cv != a.cv ? (b.cv > a.cv ? 1 : -1) : lb - la
        case "quantity": return (b.count ?? 0) - (a.count ?? 0)
        case "levelAsc": return la - lb
        default: return lb != la ? lb - la : b.rarity - a.rarity
        }
    }
}

/// Tri stable avec un comparateur à la manière de JavaScript (négatif : a d'abord).
func stableSorted<T>(_ items: [T], by compare: (T, T) -> Int) -> [T] {
    items.enumerated().sorted { x, y in
        let c = compare(x.element, y.element)
        return c != 0 ? c < 0 : x.offset < y.offset
    }.map(\.element)
}

func stableSorted<T>(_ items: [T], by compare: (T, T) -> Double) -> [T] {
    stableSorted(items) { (a: T, b: T) -> Int in let c = compare(a, b); return c < 0 ? -1 : c > 0 ? 1 : 0 }
}

/// Arme et artéfacts associés à un personnage (characterEquipment).
struct CharacterLoadout {
    var weapons: [InventoryItem]
    var slots: [String: [InventoryItem]]
    var sets: [(key: String, name: String, image: String?, count: Int)]
    var identifiedSlots: Int
    var ambiguous: Bool
    var pieces: [Artifact] { slotOrder.flatMap { slots[$0] ?? [] }.compactMap(\.artifact) }
    var weapon: InventoryItem? { weapons.first }
}

func characterEquipment(_ data: GameData, _ catalogue: Catalogue, _ key: String) -> CharacterLoadout {
    let weapons = inventoryItems(data, catalogue, .weapons).filter { $0.location == key }
    let artifacts = inventoryItems(data, catalogue, .artifacts).filter { $0.location == key }
    var slots: [String: [InventoryItem]] = [:]
    for slot in slotOrder { slots[slot] = artifacts.filter { $0.slotKey == slot } }
    var sets: [(key: String, name: String, image: String?, count: Int)] = []
    for item in artifacts {
        if let i = sets.firstIndex(where: { $0.key == item.key }) { sets[i].count += 1 }
        else { sets.append((item.key, item.setName, catalogue.artifacts[item.key]?.pieces?["flower"]?.image, 1)) }
    }
    return CharacterLoadout(weapons: weapons, slots: slots, sets: sets,
                            identifiedSlots: slots.values.filter { !$0.isEmpty }.count,
                            ambiguous: weapons.count > 1 || slots.values.contains { $0.count > 1 })
}

/// Note d'une valeur CRIT (critGrade) : seuils fixes pour un 5★ +20.
func critGrade(_ cv: Double) -> (label: String, tier: String) {
    cv >= 45 ? ("Exceptionnel", "s") : cv >= 35 ? ("Excellent", "a") : cv >= 25 ? ("Bon", "b") : cv >= 15 ? ("Correct", "c") : ("Faible", "d")
}

/// Artéfacts 5★ sans propriétaire avec au moins 25 de valeur CRIT (forgottenArtifacts).
func forgottenArtifacts(_ data: GameData, limit: Int = 4) -> [Artifact] {
    let kept = data.artifacts.filter { ($0.location ?? "").isEmpty && $0.rarity == 5 && critValue($0) >= 25 }
    return Array(stableSorted(kept) { critValue($1) - critValue($0) }.prefix(limit))
}

/// Fichier GOOD de l'inventaire, réutilisable ici ou dans Genshin Optimizer (toGood).
func goodFile(_ data: GameData) throws -> Data {
    struct Good: Encodable {
        let format = "GOOD", version = 2, source = "Genshin Tracker"
        let characters: [Character], weapons: [Weapon], artifacts: [Artifact], materials: [String: Int]
    }
    let artifacts = data.artifacts.map { a -> Artifact in var copy = a; copy.manualId = nil; return copy }
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
    return try encoder.encode(Good(characters: data.characters, weapons: data.weapons, artifacts: artifacts, materials: data.materials))
}

/// localeCompare du site : -1, 0 ou 1.
func compareText(_ a: String, _ b: String) -> Int {
    switch a.compare(b, options: [], range: nil, locale: appLocale) { case .orderedAscending: -1; case .orderedDescending: 1; default: 0 }
}
