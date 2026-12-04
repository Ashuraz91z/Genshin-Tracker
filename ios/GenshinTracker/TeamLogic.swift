import Foundation

// Portage fidèle de web/lib/team.mjs (analyse d'équipe, scénarios de simulation) et web/lib/recommend.mjs (archétypes, conseils).

private let healers = ["Bennett", "Barbara", "SangonomiyaKokomi", "Qiqi", "Jean", "Diona", "Noelle", "Baizhu", "Yaoyao", "KukiShinobu", "Charlotte", "Dori", "Sigewinne", "Xianyun", "Mika", "Xilonen", "Chevreuse", "Kaveh", "Furina", "Escoffier", "Aino", "Lauma"]
private let shielders = ["Zhongli", "Diona", "Noelle", "Layla", "Thoma", "Kirara", "Beidou", "Xinyan", "Yanfei", "Citlali", "LanYan", "Candace"]
private let groupSets = ["NoblesseOblige", "ViridescentVenerer", "TenacityOfTheMillelith", "Instructor", "DeepwoodMemories", "ArchaicPetra", "ScrollOfTheHeroOfCinderCity", "SongOfDaysPast"]
private let resonances: [String: String] = ["Pyro": "Fervent Flammes : +25 % ATQ", "Hydro": "Cœur d’eau : +25 % PV max", "Cryo": "Glace pénétrante : +15 % taux CRIT contre les ennemis Cryo/gelés",
                                            "Électro": "Électricité surchargée : particules d’énergie en plus", "Anémo": "Vent porteur : −5 % TdR, endurance réduite",
                                            "Géo": "Roc inébranlable : boucliers renforcés, +15 % DGT sous bouclier", "Dendro": "Vigueur luxuriante : +50 à +100 de maîtrise élémentaire"]
private let reactions: [([String], String)] = [(["Pyro", "Hydro"], "Vaporisation (×1,5 à ×2)"), (["Pyro", "Cryo"], "Fonte (×1,5 à ×2)"), (["Hydro", "Cryo"], "Gel (contrôle)"),
                                               (["Électro", "Dendro"], "Catalyse / Aggravation"), (["Hydro", "Dendro"], "Floraison"), (["Hydro", "Électro"], "Électrocharge"),
                                               (["Pyro", "Électro"], "Surcharge"), (["Cryo", "Électro"], "Supraconduction"), (["Pyro", "Dendro"], "Combustion")]

/// Nom d'élément du site (« Anémo », « Électro »…), vide pour le Voyageur sans élément.
func elementName(_ element: String?) -> String { ["Anemo": "Anémo", "Electro": "Électro", "Geo": "Géo"][element ?? ""] ?? element ?? "" }

/// Comptage des éléments dans l'ordre d'apparition (Object.keys d'un objet JS).
private func elementCounts(_ els: [String]) -> (order: [String], counts: [String: Int]) {
    var order: [String] = [], counts: [String: Int] = [:]
    for e in els { if counts[e] == nil { order.append(e) }; counts[e, default: 0] += 1 }
    return (order, counts)
}

struct TeamAnalysis { var good: [String] = []; var bad: [String] = []; var info: [String] = [] }

