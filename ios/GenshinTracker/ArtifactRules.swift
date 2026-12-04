import Foundation

// Règles des artéfacts portées de web/lib/customization.mjs (éditeur d'artéfacts, contrôles de la simulation).

let mainStats: [String: [String]] = [
    "flower": ["hp"], "plume": ["atk"], "sands": ["hp_", "atk_", "def_", "eleMas", "enerRech_"],
    "goblet": ["hp_", "atk_", "def_", "eleMas", "physical_dmg_", "pyro_dmg_", "hydro_dmg_", "cryo_dmg_", "electro_dmg_", "anemo_dmg_", "geo_dmg_", "dendro_dmg_"],
    "circlet": ["hp_", "atk_", "def_", "eleMas", "critRate_", "critDMG_", "heal_"],
]
let substatKeys = ["hp", "atk", "def", "hp_", "atk_", "def_", "enerRech_", "eleMas", "critRate_", "critDMG_"]
let substatLimits: [String: Double] = ["hp": 2000, "atk": 150, "def": 200, "hp_": 50, "atk_": 50, "def_": 60, "enerRech_": 50, "eleMas": 160, "critRate_": 25, "critDMG_": 50]
func minimumSubstats(_ rarity: Int, _ level: Int) -> Int { min(4, max(0, rarity - 2) + level / 4) }
func maxArtifactLevel(_ rarity: Int) -> Int { [1: 4, 2: 4, 3: 12, 4: 16, 5: 20][rarity] ?? 20 }

/// Valeur maximale d'un tirage sur un 5★ ; les 4 tirages possibles valent 70, 80, 90 et 100 % de ce maximum.
let substatRolls: [String: Double] = ["hp": 298.75, "atk": 19.45, "def": 23.15, "hp_": 5.83, "atk_": 5.83, "def_": 7.29, "enerRech_": 6.48, "eleMas": 23.31, "critRate_": 3.89, "critDMG_": 7.77]
private func round2(_ x: Double) -> Double { (x * 100).rounded(.toNearestOrAwayFromZero) / 100 }
func rollTiers(_ key: String) -> [Double] { [0.7, 0.8, 0.9, 1].map { round2((substatRolls[key] ?? 0) * $0) } }
func upgradeCount(_ level: Int) -> Int { level / 4 }
/// Lignes de sous-stats à +0 selon la rareté : [minimum, maximum].
let startLines: [Int: (Int, Int)] = [1: (0, 0), 2: (0, 1), 3: (1, 2), 4: (2, 3), 5: (3, 4)]

nonisolated(unsafe) private var achievedCache: [String: [Double]] = [:]
/// Valeurs exactes possibles pour k tirages (somme de 70, 80, 90 ou 100 % du maximum).
func achievableValues(_ key: String, _ k: Int) -> [Double] {
    let id = "\(key):\(k)"
    if let cached = achievedCache[id] { return cached }
    var sums = Set<Int>()
    func walk(_ n: Int, _ sum: Int) { if n == 0 { sums.insert(sum); return }; for f in [700, 800, 900, 1000] { walk(n - 1, sum + f) } }
    walk(max(0, k), 0)
    let values = sums.sorted().map { (substatRolls[key] ?? 0) * Double($0) / 1000 }
    achievedCache[id] = values
    return values
}

func rollBudget(_ rarity: Int, _ level: Int, _ start: Int?) -> (min: Int, max: Int) {
    let up = upgradeCount(level)
    if let start { return (start + up, start + up) }
    let (lo, hi) = startLines[rarity] ?? (0, 0)
    return (lo + up, hi + up)
}
/// Tirages qu'une ligne peut recevoir après sa valeur de départ.
func boostBudget(_ level: Int, _ start: Int?) -> Int {
    let up = upgradeCount(level)
    guard let start else { return up }
    return max(0, up - max(0, 4 - start))
}
func activeLines(_ level: Int, _ start: Int) -> Int { min(4, start + upgradeCount(level)) }

struct SubDraft: Equatable { var key = ""; var value = ""; var rolls = 1 }
struct RollCheck: Equatable { var ok: Bool?; var cap: Int; var over: String?; var lines: Int?; var bad: String? }

/// Cohérence des sous-stats et de leurs tirages (rollCheck). ok = nil tant que rien n'est saisi.
func rollCheck(_ subs: [SubDraft], rarity: Int, level: Int, start: Int) -> RollCheck {
    let (lo, hi) = rollBudget(rarity, level, start), cap = boostBudget(level, start)
    let filled = subs.filter { !$0.key.isEmpty }
    guard !filled.isEmpty else { return RollCheck(ok: nil, cap: cap) }
    let rolled = filled.reduce(0) { $0 + $1.rolls }
    if let over = filled.first(where: { $0.rolls - 1 > cap }) { return RollCheck(ok: false, cap: cap, over: over.key) }
    if filled.count != activeLines(level, start) { return RollCheck(ok: false, cap: cap, lines: activeLines(level, start)) }
    if let bad = filled.first(where: { s in
        let v = Double(s.value.replacingOccurrences(of: ",", with: ".")) ?? .nan
        return !achievableValues(s.key, s.rolls).contains { abs($0 - v) <= 0.011 }
    }) { return RollCheck(ok: false, cap: cap, bad: bad.key) }
    return RollCheck(ok: rolled >= lo && rolled <= hi, cap: cap)
}

/// Identité d'une pièce scannée (artifactIdentity), envoyée comme `source` d'une correction.
func artifactIdentity(_ a: Artifact) -> String {
    func n(_ x: Double?) -> String { x.map(jsNumber) ?? "null" }
    func s(_ x: String) -> String { String(data: try! JSONEncoder().encode(x), encoding: .utf8)! }
    let subs = (a.substats ?? []).sorted { $0.key < $1.key }.map { "{\"key\":\(s($0.key)),\"value\":\(n($0.value))}" }.joined(separator: ",")
    return "{\"setKey\":\(s(a.setKey)),\"slotKey\":\(s(a.slotKey)),\"rarity\":\(a.rarity.map(String.init) ?? "null"),\"level\":\(a.level.map(String.init) ?? "null"),\"mainStatKey\":\(a.mainStatKey.map(s) ?? "null"),\"substats\":[\(subs)]}"
}
