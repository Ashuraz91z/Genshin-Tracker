import Foundation

// Portage des petites règles du site, gardées à l'identique :
// web/lib/primos.mjs (prévision), web/lib/advice.mjs (moras, Boutique de Paimon), web/lib/insights.mjs (pistes, valeur CRIT).
// Le plan de farm (web/lib/planner.mjs) n'est pas porté : trop lourd, il reste sur le site.

// MARK: - Prévision de primogemmes (web/lib/primos.mjs)

struct IncomeSource {
    enum Period { case day, month, version }
    let id: String
    let name: String
    let amount: Int
    var fates = 0
    let per: Period
    var day = 1
    let on: Bool
}

let incomeSources: [IncomeSource] = [
    IncomeSource(id: "quests", name: "Quêtes quotidiennes", amount: 40, per: .day, on: true),
    IncomeSource(id: "daily", name: "Récompense quotidienne", amount: 20, per: .day, on: true),
    IncomeSource(id: "welkin", name: "Bénédiction de la lune", amount: 90, per: .day, on: false),
    IncomeSource(id: "abyss", name: "Profondeurs spiralées (36 étoiles)", amount: 800, per: .month, day: 16, on: false),
    IncomeSource(id: "theater", name: "Théâtre imaginarium", amount: 1000, per: .month, day: 1, on: false),
    IncomeSource(id: "stygian", name: "Assaut stygien", amount: 450, per: .version, on: false),
    IncomeSource(id: "version", name: "Maintenance et codes du live", amount: 900, per: .version, on: false),
    IncomeSource(id: "events", name: "Événements et quêtes de version", amount: 0, per: .version, on: false),
    IncomeSource(id: "pass", name: "Passe de combat (Hymne gnostique)", amount: 680, fates: 4, per: .version, on: false),
    IncomeSource(id: "bargains", name: "Boutique de Paimon (poussière)", amount: 0, fates: 5, per: .month, day: 1, on: false),
]

struct ForecastRow: Identifiable {
    let source: IncomeSource
    let on: Bool
    let amount: Int
    let count: Int
    var id: String { source.id }
    var primos: Int { on ? count * amount : 0 }
    var fates: Int { on ? count * source.fates : 0 }
}

struct Forecast {
    let days: Int
    let rows: [ForecastRow]
    let totalPrimos: Int
    let totalFates: Int
    var wishes: Int { totalPrimos / 160 + totalFates }
}

/// Réinitialisations strictement après `from` et jusqu'à `to` inclus, un jour donné du mois.
func resetsBetween(_ from: Date, _ to: Date, day: Int, calendar: Calendar = .current) -> Int {
    var parts = calendar.dateComponents([.year, .month], from: from)
    parts.day = day
    guard var date = calendar.date(from: parts) else { return 0 }
    if date <= from { date = calendar.date(byAdding: .month, value: 1, to: date) ?? to.addingTimeInterval(1) }
    var count = 0
    while date <= to {
        count += 1
        guard let next = calendar.date(byAdding: .month, value: 1, to: date) else { break }
        date = next
    }
    return count
}

func forecast(primos: Int, fates: Int, target: Date, settings: [String: SourcePref], now: Date = Date(), calendar: Calendar = .current) -> Forecast {
    let from = calendar.startOfDay(for: now), to = calendar.startOfDay(for: target)
    let days = max(0, calendar.dateComponents([.day], from: from, to: to).day ?? 0), versions = days / 42
    let rows = incomeSources.map { source -> ForecastRow in
        let saved = settings[source.id]
        let on = saved?.on ?? source.on, amount = saved?.amount ?? source.amount
        let count: Int
        switch source.per {
        case .day: count = days
        case .version: count = versions
        case .month: count = resetsBetween(from, to, day: source.day, calendar: calendar)
        }
        return ForecastRow(source: source, on: on, amount: amount, count: on ? count : 0)
    }
    return Forecast(days: days, rows: rows,
                    totalPrimos: primos + rows.reduce(0) { $0 + $1.primos },
                    totalFates: fates + rows.reduce(0) { $0 + $1.fates })
}

struct Banner: Hashable {
    let date: Date
    let label: String
}

/// Bannières : à chaque version (tous les 42 jours) et à la phase 2 (20 jours après).
/// Ancre : la version 7.2 a commencé le 4 novembre 2026 (à mettre à jour avec le site si HoYoverse décale le calendrier).
func nextBanners(now: Date = Date(), count: Int = 4, calendar: Calendar = .current) -> [Banner] {
    guard let anchor = calendar.date(from: DateComponents(year: 2026, month: 11, day: 4)) else { return [] }
    var out: [Banner] = []
    var k = 0
    while out.count < count && k < 1000 {
        for (offset, label) in [(0, "Nouvelle version"), (20, "Phase 2")] {
            if let date = calendar.date(byAdding: .day, value: 42 * k + offset, to: anchor), date > now, out.count < count {
                out.append(Banner(date: date, label: label))
            }
        }
        k += 1
    }
    return out
}

/// Date visée des réglages : « b0 »…« b3 » (prochaines bannières) ou « AAAA-MM-JJ ».
func targetDate(_ target: String?, banners: [Banner], calendar: Calendar = .current) -> Date {
    let target = target ?? "b0"
    if target.count == 2, target.hasPrefix("b"), let index = Int(target.dropFirst()) {
        return (index < banners.count ? banners[index] : banners.first)?.date ?? Date()
    }
    return dayFormatter(calendar).date(from: target) ?? banners.first?.date ?? Date()
}