func analyzeTeam(_ keys: [String], _ data: GameData, _ catalogue: Catalogue) -> TeamAnalysis {
    var out = TeamAnalysis()
    let members = keys.filter { !$0.isEmpty }.map { k in (key: k, char: data.characters.first { c in c.key == k }, ref: catalogue.characters[k]) }
    guard !members.isEmpty else { return out }
    let name = { (m: (key: String, char: Character?, ref: CatalogueCharacter?)) in m.ref?.name ?? m.key }
    let (order, counts) = elementCounts(members.map { elementName($0.ref?.element) })
    if members.count < 4 {
        out.bad.append("Équipe incomplète : \(members.count)/4. Les résonances élémentaires demandent 4 membres.")
    } else {
        let res = order.filter { counts[$0]! >= 2 && resonances[$0] != nil }.map { resonances[$0]! }
        if !res.isEmpty { out.good.append("Résonance : " + res.joined(separator: " · ")) }
        else if order.count == 4 { out.info.append("Quatre éléments différents : résonance Protection (+15 % RÉS à tous les éléments).") }
    }
    var found = reactions.filter { $0.0.allSatisfy { counts[$0] != nil } }.map(\.1)
    if counts["Anémo"] != nil && order.contains(where: { ["Pyro", "Hydro", "Électro", "Cryo"].contains($0) }) { found.append("Dispersion (réduction de RÉS avec Viridescent)") }
    if counts["Géo"] != nil && members.count > 1 && order.count > 1 { found.append("Cristallisation (boucliers)") }
    if !found.isEmpty { out.good.append("Réactions possibles : " + found.joined(separator: ", ") + ".") }
    else if members.count > 1 { out.bad.append("Aucune réaction élémentaire forte : les dégâts reposent uniquement sur les statistiques brutes.") }
    let sustain = members.filter { healers.contains($0.key) || shielders.contains($0.key) }
    if !sustain.isEmpty { out.good.append("Survie assurée par " + sustain.map(name).joined(separator: ", ") + ".") }
    else if members.count >= 3 { out.bad.append("Pas de soigneur ni de bouclier identifié : l’équipe peut manquer de confort dans les Abysses.") }
    var fourSets: [String: [String]] = [:], fourOrder: [String] = []
    for m in members {
        let eq = characterEquipment(data, catalogue, m.key), pieces = eq.pieces
        var sets: [String: Int] = [:], setOrder: [String] = []
        for a in pieces { if sets[a.setKey] == nil { setOrder.append(a.setKey) }; sets[a.setKey, default: 0] += 1 }
        for set in setOrder where sets[set]! >= 4 { if fourSets[set] == nil { fourOrder.append(set) }; fourSets[set, default: []].append(name(m)) }
        guard let c = m.char else { continue }
        var issues: [String] = []
        let level = c.level ?? 1
        if level < 80 { issues.append("niveau \(level) (visez 80+)") }
        if let w = eq.weapon { if (w.level ?? 0) < 80 { issues.append("\(w.name) niveau \(w.level ?? 0)") } } else { issues.append("aucune arme identifiée") }
        if pieces.count < 5 { issues.append("\(5 - pieces.count) artéfact(s) non identifié(s)") }
        let cv = pieces.reduce(0) { $0 + critValue($1) }
        if pieces.count == 5 && cv >= 150 { out.good.append("\(name(m)) : artéfacts solides (CV \(Int(cv.rounded()))).") }
        if max(c.talent?.skill ?? 1, c.talent?.burst ?? 1) < 6 && level >= 70 {
            issues.append("aptitudes basses (\(c.talent?.auto.map(String.init) ?? "undefined")/\(c.talent?.skill.map(String.init) ?? "undefined")/\(c.talent?.burst.map(String.init) ?? "undefined"))")
        }
        if !issues.isEmpty { out.bad.append("\(name(m)) : \(issues.joined(separator: ", ")).") }
    }
    for set in fourOrder where groupSets.contains(set) && fourSets[set]!.count > 1 {
        out.bad.append("\(catalogue.artifacts[set]?.name ?? set) 4 pièces porté par \(fourSets[set]!.joined(separator: " et ")) : le bonus d’équipe ne se cumule pas.")
    }
    out.info.append("Les rôles (soin, bouclier) viennent d’une liste interne : un personnage récent peut manquer.")
    return out
}

