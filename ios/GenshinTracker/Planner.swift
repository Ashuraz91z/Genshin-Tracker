import Foundation

// Portage fidèle de web/lib/planner.mjs : coûts d'élévation et d'aptitudes, jours des donjons, plan de farm et guide d'amélioration.
// Données : web/public/assets/planner.json (planner.en.json en anglais), téléchargées depuis le site et gardées sur l'appareil.

struct Cost: Decodable, Hashable { var key: String; var count: Int }

struct PlannerData: Decodable {
    struct CharacterPlan: Decodable { var ascension: [[Cost]] = []; var talents: [[Cost]]?; var talentBook: String? }
    struct WeaponPlan: Decodable { var ascension: [[Cost]] = []; var material: String?; var baseAtk: Double? }
    struct MaterialDays: Decodable, Hashable { var days: [Int]; var domain: String }
    struct Drop: Decodable { var n: String; var c: Double?; var b: Int?; var i: String? }
    struct Foes: Decodable { var avoid: [String]? }
    /// Épreuve d'un donjon : [numéro, rang d'aventure, rareté].
    struct Tier: Decodable {
        var name: String, rank: Int, rarity: Int
        init(from decoder: Decoder) throws {
            var c = try decoder.unkeyedContainer()
            name = try c.decode(String.self); rank = try c.decode(Int.self); rarity = (try? c.decode(Int.self)) ?? 0
        }
        init(_ name: String, _ rank: Int, _ rarity: Int) { self.name = name; self.rank = rank; self.rarity = rarity }
    }

    var domainPlaces: [String: [String]] = [:]
    var domainTiers: [String: [Tier]] = [:]
    var materialDays: [String: MaterialDays] = [:]
    var characters: [String: CharacterPlan] = [:]
    var weapons: [String: WeaponPlan] = [:]
    var artifactDomains: [String: [String]] = [:]
    var drops: [String: [Drop]] = [:]
    var domainFoes: [String: Foes] = [:]

    init() {}
    enum CodingKeys: String, CodingKey { case domainPlaces, domainTiers, materialDays, characters, weapons, artifactDomains, drops, domainFoes }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        domainPlaces = (try? c.decode(LossyDict<[String]>.self, forKey: .domainPlaces))?.items ?? [:]
        domainTiers = (try? c.decode(LossyDict<[Tier]>.self, forKey: .domainTiers))?.items ?? [:]
        materialDays = (try? c.decode(LossyDict<MaterialDays>.self, forKey: .materialDays))?.items ?? [:]
        characters = (try? c.decode(LossyDict<CharacterPlan>.self, forKey: .characters))?.items ?? [:]
        weapons = (try? c.decode(LossyDict<WeaponPlan>.self, forKey: .weapons))?.items ?? [:]
        artifactDomains = (try? c.decode(LossyDict<[String]>.self, forKey: .artifactDomains))?.items ?? [:]
        drops = (try? c.decode(LossyDict<[Drop]>.self, forKey: .drops))?.items ?? [:]
        domainFoes = (try? c.decode(LossyDict<Foes>.self, forKey: .domainFoes))?.items ?? [:]
    }
}

let dayNames = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"]
/// Jour de la semaine comme Date.getDay() (0 = dimanche).
func weekday(_ date: Date = Date(), calendar: Calendar = .current) -> Int { calendar.component(.weekday, from: date) - 1 }
/// Les donjons de maîtrise et de forge sont ouverts le dimanche pour tous les matériaux.
func openOn(_ info: PlannerData.MaterialDays, _ day: Int) -> Bool { day == 0 || info.days.contains(day) }
func daysLabel(_ info: PlannerData.MaterialDays) -> String { (info.days.map { t(dayNames[$0]) } + [t("Dimanche")]).joined(separator: " / ") }