func dayFormatter(_ calendar: Calendar = .current) -> DateFormatter {
    let formatter = DateFormatter()
    formatter.calendar = calendar
    formatter.timeZone = calendar.timeZone
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.dateFormat = "yyyy-MM-dd"
    return formatter
}

/// Au pire pour le 5★ de la bannière : 90 vœux jusqu'à la pity, deux fois si le 50/50 n'est pas garanti.
func wishesToGuarantee(pity: Int, guaranteed: Bool) -> Int { max(0, (guaranteed ? 90 : 180) - pity) }

// MARK: - À faire aujourd'hui (web/lib/advice.mjs, filtré comme web/components/Resources.jsx Today)

struct DailyTask: Identifiable {
    enum Level: Int { case urgent = 0, important = 1 }
    let id: String
    let level: Level
    let icon: String
    let title: String
    let text: String
    var isShop = false
}

/// Réserve de moras sous laquelle les améliorations risquent de bloquer.
func moraFloor(adventureRank: Int?) -> Int { (adventureRank ?? 99) < 45 ? 1_000_000 : 2_000_000 }

func monthKey(_ date: Date = Date(), calendar: Calendar = .current) -> String {
    let parts = calendar.dateComponents([.year, .month], from: date)
    return String(format: "%04d-%02d", parts.year ?? 0, parts.month ?? 0)
}

func dailyTasks(data: GameData, shopDone: String?, now: Date = Date(), calendar: Calendar = .current) -> [DailyTask] {
    let m = data.materials
    var tasks: [DailyTask] = []
    if let mora = m["Mora"] {
        let floor = moraFloor(adventureRank: data.profile?.adventureRank)
        if mora < floor {
            tasks.append(DailyTask(id: "mora", level: mora < floor / 4 ? .urgent : .important, icon: "Mora",
                                   title: "Réserve de moras basse",
                                   text: "\(number(mora)) moras sur \(number(floor)) conseillés. Dépensez de la résine aux Fleurs de richesse (Flux de mora)."))
        }
    }
    // Boutique de Paimon : jusqu'à 5 Pierres de la fatalité par mois pour 75 Astrions, et 5 pour 5 Astéries.
    let shop = [("MasterlessStardust", "Astrions libres", 75), ("MasterlessStarglitter", "Astéries libres", 5)]
        .map { key, name, price in (key: key, name: name, owned: m[key] ?? 0, fates: min(5, (m[key] ?? 0) / price)) }
        .filter { $0.fates > 0 }
    if let first = shop.first, shopDone != monthKey(now, calendar: calendar) {
        let lines = shop.map { "\(number($0.owned)) \($0.name) → \($0.fates) Pierre\($0.fates > 1 ? "s" : "") de la fatalité" }
        tasks.append(DailyTask(id: "shop", level: .important, icon: first.key, title: "À échanger à la Boutique de Paimon",
                               text: lines.joined(separator: " · ") + ". Stock remis à zéro chaque 1er du mois.", isShop: true))
    }
    return tasks.sorted { $0.level.rawValue < $1.level.rawValue }
}

// MARK: - Pistes de progression et valeur CRIT (web/lib/insights.mjs)

/// Valeur CRIT = 2 × Taux CRIT + DGT CRIT, sur les sous-statistiques uniquement.
func critValue(_ artifact: Artifact) -> Double {
    let sub = { (key: String) in artifact.substats?.first { $0.key == key }?.value ?? 0 }
    return ((2 * sub("critRate_") + sub("critDMG_")) * 10).rounded() / 10
}

struct ProgressTip: Identifiable {
    let key: String
    let weight: Int
    let text: String
    var id: String { key + text }
}

func progressionTips(_ data: GameData, limit: Int = 6) -> [ProgressTip] {
    let levelCaps = [20, 40, 50, 60, 70, 80, 90]
    var tips: [ProgressTip] = []
    for c in data.characters {
        let level = c.level ?? 0, ascension = c.ascension ?? 0
        let pieces = data.artifacts.filter { $0.location == c.key }
        let slots = Set(pieces.map(\.slotKey)).count
        let talents = [c.talent?.auto, c.talent?.skill, c.talent?.burst].compactMap { $0 }.max() ?? 0
        if level >= 80 && talents > 0 && talents < 6 {
            tips.append(ProgressTip(key: c.key, weight: 3, text: "Niveau \(level) mais meilleure aptitude au niveau \(talents) : ses aptitudes sont en retard."))
        }
        if level >= 70 && slots < 5 {
            tips.append(ProgressTip(key: c.key, weight: 2, text: "\(5 - slots) emplacement(s) d’artéfact non identifié(s) sur un personnage niveau \(level)."))
        }
        let low = pieces.filter { $0.rarity == 5 && ($0.level ?? 0) < 16 }.count
        if low > 0 {
            tips.append(ProgressTip(key: c.key, weight: 1, text: "\(low) artéfact(s) 5★ équipé(s) sous +16 à monter."))
        }
        if ascension < 6 && ascension < levelCaps.count && level == levelCaps[ascension] {
            tips.append(ProgressTip(key: c.key, weight: 2, text: "Bloqué au niveau \(level) : prochaine élévation disponible."))
        }
    }
    // Tri stable comme Array.prototype.sort côté site.
    return tips.enumerated().sorted { $0.element.weight != $1.element.weight ? $0.element.weight > $1.element.weight : $0.offset < $1.offset }
        .prefix(limit).map(\.element)
}