/// Résumé d'une composition sans équipement : résonance, réactions et survie (teamSummary).
func teamSummary(_ keys: [String], _ catalogue: Catalogue) -> String {
    let (order, counts) = elementCounts(keys.map { elementName(catalogue.characters[$0]?.element) })
    let res = order.filter { counts[$0]! >= 2 && resonances[$0] != nil }.map { resonances[$0]!.components(separatedBy: " :")[0] }
    var found = reactions.filter { $0.0.allSatisfy { counts[$0] != nil } }.map { $0.1.components(separatedBy: " (")[0] }
    if counts["Anémo"] != nil && order.contains(where: { ["Pyro", "Hydro", "Électro", "Cryo"].contains($0) }) { found.append("Dispersion") }
    if counts["Géo"] != nil && order.count > 1 { found.append("Cristallisation") }
    let sustain = keys.filter { healers.contains($0) || shielders.contains($0) }.map { catalogue.characters[$0]?.name ?? $0 }
    return [res.isEmpty ? nil : "Résonance : " + res.joined(separator: ", "), found.isEmpty ? nil : "Réactions : " + found.joined(separator: ", "),
            sustain.isEmpty ? nil : "Survie : " + sustain.joined(separator: ", ")].compactMap { $0 }.joined(separator: " · ")
}

// MARK: - Scénarios « Avec ce que vous avez » et « Au maximum du jeu »

private let elementDmg = ["Pyro": "pyro_dmg_", "Hydro": "hydro_dmg_", "Cryo": "cryo_dmg_", "Électro": "electro_dmg_", "Anémo": "anemo_dmg_", "Géo": "geo_dmg_", "Dendro": "dendro_dmg_"]
private let avgRoll: [String: Double] = ["critRate_": 3.3, "critDMG_": 6.6, "atk_": 4.96, "enerRech_": 5.51, "eleMas": 19.82, "hp_": 4.96, "def_": 6.2, "hp": 253.94, "atk": 16.54, "def": 19.68]
private func round1(_ x: Double) -> Double { (x * 10).rounded(.toNearestOrAwayFromZero) / 10 }

/// Profil « bien farmé » : 3 jets taux CRIT, 3 jets DGT CRIT, 1 ATQ %, 1 recharge par pièce (≈ 40 CV).
private func farmedPiece(_ set: String, _ slot: String, _ main: String, _ location: String) -> Artifact {
    let keys = ["critRate_", "critDMG_", "atk_", "enerRech_", "eleMas", "hp_"].filter { $0 != main }.prefix(4)
    var rolls = keys.map { (key: $0, n: Double(["critRate_": 3, "critDMG_": 3][$0] ?? 1)) }
    if main == "critRate_" || main == "critDMG_", let i = rolls.firstIndex(where: { $0.key == "atk_" }) { rolls[i].n += 2 }
    return Artifact(setKey: set, slotKey: slot, level: 20, rarity: 5, mainStatKey: main, location: location, lock: false,
                    substats: rolls.map { Substat(key: $0.key, value: round1(avgRoll[$0.key]! * $0.n)) })
}

/// Renforcement : chaque palier de +4 restant ajoute un jet moyen à la meilleure sous-statistique CRIT présente.
private func upgradedPiece(_ a: Artifact) -> Artifact {
    let maxLevel = a.rarity == 5 ? 20 : a.rarity == 4 ? 16 : 12, extra = max(0, maxLevel / 4 - (a.level ?? 0) / 4)
    var subs = a.substats ?? []
    for _ in 0..<extra {
        if subs.count < 4, let key = ["critRate_", "critDMG_", "atk_", "enerRech_"].first(where: { k in k != a.mainStatKey && !subs.contains { $0.key == k } }) {
            subs.append(Substat(key: key, value: avgRoll[key])); continue
        }
        if let i = subs.firstIndex(where: { $0.key == "critDMG_" }) ?? subs.firstIndex(where: { $0.key == "critRate_" }) ?? (subs.isEmpty ? nil : 0) {
            subs[i].value = min(substatLimits[subs[i].key] ?? .infinity, round1((subs[i].value ?? 0) + (avgRoll[subs[i].key] ?? 0)))
        }
    }
    var out = a; out.level = maxLevel; out.substats = subs
    return out
}

