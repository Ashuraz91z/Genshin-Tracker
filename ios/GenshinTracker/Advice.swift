import Foundation

// Portage de web/lib/advice.mjs (conseils sur les monnaies), du calcul des chances de web/lib/primos.mjs,
// et du tri « À faire aujourd'hui » de web/components/Resources.jsx (Today, useTips, farmTasks).

/// Chance d'un 5★ au vœu numéro n depuis le dernier : 0,6 %, +6 points par vœu dès 74, 100 % à 90.
private func rateAt(_ n: Int) -> Double { n >= 90 ? 1 : n < 74 ? 0.006 : min(1, 0.006 + 0.06 * Double(n - 73)) }

func fiveStarChances(_ wishes: Int, pity: Int = 0, guaranteed: Bool = false) -> (any: Double, featured: Double) {
    var none = 1.0, featured = 0.0
    var states: [(pity: Int, guaranteed: Bool, p: Double)] = [(pity, guaranteed, 1)]
    for i in 0..<max(0, wishes) {
        none *= 1 - rateAt(pity + i + 1)
        var next: [(pity: Int, guaranteed: Bool, p: Double)] = []
        for st in states {
            let r = rateAt(st.pity + 1)
            if st.guaranteed { featured += st.p * r } else { featured += st.p * r / 2; next.append((0, true, st.p * r / 2)) }
            next.append((st.pity + 1, st.guaranteed, st.p * (1 - r)))
        }
        states = next
    }
    return (1 - none, featured)
}

/// Taux de base de la bannière personnage, identiques pour tous les joueurs.
let baseRates = (fiveStar: (base: 0.6, softPityFrom: 74, hardPity: 90), fourStar: (base: 5.1, guaranteedEvery: 10),
                 fiftyFifty: "Un 5★ sur deux est le personnage à l’affiche ; si on perd, le suivant est garanti.")

/// Personnages à l'affiche, saisis à la main d'après des guides (featuredBanners).
struct FeaturedBanner { let start: DateComponents; let end: DateComponents; let version: String; let featured: [String]; let checked: String }
let featuredBanners = [FeaturedBanner(start: DateComponents(year: 2026, month: 11, day: 24), end: DateComponents(year: 2026, month: 12, day: 15),
                                      version: "7.2 · Phase 2", featured: ["Zibai", "Linnea"], checked: "24 novembre 2026, guides communautaires")]
func featuredFor(_ date: Date, calendar: Calendar = .current) -> FeaturedBanner? {
    let d = calendar.startOfDay(for: date)
    return featuredBanners.first { b in
        guard let s = calendar.date(from: b.start), let e = calendar.date(from: b.end) else { return false }
        return d >= s && d <= e
    }
}

/// Nombre à la française dans les phrases des libs (traduites ensuite par t()).
private func fmt(_ n: Int) -> String { n.formatted(.number.locale(Locale(identifier: "fr_FR"))) }
private func pct(_ x: Double) -> String { x >= 0.995 ? "presque 100 %" : x < 0.01 && x > 0 ? "moins de 1 %" : "\(Int((x * 100).rounded())) %" }

/// Un conseil de monnaie (tone : bad, warn, info, ok).
struct CurrencyTip: Identifiable, Hashable {
    var tone: String
    var icon: String
    var title: String
    var text: String
    var meter: Double?
    var meterLabel: String?
    var badge: String?
    var action: String?
    var more: String?
    var id: String { title }
}