/// Cible d'un objectif : élévation et niveau d'aptitude (un seul pour les trois, ou un par aptitude).
struct Target: Equatable {
    var ascension: Int
    var talents: [String: Int]
    init(ascension: Int, talent: Int) { self.ascension = ascension; talents = ["auto": talent, "skill": talent, "burst": talent] }
    init(ascension: Int, auto: Int, skill: Int, burst: Int) { self.ascension = ascension; talents = ["auto": auto, "skill": skill, "burst": burst] }
    func talent(_ name: String) -> Int { talents[name] ?? 10 }
    static let all = Target(ascension: 6, talent: 10)
}

private func add(_ totals: inout [String: Int], _ items: [Cost]) { for i in items { totals[i.key, default: 0] += i.count } }

/// Seulement élévations et aptitudes : l'EXP des niveaux n'est pas comptée (comme le site).
func characterNeeds(_ c: Character, _ plan: PlannerData.CharacterPlan?, _ target: Target = .all) -> [String: Int] {
    var totals: [String: Int] = [:]
    guard let plan else { return totals }
    var a = c.ascension ?? 0
    while a < target.ascension { if a < plan.ascension.count { add(&totals, plan.ascension[a]) }; a += 1 }
    for name in talentNames {
        var level = c.talent?[name] ?? 1
        while level < target.talent(name) {
            if let talents = plan.talents, level - 1 >= 0, level - 1 < talents.count { add(&totals, talents[level - 1]) }
            level += 1
        }
    }
    return totals
}

func weaponNeeds(_ w: Weapon, _ plan: PlannerData.WeaponPlan?) -> [String: Int] {
    var totals: [String: Int] = [:]
    var a = w.ascension ?? 0
    while a < 6 { if let plan, a < plan.ascension.count { add(&totals, plan.ascension[a]) }; a += 1 }
    return totals
}

struct Shortfall: Hashable { var key: String; var count: Int; var owned: Int; var missing: Int }

/// Besoins comparés aux matériaux possédés, dans l'ordre d'insertion des besoins (comme Object.entries).
func shortfall(_ needs: [(key: String, count: Int)], _ materials: [String: Int]) -> [Shortfall] {
    needs.map { Shortfall(key: $0.key, count: $0.count, owned: materials[$0.key] ?? 0, missing: max(0, $0.count - (materials[$0.key] ?? 0))) }
}

/// Totaux ordonnés comme un objet JS rempli dans l'ordre : on garde l'ordre de première apparition.
func orderedNeeds(_ c: Character, _ plan: PlannerData.CharacterPlan?, _ target: Target = .all) -> [(key: String, count: Int)] {
    guard let plan else { return [] }
    var order: [String] = [], totals: [String: Int] = [:]
    func push(_ items: [Cost]) { for i in items { if totals[i.key] == nil { order.append(i.key) }; totals[i.key, default: 0] += i.count } }
    var a = c.ascension ?? 0
    while a < target.ascension { if a < plan.ascension.count { push(plan.ascension[a]) }; a += 1 }
    for name in talentNames {
        var level = c.talent?[name] ?? 1
        while level < target.talent(name) {
            if let talents = plan.talents, level - 1 >= 0, level - 1 < talents.count { push(talents[level - 1]) }
            level += 1
        }
    }
    return order.map { ($0, totals[$0]!) }
}

private func orderedWeaponNeeds(_ w: Weapon, _ plan: PlannerData.WeaponPlan?) -> [(key: String, count: Int)] {
    var order: [String] = [], totals: [String: Int] = [:]
    var a = w.ascension ?? 0
    while a < 6 {
        if let plan, a < plan.ascension.count { for i in plan.ascension[a] { if totals[i.key] == nil { order.append(i.key) }; totals[i.key, default: 0] += i.count } }
        a += 1
    }
    return order.map { ($0, totals[$0]!) }
}

// MARK: - Guide d'amélioration (upgradeGuide)

struct GuideStep: Hashable { var priority: Int; var area: String; var title: String; var text: String }
struct MissingMaterial: Hashable, Identifiable {
    var key: String, count: Int, owned: Int, missing: Int, name: String, image: String?
    var farm: PlannerData.MaterialDays?
    var id: String { key }
}
struct UpgradeGuide {
    var steps: [GuideStep]
    var missing: [MissingMaterial]
    var needs: Int
    var mora: Int
    var book: (info: PlannerData.MaterialDays, name: String, today: Bool)?
}