/// Pièce scannée avec une sous-statistique illisible : complétée par une statistique neutre.
private func complete(_ a: Artifact) -> Artifact {
    var subs = a.substats ?? []
    for key in ["atk_", "enerRech_", "eleMas", "hp_", "def_", "atk", "hp", "def"]
    where subs.count < minimumSubstats(a.rarity ?? 0, a.level ?? 0) && key != a.mainStatKey && !subs.contains(where: { $0.key == key }) {
        subs.append(Substat(key: key, value: avgRoll[key] ?? 0))
    }
    var out = a; out.substats = subs
    return out
}

private struct Candidate { let i: Int; let piece: Artifact; let score: Double; let setKey: String }

/// Meilleures pièces de l'inventaire : 4 pièces du set visé si possible, puis meilleure valeur CRIT une fois renforcées.
private func inventoryPieces(_ set: String, _ mains: [String: String], _ artifacts: [Artifact], _ used: Set<Int>) -> [Candidate?] {
    let fit = slotOrder.map { s in
        stableSorted(artifacts.enumerated().filter { $0.element.slotKey == s && $0.element.mainStatKey == mains[s] && ($0.element.rarity ?? 0) >= 4 && !used.contains($0.offset) }
            .map { x -> Candidate in let piece = upgradedPiece(complete(x.element)); return Candidate(i: x.offset, piece: piece, score: critValue(piece), setKey: x.element.setKey) }) { $1.score - $0.score }
    }
    let any = fit.map(\.first), inSet = fit.map { $0.first { $0.setKey == set } }
    var best = any, total = -1.0
    if inSet.compactMap({ $0 }).count >= 4 {
        for off in 0..<5 {
            let combo = inSet.enumerated().map { j, x in j == off ? any[j] : x }
            if combo.contains(where: { $0 == nil }) { continue }
            let sum = combo.reduce(0) { $0 + $1!.score }
            if sum > total { total = sum; best = combo }
        }
    }
    return best
}

struct WeaponChoice: Hashable, Identifiable {
    var key: String; var index: Int?; var name: String; var rarity: Int; var refinement: Int?; var location: String?
    var id: String { index.map(String.init) ?? key }
}

func weaponChoices(_ key: String, _ data: GameData, _ catalogue: Catalogue, _ metadata: SimMetadata, ideal: Bool) -> [WeaponChoice] {
    let type = catalogue.characters[key]?.weapon
    if ideal {
        return catalogue.weapons.filter { $0.value.weapon == type && metadata.weapons[$0.key] != nil }
            .sorted { $0.key < $1.key }
            .map { WeaponChoice(key: $0.key, name: $0.value.name ?? $0.key, rarity: $0.value.rarity ?? 0) }
    }
    return data.weapons.enumerated().filter { catalogue.weapons[$0.element.key]?.weapon == type && metadata.weapons[$0.element.key] != nil }
        .map { WeaponChoice(key: $0.element.key, index: $0.offset, name: catalogue.weapons[$0.element.key]?.name ?? $0.element.key,
                            rarity: catalogue.weapons[$0.element.key]?.rarity ?? 0, refinement: $0.element.refinement, location: $0.element.location) }
}

func defaultWeapon(_ key: String, _ data: GameData, _ catalogue: Catalogue, _ metadata: SimMetadata, _ planner: PlannerData?, ideal: Bool, taken: [Int] = []) -> WeaponChoice? {
    let list = weaponChoices(key, data, catalogue, metadata, ideal: ideal).filter { ideal || !taken.contains($0.index ?? -1) }
    let atk = { (w: WeaponChoice) in planner?.weapons[w.key]?.baseAtk ?? 0 }
    if ideal {
        let current = data.weapons.first { $0.location == key }
        if let current, let own = list.first(where: { $0.key == current.key && $0.rarity == 5 }) { return own }
        return stableSorted(list) { a, b -> Double in b.rarity != a.rarity ? Double(b.rarity - a.rarity) : atk(b) - atk(a) }.first
    }
    let top = list.map(\.rarity).max() ?? Int.min
    return list.first { $0.location == key && $0.rarity >= top }
        ?? stableSorted(list) { a, b -> Double in b.rarity != a.rarity ? Double(b.rarity - a.rarity) : (b.refinement ?? 0) != (a.refinement ?? 0) ? Double((b.refinement ?? 0) - (a.refinement ?? 0)) : atk(b) - atk(a) }.first
}

