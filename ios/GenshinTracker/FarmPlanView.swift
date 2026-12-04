import SwiftUI

/// Objectif, jour, équipes et personnage ciblé du plan de farm (FarmToday.jsx useFarmPlan), gardés sur l'appareil.
struct FarmSettings: Equatable {
    var goal = UserDefaults.standard.string(forKey: "gt-farm-goal") ?? "all" { didSet { save() } }
    var picked = UserDefaults.standard.stringArray(forKey: "gt-farm-picked") ?? [] { didSet { save() } }
    var focus = UserDefaults.standard.string(forKey: "gt-farm-focus") ?? "" { didSet { save() } }
    var day = weekday()

    private func save() {
        UserDefaults.standard.set(goal, forKey: "gt-farm-goal")
        UserDefaults.standard.set(picked, forKey: "gt-farm-picked")
        UserDefaults.standard.set(focus, forKey: "gt-farm-focus")
    }

    /// Fiche personnage : cibler ce personnage dans le plan (setFarmFocus).
    static func focus(on key: String) { UserDefaults.standard.set(key, forKey: "gt-farm-focus") }

    func focusCharacter(_ data: GameData) -> Character? { data.characters.first { $0.key == focus } }
    func mode(_ data: GameData) -> Goal { focusCharacter(data) != nil ? Goal(key: "focus", label: "", teams: 0, target: .all, hint: "") : GenshinTracker.goal(goal) }
    func chosen(_ data: GameData, _ teams: [Team]) -> [Team] {
        let slots = min(mode(data).teams, teams.count)
        return (0..<slots).map { i in teams.first { $0.id == (i < picked.count ? picked[i] : nil) } ?? teams[i] }
    }

    func plan(_ data: GameData, _ catalogue: Catalogue, _ planner: PlannerData, _ teams: [Team]) -> FarmPlanResult {
        let mode = mode(data), chosen = chosen(data, teams)
        var keys: [String]?
        if let focusChar = focusCharacter(data) { keys = [focusChar.key] }
        else if mode.teams > 0 && !chosen.isEmpty {
            var seen: [String] = []
            for k in chosen.flatMap(\.characters) where !seen.contains(k) { seen.append(k) }
            keys = seen
        }
        return goalPlan(data, catalogue, planner, keys: keys, target: mode.target, day: day)
    }
}

/// Plan de farm détaillé par donjon (FarmToday.jsx FarmPlan).
struct FarmPlanSection: View {
    @Binding var farm: FarmSettings
    let planner: PlannerData
    let plan: FarmPlanResult
    @Environment(AppModel.self) private var model