private let mainOk = ["sands": ["atk_", "hp_", "def_", "eleMas", "enerRech_"], "circlet": ["critRate_", "critDMG_", "eleMas", "heal_", "hp_", "atk_", "def_"]]
let levelCaps = [20, 40, 50, 60, 70, 80, 90]

/// Nombre affiché comme Number#toFixed(0).
private func fixed0(_ x: Double) -> String { String(Int((x).rounded(.toNearestOrAwayFromZero))) }

func upgradeGuide(_ character: Character, _ data: GameData, _ catalogue: Catalogue, _ planner: PlannerData, day: Int = weekday()) -> UpgradeGuide {
    let plan = planner.characters[character.key], name = { (key: String) in catalogue.materials[key]?.name ?? key }
    let equipment = characterEquipment(data, catalogue, character.key), weapon = equipment.weapon
    var steps: [GuideStep] = []
    let level = character.level ?? 1, cap = levelCaps[min(6, max(0, character.ascension ?? 0))]
    if level < 90 {
        steps.append(GuideStep(priority: level < 80 ? 3 : 1, area: "Niveau",
                               title: level == cap ? "Élever au-delà du niveau \(cap)" : "Monter au niveau \(cap)",
                               text: level < 80 ? "Le niveau 80 débloque l’essentiel des statistiques de base : priorité haute." : "Le niveau 90 apporte un petit gain : à faire quand le reste est prêt."))
    }
    let book = plan?.talentBook.flatMap { planner.materialDays[$0] }
    let talents = talentNames.map { character.talent?[$0] ?? 1 }
    if (talents.max() ?? 1) < 9 {
        steps.append(GuideStep(priority: 3, area: "Aptitudes", title: "Monter compétence et déchaînement à 8 ou plus",
                               text: "Actuellement \(talents.map(String.init).joined(separator: " / ")). Ce sont généralement les plus rentables ; l’attaque normale dépend du personnage."
                                + (book.map { " Livres : \($0.domain), \(daysLabelFr($0))\(openOn($0, day) ? " — ouvert aujourd’hui." : ".")" } ?? "")))
    }
    let pieces = equipment.pieces
    if pieces.count < 5 {
        steps.append(GuideStep(priority: 3, area: "Artéfacts", title: "Équiper \(5 - pieces.count) pièce(s) manquante(s)",
                               text: "Chaque emplacement vide fait perdre beaucoup de statistiques. Vérifiez aussi le scan des artéfacts."))
    }
    let low = pieces.filter { ($0.level ?? 0) < ($0.rarity == 5 ? 20 : 16) }
    if !low.isEmpty {
        steps.append(GuideStep(priority: 2, area: "Artéfacts", title: "Renforcer \(low.count) pièce(s)",
                               text: low.map { "\(catalogue.pieceName($0) ?? $0.slotKey) +\($0.level ?? 0)" }.joined(separator: ", ") + ". La statistique principale grimpe à chaque niveau."))
    }
    var setOrder: [String] = [], sets: [String: Int] = [:]
    for a in pieces { if sets[a.setKey] == nil { setOrder.append(a.setKey) }; sets[a.setKey, default: 0] += 1 }
    let active = setOrder.filter { sets[$0]! >= 2 }
    if pieces.count == 5 && !active.contains(where: { sets[$0]! >= 4 }) && active.count < 2 {
        steps.append(GuideStep(priority: 2, area: "Set", title: "Aucun bonus 4 pièces ni double 2 pièces",
                               text: "Visez 4 pièces d’un même set, ou au moins deux bonus 2 pièces." + (active.first.map { " Set principal : \(catalogue.artifacts[$0]?.name ?? "undefined")." } ?? "")))
    }
    func crit(_ key: String) -> Double {
        pieces.reduce(0) { $0 + ($1.mainStatKey == key ? (key == "critRate_" ? 31.1 : 62.2) : 0) + ($1.substats?.first { $0.key == key }?.value ?? 0) }
    }
    let cr = 5 + crit("critRate_"), cd = 50 + crit("critDMG_")
    if pieces.count >= 4 && cr + cd > 80 {
        let ratio = cd / cr
        if ratio > 2.6 {
            steps.append(GuideStep(priority: 2, area: "Statistiques", title: "Pas assez de taux CRIT",
                                   text: "≈ \(fixed0(cr)) % / \(fixed0(cd)) % (hors arme et passifs). Visez un ratio proche de 1:2, par exemple avec une couronne Taux CRIT."))
        } else if ratio < 1.6 {
            steps.append(GuideStep(priority: 2, area: "Statistiques", title: "Pas assez de DGT CRIT",
                                   text: "≈ \(fixed0(cr)) % / \(fixed0(cd)) % (hors arme et passifs). Visez un ratio proche de 1:2, par exemple avec une couronne DGT CRIT."))
        }
    }
    for a in pieces { if let ok = mainOk[a.slotKey], !ok.contains(a.mainStatKey ?? "") {
        steps.append(GuideStep(priority: 2, area: "Artéfacts", title: "Statistique principale inhabituelle", text: "\(a.slotKey) en \(a.mainStatKey ?? "undefined")."))
    } }
    if let weakest = stableSorted(pieces, by: { critValue($0) - critValue($1) }).first, critValue(weakest) < 15, pieces.count == 5 {
        steps.append(GuideStep(priority: 1, area: "Farm", title: "Pièce la plus faible à remplacer",
                               text: "\(catalogue.pieceName(weakest) ?? weakest.slotKey) (CV \(jsNumber(critValue(weakest))))."
                                + ((planner.artifactDomains[weakest.setKey] ?? []).first.map { " Donjon : \($0)." } ?? "")))
    }
    if let weapon {
        if (weapon.level ?? 0) < 80 {
            let info = planner.weapons[weapon.key]?.material.flatMap { planner.materialDays[$0] }
            steps.append(GuideStep(priority: 2, area: "Arme", title: "Monter \(weapon.name) (niveau \(weapon.level ?? 0))",
                                   text: "L’ATQ de base de l’arme compte beaucoup." + (info.map { " Matériaux : \($0.domain), \(daysLabelFr($0))\(openOn($0, day) ? " — ouvert aujourd’hui." : ".")" } ?? "")))
        }
    } else {
        steps.append(GuideStep(priority: 3, area: "Arme", title: "Arme non identifiée", text: "Refaites le scan des armes avec « Lier les armes » coché."))
    }
    let needs = shortfall(orderedNeeds(character, plan), data.materials).filter { $0.key != "Mora" }
    let missing = stableSorted(needs.filter { $0.missing > 0 }) { $1.missing - $0.missing }
        .map { MissingMaterial(key: $0.key, count: $0.count, owned: $0.owned, missing: $0.missing, name: name($0.key), image: catalogue.materials[$0.key]?.image, farm: planner.materialDays[$0.key]) }
    return UpgradeGuide(steps: stableSorted(steps) { $1.priority - $0.priority }, missing: missing, needs: needs.count,
                        mora: characterNeeds(character, plan)["Mora"] ?? 0,
                        book: book.map { ($0, name(plan?.talentBook ?? ""), openOn($0, day)) })
}