/// Réglages des niveaux 2 et 3 (TeamInsights.jsx opts).
struct ScenarioOptions: Equatable {
    struct Member: Equatable { var weapon = ""; var idealWeapon = ""; var constellation: Int?; var refinement: Int?; var set = "" }
    var constellation = 0
    var refinement = 1
    var farmed = false
    var members: [String: Member] = [:]
}

/// Relevé virtuel pour un scénario, réutilisé tel quel par buildSimulation (scenarioData).
func scenarioData(ideal: Bool, _ keys: [String], _ data: GameData, _ catalogue: Catalogue, _ metadata: SimMetadata, _ planner: PlannerData?, _ options: ScenarioOptions) -> GameData {
    var next = data
    var taken: [Int] = [], usedPieces = Set<Int>()
    // Les pièces de l'inventaire d'origine, repérées par leur position : une pièce prise est retirée du relevé virtuel.
    var removed = Set<Int>()
    var added: [Artifact] = []
    for key in keys where !key.isEmpty {
        guard let ci = next.characters.firstIndex(where: { $0.key == key }) else { continue }
        let o = options.members[key] ?? ScenarioOptions.Member()
        next.characters[ci].level = 90; next.characters[ci].ascension = 6; next.characters[ci].talent = Talent(auto: 10, skill: 10, burst: 10)
        if ideal { next.characters[ci].constellation = max(next.characters[ci].constellation ?? 0, o.constellation ?? options.constellation) }
        let choices = weaponChoices(key, data, catalogue, metadata, ideal: ideal)
        let chosen = ideal ? o.idealWeapon : o.weapon
        let pick = !chosen.isEmpty ? choices.first { ideal ? $0.key == chosen : String($0.index ?? -1) == chosen }
            : defaultWeapon(key, data, catalogue, metadata, planner, ideal: ideal, taken: taken)
        for i in next.weapons.indices where next.weapons[i].location == key { next.weapons[i].location = "" }
        if let pick {
            if ideal {
                let refine = max(o.refinement ?? options.refinement, data.weapons.filter { $0.key == pick.key }.map { $0.refinement ?? 1 }.max() ?? 1)
                next.weapons.append(Weapon(key: pick.key, level: 90, ascension: 6, refinement: refine, location: key, lock: false))
            } else if let index = pick.index {
                taken.append(index)
                next.weapons[index].level = 90; next.weapons[index].ascension = 6; next.weapons[index].location = key
            }
        }
        let current = data.artifacts.filter { $0.location == key }
        let bySlot = Dictionary(slotOrder.map { s in (s, current.first { $0.slotKey == s }) }, uniquingKeysWith: { a, _ in a })
        var counts: [String: Int] = [:], order: [String] = []
        for a in current { if counts[a.setKey] == nil { order.append(a.setKey) }; counts[a.setKey, default: 0] += 1 }
        let set = !o.set.isEmpty ? o.set : stableSorted(order.filter { metadata.artifacts[$0] != nil }) { counts[$1]! - counts[$0]! }.first ?? "GladiatorsFinale"
        let element = elementDmg[elementName(catalogue.characters[key]?.element)] ?? "atk_"
        let mains = ["flower": "hp", "plume": "atk", "sands": (bySlot["sands"] ?? nil)?.mainStatKey ?? "atk_",
                     "goblet": (bySlot["goblet"] ?? nil)?.mainStatKey ?? element, "circlet": (bySlot["circlet"] ?? nil)?.mainStatKey ?? "critRate_"]
        let owned = options.farmed ? [] : inventoryPieces(set, mains, data.artifacts, usedPieces)
        let picked: [Candidate?] = slotOrder.enumerated().map { j, s in
            guard j < owned.count, let x = owned[j] else { return nil }
            let farmed = farmedPiece(set, s, mains[s]!, key)
            return !ideal || (x.setKey == set && x.score > critValue(farmed)) ? x : nil
        }
        for x in picked { if let x { usedPieces.insert(x.i); removed.insert(x.i) } }
        // Pièces équipées par ce membre : retirées, remplacées par le scénario.
        for (i, a) in data.artifacts.enumerated() where a.location == key { removed.insert(i) }
        added.removeAll { $0.location == key }
        added += slotOrder.enumerated().map { j, s in
            if let x = picked[j] { var p = x.piece; p.location = key; return p }
            return farmedPiece(set, s, mains[s]!, key)
        }
    }
    next.artifacts = data.artifacts.enumerated().filter { !removed.contains($0.offset) }.map(\.element) + added
    return next
}