    var body: some View {
        let data = model.data, catalogue = model.catalogue, today = weekday()
        let focusChar = farm.focusCharacter(data), mode = farm.mode(data), teams = model.teams
        let on = farm.day == today ? t("aujourd’hui") : currentLanguage == .en ? "on " + t(dayNames[farm.day]) : t(dayNames[farm.day]).lowercased()
        Section {
            Picker(t("Personnage ciblé"), selection: $farm.focus) {
                Text(t("Tous mes personnages")).tag("")
                ForEach(data.characters.sorted { compareText(catalogue.characterName($0.key), catalogue.characterName($1.key)) < 0 }) {
                    Text(catalogue.characterName($0.key)).tag($0.key)
                }
            }
            if let focusChar {
                let guide = upgradeGuide(focusChar, data, catalogue, planner, day: farm.day), owned = data.materials["Mora"] ?? 0
                VStack(alignment: .leading, spacing: 8) {
                    Text(t("Pour {name} jusqu’au niveau 90 et aptitudes 10 : {mats}, {mora} moras nécessaires, {owned} possédées{short}.", [
                        "name": catalogue.characterName(focusChar.key),
                        "mats": guide.missing.isEmpty ? t("matériaux complets") : t("{n} matériau(x) manquant(s)", ["n": guide.missing.count]),
                        "mora": number(guide.mora), "owned": number(owned),
                        "short": guide.mora > owned ? t(" (il en manque {n})", ["n": number(guide.mora - owned)]) : "",
                    ])).font(.subheadline)
                    NavigationLink(t("Détail sur sa fiche"), value: focusChar.key)
                    Button(t("Revenir à tous mes personnages")) { farm.focus = "" }
                }
            } else {
                Picker(t("Objectif"), selection: $farm.goal) {
                    ForEach(goals, id: \.key) { Text(t($0.label)).tag($0.key) }
                }
                .pickerStyle(.segmented)
                if mode.teams > 0 {
                    if teams.isEmpty {
                        Text(t("Créez d’abord vos équipes dans Équipes : le plan se calcule à partir d’elles. En attendant, tous vos personnages sont comptés.")).font(.caption).foregroundStyle(.secondary)
                    } else {
                        Text("\(t(mode.label)) : \(t(mode.hint)).").font(.caption).foregroundStyle(.secondary)
                        let chosen = farm.chosen(data, teams)
                        ForEach(Array(chosen.enumerated()), id: \.offset) { i, team in
                            Picker(t("Équipe {n}", ["n": i + 1]), selection: Binding(get: { team.id ?? "" }, set: { id in
                                var p = chosen.map { $0.id ?? "" }; p[i] = id; farm.picked = p
                            })) {
                                ForEach(teams) { Text($0.name).tag($0.id ?? "") }
                            }
                        }
                        if teams.count < mode.teams {
                            Text(t("{n} équipe(s) de plus conseillée(s) : créez-les dans Équipes.", ["n": mode.teams - teams.count])).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            Picker(t("Jour"), selection: $farm.day) {
                ForEach([1, 2, 3, 4, 5, 6, 0], id: \.self) { d in Text(d == today ? t("Auj.") : String(t(dayNames[d]).prefix(3))).tag(d) }
            }
            .pickerStyle(.segmented)
            if plan.rank > 0 {
                Text(t("Rang d’aventure estimé : {rank}, d’après vos élévations{end}", ["rank": t("{n} ou plus", ["n": plan.rank]),
                                                                                         "end": plan.rank >= 45 ? t(" : toutes les épreuves des donjons sont ouvertes.") : "."]))
                    .font(.caption).foregroundStyle(.secondary)
            }
            if !plan.today.isEmpty {
                if farm.day == 0 { Text(t("Le dimanche, tous les donjons sont ouverts.")).font(.subheadline.bold()) }
            } else if let focusChar, let next = plan.later.first {
                Text(t("Rien d’utile à farmer {when} pour {name}. Prochain donjon : {place} ({days}).", ["when": on, "name": catalogue.characterName(focusChar.key), "place": next.place, "days": shortDays(next)]))
                    .font(.subheadline)
            } else {
                Text(t("Aucun donjon de livres ou d’armes utile {when}", ["when": on]) + (plan.other.isEmpty && plan.artifacts.isEmpty ? t(". Tout est déjà au niveau visé.") : t(" : profitez-en pour les boss et les artéfacts ci-dessous.")))
                    .font(.subheadline)
            }
        } header: {
            Text(t("Plan de farm · {when}", ["when": farm.day == today ? t("aujourd’hui") : t(dayNames[farm.day])]))
        }
        .cardRows()

        ForEach([("talent", "Livres d’aptitudes"), ("weapon", "Matériaux d’arme")], id: \.0) { kind, title in
            let items = plan.today.filter { $0.kind == kind }
            if !items.isEmpty {
                Section("\(t(title)) · \(t("ouvert {when}", ["when": on]))") {
                    ForEach(items) { DomainRow(group: $0, planner: planner, rank: plan.rank) }
                }
                .cardRows()
            }
        }
        if !plan.artifacts.isEmpty {
            Section(t("Artéfacts · tous les jours")) {
                ForEach(plan.artifacts.prefix(4)) { DomainRow(group: $0, planner: planner, rank: plan.rank, artifact: true) }
            }
            .cardRows()
        }
        if !plan.other.isEmpty {
            Section {
                ForEach(plan.other.prefix(8)) { WorldRow(group: $0, planner: planner) }
            } header: {
                Text(t("Boss et ressources du monde · tous les jours"))
            } footer: {
                Text(t("Temps estimés au niveau du monde 8 (rang d’aventure 55 et plus), sans compter la synthèse. Plus bas, les boss donnent moins et les matériaux 3★ des ennemis ne tombent que sur les ennemis de niveau 60 et plus."))
            }
            .cardRows()
        }
        if !plan.later.isEmpty {
            Section {
                DisclosureGroup(t("Les autres jours ({n})", ["n": plan.later.count])) {
                    ForEach(plan.later) { g in
                        VStack(alignment: .leading, spacing: 2) {
                            Text(shortDays(g)).font(.caption.bold()).foregroundStyle(Theme.gold)
                            Text(g.place).font(.subheadline.bold())
                            Text(([planner.domainPlaces[g.domain]?.first, g.name, g.tier.map { t("épreuve {n}", ["n": $0.name]) },
                                   tn(g.who.count, "{n} personnage", "{n} personnages")].compactMap { $0 }).joined(separator: " · "))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .cardRows()
        }
    }

    private func shortDays(_ g: FarmGroup) -> String { (g.days.map { String(t(dayNames[$0]).prefix(3)) } + [String(t("Dimanche").prefix(3))]).joined(separator: ", ") }
}

/// Bouton « Mettre en priorité » : épingle un donjon dans « À faire aujourd'hui » (prefs.farmPriority).
struct PinButton: View {
    let key: String
    @Environment(AppModel.self) private var model

    var body: some View {
        let pinned = model.prefs.farmPriority ?? [], on = pinned.contains(key)
        Button {
            let next = on ? pinned.filter { $0 != key } : pinned + [key]
            Task { await model.savePrefs(["farmPriority": next]) }
        } label: {
            Label(on ? t("En priorité") : t("Mettre en priorité"), image: on ? "icon-check" : "icon-star").font(.caption.bold())
        }
        .buttonStyle(.bordered)
        .tint(on ? Theme.mint : Theme.gold)
        .accessibilityHint(on ? t("Retirer de « À faire aujourd’hui »") : t("Afficher dans « À faire aujourd’hui » jusqu’à ce que vous le retiriez"))
    }
}

private struct DomainRow: View {
    let group: FarmGroup
    let planner: PlannerData
    let rank: Int
    var artifact = false
    @Environment(AppModel.self) private var model

    var body: some View {
        let g = group, domain = artifact ? g.key : g.domain
        HStack(alignment: .top, spacing: 12) {
            if let image = g.image { RemoteImage(path: image).frame(width: 44, height: 44) }
            VStack(alignment: .leading, spacing: 5) {
                Text(g.place).font(.headline)
                if let place = planner.domainPlaces[domain], place.count >= 2 {
                    Label("\(place[0]) · \(place[1])", image: "icon-pin").font(.caption).foregroundStyle(.secondary)
                }
                if let tier = g.tier {
                    let why = artifact ? t("pour les pièces 5★") : g.short.map { t("il manque {n} {name}", ["n": number($0.missing), "name": model.catalogue.materialName($0.key)]) }
                    Text("\(t("Épreuve {n}", ["n": tier.name])) · \(rank >= tier.rank ? t("ouverte pour vous") : t("RA {n}+", ["n": tier.rank]))\(why.map { " · " + $0 } ?? "")")
                        .font(.caption.bold())
                    if let open = tier.open { Text(t("Pas encore RA {n} ? Faites l’épreuve {m}.", ["n": tier.rank, "m": open])).font(.caption).foregroundStyle(.secondary) }
                }
                Text(artifact ? g.sets.joined(separator: ", ") : g.name).font(.subheadline).foregroundStyle(.secondary)
                if let avoid = planner.domainFoes[domain]?.avoid, !avoid.isEmpty {
                    Text(t("Évitez une équipe {list} : ces ennemis y sont insensibles", ["list": avoid.map { t($0) }.joined(separator: currentLanguage == .en ? " or " : " ou ")]))
                        .font(.caption).foregroundStyle(Theme.urgent)
                }
                if let e = estimateText(g.estimate) { Text(e).font(.caption).foregroundStyle(Theme.mint) }
                WhoRow(keys: g.who)
                PinButton(key: g.key)
            }
        }
        .padding(.vertical, 4)
    }
}

private struct WorldRow: View {
    let group: FarmGroup
    let planner: PlannerData
    @Environment(AppModel.self) private var model

    var body: some View {
        let g = group, e = farmEstimate(planner.drops[g.key], g.missing), rarity = model.catalogue.materials[g.key]?.rarity
        HStack(alignment: .top, spacing: 12) {
            if let image = g.image { RemoteImage(path: image).frame(width: 44, height: 44) }
            VStack(alignment: .leading, spacing: 5) {
                HStack { Text(g.name).font(.headline); Stars(count: rarity) }
                Text(t("il en manque {n}", ["n": number(g.missing)])).font(.caption.bold())
                if let e, let place = e.where {
                    Text(t(place.components(separatedBy: " : ")[0])).font(.caption.italic()).foregroundStyle(.secondary)
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 6) {
                            ForEach(planner.drops[g.key] ?? [], id: \.n) { f in
                                if let i = f.i { RemoteImage(path: "/assets/enemies/\(i).webp").frame(width: 36, height: 36).accessibilityLabel(f.n) }
                                else { Text(f.n).font(.caption2) }
                            }
                        }
                    }
                } else if rarity == 0 {
                    Text(t("Spécialité locale : à ramasser dans le monde")).font(.caption).foregroundStyle(.secondary)
                }
                if let text = estimateText(e) { Text(text).font(.caption).foregroundStyle(Theme.mint) }
                WhoRow(keys: g.who)
                PinButton(key: g.key)
            }
        }
        .padding(.vertical, 4)
    }
}