/// Libellé des jours en français, inséré dans une phrase que t() traduit ensuite par motif.
private func daysLabelFr(_ info: PlannerData.MaterialDays) -> String { (info.days.map { dayNames[$0] } + ["Dimanche"]).joined(separator: " / ") }

/// Nombre écrit comme JavaScript (« 12.5 », « 30 »).
func jsNumber(_ x: Double) -> String { x == x.rounded() && abs(x) < 1e15 ? String(Int(x)) : String(x) }

// MARK: - Objectifs et plan de farm (goals, goalPlan)

struct Goal { let key: String; let label: String; let teams: Int; let target: Target; let hint: String }
let goals: [Goal] = [
    Goal(key: "all", label: "Tous mes personnages", teams: 0, target: .all, hint: ""),
    Goal(key: "story", label: "Histoire", teams: 1, target: Target(ascension: 6, auto: 6, skill: 6, burst: 6), hint: "une équipe principale, niveau 80 à 90 et aptitudes 6"),
    Goal(key: "abyss", label: "Abysse", teams: 2, target: Target(ascension: 6, auto: 6, skill: 9, burst: 9), hint: "deux équipes complètes, compétence et déchaînement à 9"),
    Goal(key: "theater", label: "Théâtre", teams: 3, target: Target(ascension: 5, auto: 1, skill: 6, burst: 6), hint: "beaucoup de personnages utilisables, niveau 80 et aptitudes 6"),
]
func goal(_ key: String) -> Goal { goals.first { $0.key == key } ?? goals[0] }