// MARK: - Recommandations (web/lib/recommend.mjs)

struct Archetype: Identifiable { let id: String; var power = 1.0; let name: String; let tag: String; let text: String; let slots: [[String]] }

let archetypes: [Archetype] = [
    Archetype(id: "national", name: "Vaporisation « National »", tag: "Polyvalente", text: "Xiangling et Bennett boostés par un Hydro hors champ : très forte et accessible.", slots: [["Xiangling"], ["Bennett"], ["Xingqiu", "Yelan"], ["KaedeharaKazuha", "Sucrose", "Chongyun"]]),
    Archetype(id: "raiden-national", name: "Raiden National", tag: "Polyvalente", text: "Raiden recharge l’équipe et déclenche les réactions des soutiens hors champ.", slots: [["RaidenShogun"], ["Xiangling"], ["Bennett"], ["Xingqiu", "Yelan"]]),
    Archetype(id: "raiden-hyper", name: "Raiden hypercarry", tag: "Monocible", text: "Raiden au centre, buffée par Sara, Bennett et une dispersion.", slots: [["RaidenShogun"], ["KujouSara"], ["Bennett"], ["KaedeharaKazuha", "Sucrose"]]),
    Archetype(id: "hutao", name: "Hu Tao Vaporisation", tag: "Monocible", text: "Hu Tao vaporise grâce à un Hydro hors champ, protégée par un bouclier.", slots: [["HuTao"], ["Xingqiu", "Yelan"], ["Yelan", "Furina", "Xingqiu"], ["Zhongli", "Xilonen", "Layla"]]),
    Archetype(id: "skirk", name: "Skirk Cryo/Hydro", tag: "Monocible", text: "Skirk avec des soutiens uniquement Cryo et Hydro.", slots: [["Skirk"], ["Escoffier", "Shenhe", "Citlali"], ["Furina", "Yelan", "Xingqiu", "SangonomiyaKokomi"], ["Citlali", "Shenhe", "Escoffier", "Diona", "Charlotte", "Mona"]]),
    Archetype(id: "freeze", name: "Ayaka Gel", tag: "Contrôle", text: "Gel permanent : sûr dans les Abysses et très fort contre les groupes.", slots: [["KamisatoAyaka"], ["Shenhe", "Escoffier"], ["KaedeharaKazuha", "Sucrose", "Venti"], ["SangonomiyaKokomi", "Furina", "Mona"]]),
    Archetype(id: "ganyu-melt", name: "Ganyu Fonte", tag: "Zone", text: "Ganyu fait fondre avec l’application Pyro de Xiangling et Bennett.", slots: [["Ganyu"], ["Xiangling"], ["Bennett"], ["Zhongli", "Layla", "Diona"]]),
    Archetype(id: "neuvi", name: "Neuvillette Hydro", tag: "Zone", text: "Neuvillette porté par Furina et une dispersion, avec un soigneur ou un bouclier.", slots: [["Neuvillette"], ["Furina"], ["KaedeharaKazuha", "Sucrose"], ["Zhongli", "Baizhu", "Xilonen"]]),
    Archetype(id: "mavuika", name: "Mavuika Fonte", tag: "Natlan", text: "Mavuika et ses soutiens de Natlan pour une fonte surpuissante.", slots: [["Mavuika"], ["Citlali"], ["Xilonen"], ["Bennett", "Furina"]]),
    Archetype(id: "arle", name: "Arlecchino Vaporisation", tag: "Monocible", text: "Arlecchino vaporise avec un Hydro hors champ et Bennett.", slots: [["Arlecchino"], ["Bennett"], ["Yelan", "Xingqiu", "Furina"], ["KaedeharaKazuha", "Xianyun", "Sucrose"]]),
    Archetype(id: "hyperbloom", name: "Hyperfloraison", tag: "Zone", text: "Graines de Floraison transformées par l’Électro : très peu dépendante des artéfacts.", slots: [["Nahida", "Alhaitham"], ["Xingqiu", "Yelan", "Furina"], ["KukiShinobu", "RaidenShogun"], ["Alhaitham", "Collei", "Yaoyao", "Baizhu"]]),
    Archetype(id: "bloom", name: "Floraison Nilou", tag: "Zone", text: "Nilou transforme la Floraison en Bourgeons de Dendro très puissants.", slots: [["Nilou"], ["Nahida"], ["SangonomiyaKokomi", "Yelan", "Furina"], ["Baizhu", "Yaoyao", "Collei"]]),
    Archetype(id: "aggravate", name: "Cyno Aggravation", tag: "Monocible", text: "Cyno et Fischl exploitent la Catalyse de Nahida.", slots: [["Cyno"], ["Nahida"], ["Fischl", "Beidou"], ["Baizhu", "Zhongli", "Yaoyao"]]),
    Archetype(id: "lunar-charged", name: "Électrocharge lunaire", tag: "Nod-Krai", text: "Flins et Ineffa déclenchent l’Électrocharge lunaire avec un Hydro de Nod-Krai.", slots: [["Flins"], ["Ineffa"], ["Columbina", "Aino", "Furina"], ["Sucrose", "Jahoda", "Ifa", "KaedeharaKazuha"]]),
    Archetype(id: "lunar-bloom", name: "Floraison lunaire", tag: "Nod-Krai", text: "Lauma et Nefer autour de la Floraison lunaire.", slots: [["Nefer"], ["Lauma"], ["Columbina", "Aino", "Furina"], ["Nahida", "Baizhu"]]),
    Archetype(id: "navia", name: "Navia Cristallisation", tag: "Géo", text: "Navia consomme les fragments de Cristallisation.", slots: [["Navia"], ["Furina", "Xingqiu"], ["Xilonen", "Zhongli"], ["Bennett", "Fischl"]]),
    Archetype(id: "mono-geo", name: "Mono Géo", tag: "Géo", text: "Itto ou Chiori avec Gorou et une résonance Géo.", slots: [["AratakiItto", "Chiori"], ["Gorou"], ["Zhongli", "Xilonen"], ["Albedo", "Chiori"]]),
    Archetype(id: "plunge", name: "Plongée Xianyun", tag: "Monocible", text: "Xiao enchaîne les attaques plongeantes grâce à Xianyun.", slots: [["Xiao"], ["Xianyun"], ["Furina"], ["Bennett", "Faruzan"]]),
    Archetype(id: "taser", power: 0.85, name: "Électrocharge accessible", tag: "Gratuite", text: "Beidou, Fischl et Xingqiu : simple, solide et avec des 4★.", slots: [["Beidou"], ["Fischl"], ["Xingqiu"], ["Sucrose", "KaedeharaKazuha"]]),
    Archetype(id: "f2p-bloom", power: 0.85, name: "Floraison accessible", tag: "Gratuite", text: "Floraison avec des personnages faciles à obtenir.", slots: [["Nahida", "Collei"], ["Xingqiu", "Barbara"], ["SangonomiyaKokomi", "Barbara", "Xingqiu"], ["Collei", "Yaoyao", "Kirara"]]),
]

