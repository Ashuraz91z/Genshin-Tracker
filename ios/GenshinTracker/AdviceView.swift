import SwiftUI

/// Conseils (web/components/Recommendations.jsx) : équipe principale, puis meilleures équipes à construire avec la box.
struct AdviceView: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        List {
            if model.data.characters.isEmpty {
                NoScanView().listRowBackground(Color.clear)
            } else {
                MainTeamSections()
                BoxTeamsSections()
            }
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .refreshable { await model.refresh() }
        .navigationTitle(t("Conseils"))
    }
}

/// « Votre équipe principale » : analyse, changements suggérés et quoi investir en premier.
private struct MainTeamSections: View {
    @Environment(AppModel.self) private var model
    @AppStorage("gt-main-team") private var main = "auto"

    var body: some View {
        let data = model.data, catalogue = model.catalogue, teams = model.teams
        let auto = Array(stableSorted(data.characters) { buildScore($1.key, data, catalogue) - buildScore($0.key, data, catalogue) }.prefix(4).map(\.key))
        let team = teams.first { $0.id == main }, keys = team?.characters ?? auto
        let advice = adviseTeam(keys, data, catalogue)
        Section {
            Picker(t("Équipe principale"), selection: Binding(get: { team == nil ? "auto" : main }, set: { main = $0 })) {
                Text(t("Automatique (plus investis)")).tag("auto")
                ForEach(teams) { Text($0.name).tag($0.id ?? "") }
            }
            PortraitLinks(keys: keys)
            if let a = advice.archetype {
                Text(t("Ressemble à {name} : {text}", ["name": t(a.name), "text": t(a.text)])).font(.subheadline)
            }
            Verdict(good: advice.analysis.good, bad: advice.analysis.bad)
        } header: {
            Text(team?.name ?? t("Vos 4 personnages les plus investis"))
        }
        .cardRows()

        if !advice.swaps.isEmpty {
            Section {
                ForEach(advice.swaps, id: \.add) { w in
                    NavigationLink(value: w.add) {
                        HStack(spacing: 12) {
                            Portrait(key: w.add, size: 36)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(w.remove.map { t("Remplacer {remove} par {add}", ["remove": catalogue.characterName($0), "add": catalogue.characterName(w.add)]) }
                                     ?? t("Ajouter {add}", ["add": catalogue.characterName(w.add)])).font(.subheadline.bold())
                                Text(t(w.text)).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                    }
                }
            } header: {
                Text(t("Changements suggérés"))
            } footer: {
                Text(t("Personnages que vous possédez et qui correspondent à l’archétype de l’équipe."))
            }
            .cardRows()
        }

        Section {
            ForEach(Array(advice.invest.enumerated()), id: \.offset) { i, m in
                NavigationLink(value: m.key) {
                    HStack(spacing: 12) {
                        Pill(text: i == 0 ? t("D’abord") : t("{n}e", ["n": i + 1]), color: i == 0 ? Theme.urgent : m.score > 75 ? Theme.mint : Theme.gold)
                        Portrait(key: m.key, size: 32)
                        Text(catalogue.characterName(m.key)).font(.subheadline.bold())
                        Spacer()
                        Text("\(m.score)/100").font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                    }
                }
            }
        } header: {
            Text(t("Quoi investir en premier"))
        } footer: {
            Text(t("Du moins investi au plus investi (score sur 100). Le premier est celui qui gagnera le plus à être amélioré."))
        }
        .cardRows()
    }
}

/// « Avec votre box » : les meilleures équipes à construire (recommendTeams).
struct BoxTeamsSections: View {
    @Environment(AppModel.self) private var model
    @State private var onlyComplete = true
    @State private var saved: Set<String> = []
    @State private var error = ""