private let ascensionRank = [0, 15, 25, 30, 35, 40, 50]
/// RA minimum prouvé par le compte : chaque palier d'élévation (perso ou arme) demande un RA.
func estimateRank(_ data: GameData) -> Int {
    max(0, (data.characters.map { $0.ascension ?? 0 } + data.weapons.map { $0.ascension ?? 0 }).map { $0 >= 0 && $0 < ascensionRank.count ? ascensionRank[$0] : 0 }.max() ?? 0)
}

/// Épreuve conseillée [numéro, RA, épreuve sûrement ouverte si le RA estimé est trop bas].
struct DomainTier: Hashable { var name: String; var rank: Int; var open: String? }
func domainTier(_ tiers: [PlannerData.Tier]?, _ rarity: Int?, _ rank: Int = 0) -> DomainTier? {
    guard let tiers, !tiers.isEmpty, let rarity, rarity != 0 else { return nil }
    let t = tiers.last { $0.rarity == rarity } ?? tiers.last!
    let open = rank != 0 && t.rank > rank ? tiers.last { $0.rank <= rank }?.name : nil
    return DomainTier(name: t.name, rank: t.rank, open: open)
}

struct FarmEstimate: Hashable { var `where`: String?; var runs: Int?; var resin: Int?; var days: Int?; var kills: Int? }

private let domainDrops: [String: [Int: Double]] = ["talent": [2: 2.2, 3: 1.97, 4: 0.23], "weapon": [2: 2.2, 3: 2.4, 4: 0.64, 5: 0.07]]
/// Combats de 20 résine pour combler les manques (épreuve IV seulement, comme le site).
func domainEstimate(_ kind: String, _ missing: [(missing: Int, rarity: Int)], _ tier: String?) -> FarmEstimate? {
    guard let drops = domainDrops[kind], tier == "IV", !missing.isEmpty else { return nil }
    let low = drops.keys.min()!
    func unit(_ r: Int) -> Double { pow(3, Double(r - low)) }
    let need = missing.reduce(0.0) { $0 + Double($1.missing) * unit($1.rarity) }
    let perRun = drops.reduce(0.0) { $0 + $1.value * unit($1.key) }
    guard need > 0 else { return nil }
    let runs = Int((need / perRun).rounded(.up))
    return FarmEstimate(runs: runs, resin: runs * 20, days: Int((Double(runs * 20) / 180).rounded(.up)))
}

/// Moyennes au niveau du monde 8. Boss normal : 40 résine ; la résine remonte de 180 par jour.
func farmEstimate(_ sources: [PlannerData.Drop]?, _ missing: Int?) -> FarmEstimate? {
    guard let best = sources?.first else { return nil }
    let label = best.b == 2 ? "Boss hebdomadaire" : (best.b ?? 0) != 0 ? "Boss" : "Ennemis"
    let place = label + " : " + sources!.map(\.n).joined(separator: ", ")
    guard let c = best.c, c != 0, let missing, missing != 0 else { return FarmEstimate(where: place) }
    let n = Int((Double(missing) / c).rounded(.up))
    return (best.b ?? 0) != 0 ? FarmEstimate(where: place, runs: n, resin: n * 40, days: Int((Double(n * 40) / 180).rounded(.up))) : FarmEstimate(where: place, kills: n)
}