/// Investissement d'un personnage sur 100 (buildScore).
func buildScore(_ key: String, _ data: GameData, _ catalogue: Catalogue) -> Int {
    guard let c = data.characters.first(where: { $0.key == key }) else { return 0 }
    let eq = characterEquipment(data, catalogue, key), pieces = eq.pieces, cv = pieces.reduce(0) { $0 + critValue($1) }
    let talents = Double((c.talent?.auto ?? 1) + (c.talent?.skill ?? 1) + (c.talent?.burst ?? 1)) / 30
    let score = 0.3 * Double(c.level ?? 0) / 90 + 0.25 * talents + 0.2 * Double(pieces.count) / 5 + 0.15 * min(1, cv / 180) + 0.1 * Double(eq.weapon?.level ?? 0) / 90
    return Int((100 * score).rounded(.toNearestOrAwayFromZero))
}

struct TeamRecommendation: Identifiable {
    let archetype: Archetype
    var picked: [String], missing: [[String]], coverage: Double, build: Int, score: Int
    var id: String { archetype.id }
}

func recommendTeams(_ data: GameData, _ catalogue: Catalogue, limit: Int = 8) -> [TeamRecommendation] {
    let owned = Set(data.characters.map(\.key))
    var scores: [String: Int] = [:]
    for c in data.characters { scores[c.key] = buildScore(c.key, data, catalogue) }
    let all = archetypes.map { a -> TeamRecommendation in
        var picked: [String] = [], missing: [[String]] = [], preference = 0.0
        for slot in a.slots {
            guard let i = slot.firstIndex(where: { owned.contains($0) && !picked.contains($0) }) else { missing.append(slot.filter { !picked.contains($0) }); continue }
            picked.append(slot[i]); preference += 1 - Double(i) / Double(slot.count)
        }
        let coverage = Double(picked.count) / 4
        let build = picked.isEmpty ? 0 : Double(picked.reduce(0) { $0 + scores[$1]! }) / Double(picked.count)
        let core = owned.contains(a.slots[0][0]) || a.slots[0].contains { owned.contains($0) }
        let raw = a.power * (core ? coverage * 55 + preference / 4 * 15 + build * 0.3 : coverage * 30)
        return TeamRecommendation(archetype: a, picked: picked, missing: missing, coverage: coverage, build: Int(build.rounded(.toNearestOrAwayFromZero)),
                                  score: min(100, Int(raw.rounded(.toNearestOrAwayFromZero))))
    }
    return Array(stableSorted(all.filter { $0.picked.count >= 2 }) { $1.score - $0.score }.prefix(limit))
}