    var body: some View {
        let data = model.data, catalogue = model.catalogue
        let recos = recommendTeams(data, catalogue, limit: 12).filter { !onlyComplete || $0.coverage == 1 }
        Section {
            Toggle(t("Équipes complètes uniquement"), isOn: $onlyComplete)
            DisclosureGroup(t("Comment sont calculés le score et l’investissement ?")) {
                Text(t("Investissement d’un personnage (sur 100)")).font(.caption.bold())
                Text(t("{b} : niveau du personnage (30 %, sur 90), aptitudes (25 %, les trois niveaux sur 10), artéfacts équipés (20 %, sur 5), valeur CRIT des artéfacts (15 %, plafonnée à 180) et niveau de l’arme (10 %, sur 90).", ["b": t("Investissement d’un personnage (sur 100)")])).font(.caption)
                Text(t("{b} : moyenne de l’investissement de ses membres.", ["b": t("Investissement d’une équipe")])).font(.caption)
                Text(t("{b} : couverture de l’archétype (personnages possédés sur 4, pondérée à 55), préférence des choix (le meilleur personnage possédé pour chaque emplacement, pondéré à 15) et investissement (pondéré à 30 %), multipliés par un coefficient propre à l’archétype. Sans personnage central de l’archétype, le score ne tient compte que de la couverture. Plafonné à 100.", ["b": t("Score d’une équipe (sur 100)")])).font(.caption)
            }
            if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
            if recos.isEmpty {
                Text(t("Aucune équipe d’archétype ne correspond encore à votre box. Décochez « complètes uniquement » ou importez vos personnages."))
                    .font(.subheadline).foregroundStyle(.secondary)
            }
            ForEach(Array(recos.enumerated()), id: \.element.id) { i, x in
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Pill(text: "#\(i + 1) · \(t(x.archetype.tag))", color: x.coverage == 1 ? Theme.mint : Theme.gold)
                        Text(t(x.archetype.name)).font(.headline)
                    }
                    PortraitLinks(keys: x.picked)
                    Text(t(x.archetype.text)).font(.caption).foregroundStyle(.secondary)
                    Gauge(value: Double(min(100, x.score)) / 100)
                    Text(t("Score {score}/100 · investissement moyen {build}/100", ["score": x.score, "build": x.build])).font(.caption).foregroundStyle(.secondary)
                    if !x.missing.isEmpty {
                        Text(t("Il manque :") + " " + x.missing.map { $0.prefix(3).map { catalogue.characterName($0) }.joined(separator: " " + t("ou") + " ") }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(Theme.urgent)
                    }
                    Button(saved.contains(x.id) ? t("Ajoutée à vos équipes ✓") : t("Ajouter à mes équipes")) {
                        Task {
                            error = ""
                            do { try await model.saveTeam(Team(name: t(x.archetype.name), characters: x.picked)); saved.insert(x.id) }
                            catch { self.error = API.message(for: error) }
                        }
                    }
                    .buttonStyle(.bordered)
                    .disabled(saved.contains(x.id))
                }
                .padding(.vertical, 4)
            }
        } header: {
            Text(t("Les meilleures équipes à construire"))
        } footer: {
            Text(t("Classement : couverture de l’archétype avec vos personnages, préférence des choix et niveau d’investissement actuel. Liste d’archétypes interne, inspirée des équipes communautaires courantes."))
        }
        .cardRows()
    }
}

/// Portraits cliquables vers les fiches.
struct PortraitLinks: View {
    let keys: [String]
    @Environment(AppModel.self) private var model

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(keys, id: \.self) { k in
                    NavigationLink(value: k) { Portrait(key: k, size: 48) }
                        .buttonStyle(.plain)
                        .accessibilityLabel(model.catalogue.characterName(k))
                }
            }
        }
    }
}

/// « Ce qui va bien » / « À corriger ».
struct Verdict: View {
    let good: [String]
    let bad: [String]

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(t("Ce qui va bien")).font(.headline).foregroundStyle(Theme.mint)
            if good.isEmpty { Text(t("Rien de marquant.")).font(.subheadline).foregroundStyle(.secondary) }
            ForEach(good, id: \.self) { Label(t($0), image: "icon-check").font(.subheadline) }
        }
        VStack(alignment: .leading, spacing: 4) {
            Text(t("À corriger")).font(.headline).foregroundStyle(Theme.urgent)
            if bad.isEmpty { Text(t("Aucun point faible détecté.")).font(.subheadline).foregroundStyle(.secondary) }
            ForEach(bad, id: \.self) { Label(t($0), image: "icon-info").font(.subheadline) }
        }
    }
}