/// Un donjon ou une ressource du plan.
struct FarmGroup: Identifiable, Hashable {
    var key: String
    var name: String
    var image: String?
    var who: [String] = []
    // Donjons d'aptitudes et d'armes
    var kind: String?
    var days: [Int] = []
    var domain = ""
    var place = ""
    var short: (key: String, missing: Int, rarity: Int)?
    var tier: DomainTier?
    var estimate: FarmEstimate?
    // Boss et ressources du monde
    var missing = 0
    // Domaines d'artéfacts
    var sets: [String] = []
    var id: String { key }
    var info: PlannerData.MaterialDays { PlannerData.MaterialDays(days: days, domain: domain) }

    static func == (a: FarmGroup, b: FarmGroup) -> Bool { a.key == b.key && a.who == b.who && a.missing == b.missing }
    func hash(into h: inout Hasher) { h.combine(key) }
}

struct FarmPlanResult {
    var rank: Int
    var today: [FarmGroup]
    var later: [FarmGroup]
    var other: [FarmGroup]
    var artifacts: [FarmGroup]
    var count: Int
}

func goalPlan(_ data: GameData, _ catalogue: Catalogue, _ planner: PlannerData, keys: [String]?, target: Target, day: Int = weekday()) -> FarmPlanResult {
    let chars = keys.map { k in data.characters.filter { k.contains($0.key) } } ?? data.characters
    let own = Set(chars.map(\.key))
    let weapons = data.weapons.filter { own.contains($0.location ?? "") && ($0.ascension ?? 6) < 6 }
    let name = { (k: String) in catalogue.materials[k]?.name ?? k }
    let rank = estimateRank(data)
    // Sacs ordonnés comme les objets JS (ordre de première insertion).
    var dated: [String: FarmGroup] = [:], datedOrder: [String] = [], datedNeeds: [String: [(key: String, count: Int)]] = [:]
    var other: [String: FarmGroup] = [:], otherOrder: [String] = []
    var artifacts: [String: FarmGroup] = [:], artifactOrder: [String] = []

    func pushDated(_ key: String, _ who: String, kind: String, info: PlannerData.MaterialDays) {
        if dated[key] == nil {
            dated[key] = FarmGroup(key: key, name: name(key), image: catalogue.materials[key]?.image, kind: kind, days: info.days, domain: info.domain,
                                   place: info.domain.components(separatedBy: " : ").last ?? info.domain)
            datedOrder.append(key); datedNeeds[key] = []
        }
        if !dated[key]!.who.contains(who) { dated[key]!.who.append(who) }
    }
    func family(_ key: String, _ needs: [(key: String, count: Int)]) {
        let domain = dated[key]!.domain
        for (k, n) in needs where planner.materialDays[k]?.domain == domain {
            if let i = datedNeeds[key]!.firstIndex(where: { $0.key == k }) { datedNeeds[key]![i].count += n } else { datedNeeds[key]!.append((k, n)) }
        }
    }
    for c in chars {
        guard let plan = planner.characters[c.key] else { continue }
        let needs = orderedNeeds(c, plan, target)
        if let book = plan.talentBook, talentNames.contains(where: { (c.talent?[$0] ?? 1) < target.talent($0) }), let info = planner.materialDays[book] {
            pushDated(book, c.key, kind: "talent", info: info); family(book, needs)
        }
        for n in shortfall(needs, data.materials) where n.missing > 0 && n.key != "Mora" && planner.materialDays[n.key] == nil {
            if other[n.key] == nil { other[n.key] = FarmGroup(key: n.key, name: name(n.key), image: catalogue.materials[n.key]?.image); otherOrder.append(n.key) }
            if !other[n.key]!.who.contains(c.key) { other[n.key]!.who.append(c.key) }
            other[n.key]!.missing += n.missing
        }
        let pieces = characterEquipment(data, catalogue, c.key).pieces
        var setOrder: [String] = [], sets: [String: Int] = [:]
        for a in pieces { if sets[a.setKey] == nil { setOrder.append(a.setKey) }; sets[a.setKey, default: 0] += 1 }
        let main = stableSorted(setOrder) { sets[$1]! - sets[$0]! }.first
        if let main, let domain = planner.artifactDomains[main]?.first, pieces.count < 5 || pieces.contains(where: { critValue($0) < 15 }) {
            if artifacts[domain] == nil {
                artifacts[domain] = FarmGroup(key: domain, name: name(domain), image: catalogue.materials[domain]?.image, place: domain.components(separatedBy: " : ").last ?? domain)
                artifactOrder.append(domain)
            }
            if !artifacts[domain]!.who.contains(c.key) { artifacts[domain]!.who.append(c.key) }
            let set = catalogue.artifacts[main]?.name ?? main
            if !artifacts[domain]!.sets.contains(set) { artifacts[domain]!.sets.append(set) }
        }
    }
    for w in weapons {
        guard let m = planner.weapons[w.key]?.material, let info = planner.materialDays[m] else { continue }
        pushDated(m, w.location ?? "", kind: "weapon", info: info); family(m, orderedWeaponNeeds(w, planner.weapons[w.key]))
    }
    for key in datedOrder {
        var g = dated[key]!
        typealias Short = (key: String, missing: Int, rarity: Int)
        let short: [Short] = shortfall(datedNeeds[key]!, data.materials).filter { $0.missing > 0 }
            .map { s -> Short in (s.key, s.missing, catalogue.materials[s.key]?.rarity ?? 0) }
        let miss = stableSorted(short) { (a: Short, b: Short) -> Int in b.rarity != a.rarity ? b.rarity - a.rarity : b.missing - a.missing }
        g.short = miss.first
        g.tier = domainTier(planner.domainTiers[g.domain], g.short?.rarity, rank)
        g.estimate = domainEstimate(g.kind ?? "", miss.map { ($0.missing, $0.rarity) }, g.tier.flatMap { $0.open == nil ? $0.name : nil })
        dated[key] = g
    }
    for key in artifactOrder { artifacts[key]!.tier = domainTier(planner.domainTiers[key], 5, rank) }
    func byWho(_ a: FarmGroup, _ b: FarmGroup) -> Int {
        if b.who.count != a.who.count { return b.who.count - a.who.count }
        if (b.short?.rarity ?? 0) != (a.short?.rarity ?? 0) { return (b.short?.rarity ?? 0) - (a.short?.rarity ?? 0) }
        return (b.short?.missing ?? 0) - (a.short?.missing ?? 0)
    }
    let all = stableSorted(datedOrder.map { dated[$0]! }, by: byWho)
    return FarmPlanResult(rank: rank, today: all.filter { openOn($0.info, day) }, later: all.filter { !openOn($0.info, day) },
                          other: stableSorted(otherOrder.map { other[$0]! }) { (a: FarmGroup, b: FarmGroup) -> Int in let w = byWho(a, b); return w != 0 ? w : b.missing - a.missing },
                          artifacts: stableSorted(artifactOrder.map { artifacts[$0]! }, by: byWho), count: chars.count)
}

/// Moras nécessaires pour les personnages vers la cible, comparés aux moras possédés.
func moraNeeds(_ data: GameData, _ planner: PlannerData?, target: Target = .all, keys: [String]? = nil) -> (needed: Int, owned: Int, missing: Int) {
    let chars = keys.map { k in data.characters.filter { k.contains($0.key) } } ?? data.characters
    let needed = chars.reduce(0) { $0 + (characterNeeds($1, planner?.characters[$1.key], target)["Mora"] ?? 0) }
    let owned = data.materials["Mora"] ?? 0
    return (needed, owned, max(0, needed - owned))
}

/// Texte d'une estimation (FarmToday.jsx estimate).
func estimateText(_ e: FarmEstimate?) -> String? {
    guard let e else { return nil }
    if let runs = e.runs {
        return tn(runs, "≈ {n} combat", "≈ {n} combats") + " · " + t("{n} résine", ["n": number(e.resin ?? 0)]) + " · " + tn(e.days ?? 0, "{n} jour de résine", "{n} jours de résine")
    }
    if let kills = e.kills { return t("≈ {n} ennemis à vaincre", ["n": number(kills)]) }
    return nil
}