func currencyAdvice(_ data: GameData, pity: Int?, guaranteed: Bool, shopDone: String?, now: Date = Date(), calendar: Calendar = .current) -> [CurrencyTip] {
    let m = data.materials
    var tips: [CurrencyTip] = []
    if let mora = m["Mora"] {
        let floor = moraFloor(adventureRank: data.profile?.adventureRank)
        if mora < floor {
            tips.append(CurrencyTip(tone: mora < floor / 4 ? "bad" : "warn", icon: "Mora", title: "Réserve de moras basse",
                                    text: "\(fmt(mora)) moras sur \(fmt(floor)) conseillés. Dépensez de la résine aux Fleurs de richesse (Flux de mora).",
                                    meter: Double(mora) / Double(floor)))
        }
    }
    if m["Primogem"] != nil || m["IntertwinedFate"] != nil {
        let primos = m["Primogem"] ?? 0, fates = m["IntertwinedFate"] ?? 0, wishes = primos / 160 + fates
        var head = CurrencyTip(tone: wishes >= 90 ? "ok" : "info", icon: "IntertwinedFate", title: "\(fmt(wishes)) vœu\(wishes > 1 ? "x" : "") sur les bannières événement", text: "")
        let owned = "\(fmt(primos)) primogemmes (160 par vœu) + \(fmt(fates)) Pierre\(fates > 1 ? "s" : "") de la fatalité."
        if let pity {
            let c = fiveStarChances(wishes, pity: pity, guaranteed: guaranteed), left = 90 - pity, banner = wishesToGuarantee(pity: pity, guaranteed: guaranteed)
            let state = "Pity \(pity)\(pity >= 74 ? " (pity douce)" : ""), \(guaranteed ? "prochain 5★ garanti" : "50/50 en jeu")."
            let odds = wishes > 0 ? " Avec \(wishes > 1 ? "vos \(fmt(wishes)) vœux" : "votre vœu") : \(pct(c.any)) de chance d’un 5★\(guaranteed ? "" : ", \(pct(c.featured)) pour celui de la bannière")." : ""
            let worst = guaranteed ? " Au pire encore \(left) vœu\(left > 1 ? "x" : "") pour le 5★ de la bannière."
                : " Au pire encore \(left) vœu\(left > 1 ? "x" : "") pour un 5★, \(banner) pour celui de la bannière."
            head.tone = wishes >= banner ? "ok" : head.tone
            head.text = state + odds + worst
            head.meter = Double(pity) / 90
            head.meterLabel = "Pity \(pity) / 90"
        } else {
            head.text = "\(owned) 90 vœux garantissent un 5★, 180 celui de la bannière. Indiquez votre pity dans la prévision de primogemmes pour voir vos chances."
            head.meter = Double(wishes) / 90
            head.meterLabel = "\(fmt(min(wishes, 90))) / 90"
        }
        tips.append(head)
    }
    let shop = [("MasterlessStardust", "Astrions libres", 75), ("MasterlessStarglitter", "Astéries libres", 5)]
        .map { key, name, price in (key: key, name: name, owned: m[key] ?? 0, fates: min(5, (m[key] ?? 0) / price)) }
        .filter { $0.fates > 0 }
    let fresh = calendar.component(.day, from: now) <= 3
    if let first = shop.first, shopDone != monthKey(now, calendar: calendar) {
        tips.append(CurrencyTip(tone: fresh ? "warn" : "info", icon: first.key, title: "À échanger à la Boutique de Paimon",
                                text: shop.map { "\(fmt($0.owned)) \($0.name) → \($0.fates) Pierre\($0.fates > 1 ? "s" : "") de la fatalité" }.joined(separator: " · ") + ". Stock remis à zéro chaque 1er du mois.",
                                badge: fresh ? "Nouveau mois" : nil, action: "shop"))
    }
    return tips
}

/// Réserve de moras sous laquelle les améliorations risquent de bloquer.
func moraFloor(adventureRank: Int?) -> Int { (adventureRank ?? 99) < 45 ? 1_000_000 : 2_000_000 }

func monthKey(_ date: Date = Date(), calendar: Calendar = .current) -> String {
    let parts = calendar.dateComponents([.year, .month], from: date)
    return String(format: "%04d-%02d", parts.year ?? 0, parts.month ?? 0)
}

/// Format compact du site (Intl « compact », une décimale) : « 1,2 M » / « 1.2M ».
func compact(_ n: Int) -> String { Double(n).formatted(.number.notation(.compactName).precision(.fractionLength(0...1)).locale(appLocale)) }