struct TeamAdvice {
    var archetype: Archetype?
    var swaps: [(add: String, remove: String?, text: String)]
    var invest: [(key: String, score: Int)]
    var analysis: TeamAnalysis
}

func adviseTeam(_ keys: [String], _ data: GameData, _ catalogue: Catalogue) -> TeamAdvice {
    let members = keys.filter { !$0.isEmpty }, owned = Set(data.characters.map(\.key))
    let match = stableSorted(archetypes.map { a in (a: a, overlap: members.filter { a.slots.joined().contains($0) }.count) }) { $1.overlap - $0.overlap }.first
    var swaps: [(add: String, remove: String?, text: String)] = []
    if let match, match.overlap >= 2 {
        var used = Set<String>(), open: [[String]] = []
        for slot in match.a.slots {
            if let k = slot.first(where: { members.contains($0) && !used.contains($0) }) { used.insert(k) } else { open.append(slot) }
        }
        let extra = members.filter { !used.contains($0) }
        for (i, slot) in open.enumerated() {
            if let alt = slot.first(where: { k in owned.contains(k) && !members.contains(k) && !swaps.contains { $0.add == k } }) {
                swaps.append((alt, i < extra.count ? extra[i] : nil, "L’archétype « \(match.a.name) » prévoit \(catalogue.characters[alt]?.name ?? alt) à cette place, et vous l’avez."))
            }
        }
    }
    let invest = stableSorted(members.map { (key: $0, score: buildScore($0, data, catalogue)) }) { $0.score - $1.score }
    return TeamAdvice(archetype: (match?.overlap ?? 0) >= 2 ? match?.a : nil, swaps: swaps, invest: invest, analysis: analyzeTeam(members, data, catalogue))
}