/// Conseils de monnaies, avec le besoin en moras de tous les personnages fusionné à l'alerte de réserve (useTips).
func currencyTips(_ data: GameData, prefs: Prefs, planner: PlannerData?, now: Date = Date()) -> [CurrencyTip] {
    var tips = currencyAdvice(data, pity: prefs.pity, guaranteed: prefs.guaranteed ?? false, shopDone: prefs.shopDone, now: now)
    if let planner, !data.characters.isEmpty {
        let m = moraNeeds(data, planner)
        let line = m.missing > 0
            ? t("Il manque {missing} moras pour monter tous vos personnages ({needed} au total, hors EXP).", ["missing": compact(m.missing), "needed": compact(m.needed)])
            : t("Assez de moras pour monter tous vos personnages ({needed}, hors EXP).", ["needed": compact(m.needed)])
        if let i = tips.firstIndex(where: { $0.title == "Réserve de moras basse" }) {
            tips[i].more = line
            if m.missing > 0 && m.owned < m.needed / 4 { tips[i].tone = "bad" }
        } else {
            tips.append(CurrencyTip(tone: m.missing > 0 ? (m.owned < m.needed / 4 ? "bad" : "warn") : "ok", icon: "Mora",
                                    title: m.missing > 0 ? "Moras insuffisants pour vos personnages" : "Moras suffisants pour vos personnages", text: line))
        }
    }
    return tips
}

/// Une ligne de « À faire aujourd'hui ».
struct TodayTask: Identifiable {
    enum Level: Int { case urgent = 0, important = 1 }
    var key: String
    var level: Level
    var image: String?
    var icon: String?
    var title: String
    var sub: String?
    var text: String?
    var more: String?
    var chosen = false
    var shop = false
    var badge: String?
    var missing: (count: Int, name: String)?
    var avoid: [String] = []
    var estimate: FarmEstimate?
    var who: [String] = []
    var id: String { key }
}

/// Urgences de monnaies et priorités choisies dans le plan de farm, triées par importance (Today, farmTasks).
func todayTasks(data: GameData, prefs: Prefs, catalogue: Catalogue, planner: PlannerData?, plan: FarmPlanResult?, planDay: Int, today: Int = weekday(), now: Date = Date()) -> [TodayTask] {
    let tips = currencyTips(data, prefs: prefs, planner: planner, now: now).filter { $0.icon != "IntertwinedFate" }
    var tasks: [TodayTask] = tips.compactMap { x in
        let level: TodayTask.Level? = x.action == "shop" ? .important : x.tone == "bad" ? .urgent : x.tone == "warn" ? .important : nil
        guard let level else { return nil }
        return TodayTask(key: x.title, level: level, image: "/assets/materials/\(x.icon).png", title: x.title, text: x.text, more: x.more, shop: x.action == "shop", badge: x.badge)
    }
    if let plan, let planner, planDay == today {
        let pinned = prefs.farmPriority ?? []
        let mat = { (k: String) in catalogue.materials[k]?.name ?? k }
        let foes = { (d: String) in planner.domainFoes[d]?.avoid ?? [] }
        tasks += plan.today.filter { pinned.contains($0.key) }.map { g in
            TodayTask(key: g.key, level: .important, image: g.image, title: g.place, sub: g.name, chosen: true,
                      missing: g.short.map { ($0.missing, mat($0.key)) }, avoid: foes(g.domain), estimate: g.estimate, who: g.who)
        }
        tasks += plan.artifacts.filter { pinned.contains($0.key) }.map { g in
            TodayTask(key: g.key, level: .important, icon: "icon-flower", title: g.place, sub: g.sets.joined(separator: ", "), chosen: true, avoid: foes(g.key), who: g.who)
        }
        tasks += plan.other.filter { pinned.contains($0.key) }.map { g in
            TodayTask(key: g.key, level: .important, image: g.image, title: mat(g.key), sub: "Boss et ressources du monde", chosen: true,
                      missing: (g.missing, ""), estimate: farmEstimate(planner.drops[g.key], g.missing), who: g.who)
        }
    }
    return stableSorted(tasks) { $0.level.rawValue - $1.level.rawValue }
}
