import SwiftUI

/// Analyse et trois niveaux de dégâts d'une équipe (web/components/TeamInsights.jsx) : même rotation, seul l'équipement change.
struct TeamInsightsSections: View {
    let draft: Team
    @Binding var running: Bool
    @Environment(AppModel.self) private var model
    @State private var options = ScenarioOptions()
    @State private var results: [String: (stats: SimulationStats, config: String)] = [:]
    @State private var status = ""
    @State private var error = ""

    private struct Tier { let mode: String; let label: String; let question: String; let facts: [String] }
    private let tiers = [
        Tier(mode: "current", label: "Aujourd’hui", question: "Ce que fait votre équipe telle qu’elle est.",
             facts: ["Niveaux, aptitudes et constellations scannés", "Armes et artéfacts actuellement équipés"]),
        Tier(mode: "inventory", label: "Avec ce que vous avez", question: "Ce qu’elle ferait en montant ce que vous possédez déjà, sans nouveau vœu.",
             facts: ["Personnages niveau 90, aptitudes niveau 10", "Meilleure arme de votre inventaire, montée au 90",
                     "Meilleurs artéfacts de votre inventaire, renforcés (ou farmés si vous n’en avez pas)", "Constellations actuelles"]),
        Tier(mode: "ideal", label: "Au maximum du jeu", question: "Son plafond si vous aviez tout : utile pour savoir quoi viser.",
             facts: ["Meilleure arme du jeu pour chacun", "Constellations et raffinements réglables ci-dessous", "Artéfacts bien farmés, ou les vôtres s’ils sont meilleurs"]),
    ]

    var body: some View {
        let data = model.data, catalogue = model.catalogue
        let keys = draft.characters.filter { !$0.isEmpty }, analysis = analyzeTeam(keys, data, catalogue)
        let configs = configurations(keys)
        let dps = { (mode: String) -> Double? in
            guard let r = results[mode], r.config == configs[mode]?.config else { return nil }
            return r.stats.dps?.mean
        }
        let best = max(1, tiers.compactMap { dps($0.mode) }.max() ?? 1)

        Section {
            if !keys.isEmpty {
                VStack(alignment: .leading, spacing: 4) {
                    Text(t("Ce qui va bien")).font(.headline).foregroundStyle(Theme.mint)
                    if analysis.good.isEmpty { Text(t("Rien de marquant pour l’instant.")).foregroundStyle(.secondary) }
                    ForEach(analysis.good, id: \.self) { Label(t($0), image: "icon-check").font(.subheadline) }
                }
                VStack(alignment: .leading, spacing: 4) {
                    Text(t("À corriger")).font(.headline).foregroundStyle(Theme.urgent)
                    if analysis.bad.isEmpty { Text(t("Aucun point faible détecté.")).foregroundStyle(.secondary) }
                    ForEach(analysis.bad, id: \.self) { Label(t($0), image: "icon-info").font(.subheadline) }
                }
            } else {
                Text(t("Choisissez un personnage")).foregroundStyle(.secondary)
            }
        } header: {
            Text(t("ANALYSE ET POTENTIEL"))
        }
        .cardRows()

        if !keys.isEmpty {
            Section {
                ForEach(Array(tiers.enumerated()), id: \.offset) { i, tier in
                    let v = dps(tier.mode), cur = dps("current"), issues = configs[tier.mode]?.issues ?? []
                    VStack(alignment: .leading, spacing: 6) {
                        HStack(alignment: .firstTextBaseline) {
                            Text("\(i + 1)").font(.headline).foregroundStyle(Theme.gold).accessibilityHidden(true)
                            VStack(alignment: .leading) {
                                Text(t(tier.label)).font(.headline)
                                Text(t(tier.question)).font(.caption).foregroundStyle(.secondary)
                            }
                        }
                        if let v, let r = results[tier.mode] {
                            Text(number(Int(v.rounded()))).font(.title2.bold().monospacedDigit()).foregroundStyle(Theme.gold)
                            Text(t("dégâts par seconde, en moyenne")).font(.caption).foregroundStyle(.secondary)
                            Text(t("{damage} dégâts sur un combat de {s} s", ["damage": number(Int((r.stats.total_damage?.mean ?? 0).rounded())), "s": draft.duration]))
                                .font(.caption).foregroundStyle(.secondary)
                            if let cur, cur > 0, tier.mode != "current" {
                                Text(t("{sign}{n} % par rapport à aujourd’hui", ["sign": v < cur ? "−" : "+", "n": number(abs(Int((100 * (v - cur) / cur).rounded())))]))
                                    .font(.caption.bold()).foregroundStyle(v < cur ? Theme.urgent : Theme.mint)
                            }
                        } else if !issues.isEmpty {
                            Text(t("Calcul impossible pour l’instant")).font(.subheadline.bold())
                            Text(issues.prefix(3).map { t($0) }.joined(separator: " ")).font(.caption).foregroundStyle(Theme.urgent)
                        } else {
                            Text(t("Pas encore calculé")).font(.subheadline.bold()).foregroundStyle(.secondary)
                            Text(t("Lancez le calcul pour voir les dégâts par seconde.")).font(.caption).foregroundStyle(.secondary)
                        }
                        Gauge(value: (v ?? 0) / best)
                        DisclosureGroup(t("Pris en compte")) {
                            ForEach(tier.facts, id: \.self) { Text("• " + t($0)).font(.caption) }
                        }
                        .font(.caption)
                    }
                    .padding(.vertical, 4)
                }
                if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
                Button { Task { await simulateAll(configs) } } label: {
                    Text(status.isEmpty ? t("Calculer les 3 niveaux de dégâts") : t("Simulation · {status}", ["status": status])).frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .disabled(!status.isEmpty || model.simMetadata == nil || model.planner == nil)
                if !status.isEmpty {
                    Button(t("Arrêter"), role: .cancel) { SimulationEngine.shared.stop() }
                }
            } header: {
                Text(t("Combien de dégâts peut faire cette équipe ?"))
            } footer: {
                Text(t("On simule le même combat trois fois, avec la même rotation : seul l’équipement change. L’écart entre deux niveaux montre ce que vous gagnez en progressant."))
            }
            .cardRows()

            if let metadata = model.simMetadata, model.planner != nil {
                OptionsSection(keys: keys, metadata: metadata, options: $options)
            }

            Section {
                ForEach(analysis.info, id: \.self) { Text(t($0)) }
                Text(t("Estimations du moteur libre {link} {version} (contributeurs de gcsim, AGPL-3.0), calculées sur cet appareil, avec la rotation et les hypothèses de l’éditeur ci-dessous. La rotation de base n’est pas optimisée : comparez surtout les trois niveaux entre eux. L’EXP des personnages et des armes n’est pas comptée dans les coûts.",
                       ["link": "gcsim", "version": model.simMetadata?.version ?? ""]))
                Link(t("gcsim sur GitHub ↗"), destination: URL(string: "https://github.com/genshinsim/gcsim")!)
            }
            .font(.caption)
            .foregroundStyle(.secondary)
            .cardRows()
        }
    }

    private func configurations(_ keys: [String]) -> [String: SimulationConfig] {
        guard let metadata = model.simMetadata, let planner = model.planner, !keys.isEmpty else { return [:] }
        var team = draft
        team.characters = keys
        var out: [String: SimulationConfig] = [:]
        for tier in tiers {
            let d = tier.mode == "current" ? model.data
                : scenarioData(ideal: tier.mode == "ideal", keys, model.data, model.catalogue, metadata, planner, options)
            out[tier.mode] = buildSimulation(team, d, model.catalogue, metadata)
        }
        return out
    }

    private func simulateAll(_ configs: [String: SimulationConfig]) async {
        error = ""; running = true
        defer { running = false; status = "" }
        let engine = SimulationEngine.shared
        for tier in tiers {
            guard let c = configs[tier.mode], c.issues.isEmpty else { results[tier.mode] = nil; continue }
            status = t(tier.label) + "…"
            engine.onProgress = { p in status = "\(t(tier.label)) · \(p)/\(draft.iterations)" }
            do {
                let stats = try await engine.run(config: c.config, iterations: draft.iterations)
                results[tier.mode] = (stats, c.config)
            } catch {
                self.error = API.message(for: error)
                break
            }
        }
        engine.onProgress = nil
    }
}

/// « Régler les niveaux 2 et 3 (armes, constellations, artéfacts) ».
private struct OptionsSection: View {
    let keys: [String]
    let metadata: SimMetadata
    @Binding var options: ScenarioOptions
    @Environment(AppModel.self) private var model

    var body: some View {
        let data = model.data, catalogue = model.catalogue
        Section {
            Picker(t("Artéfacts (niveau 2)"), selection: $options.farmed) {
                Text(t("Meilleures pièces de mon inventaire, renforcées")).tag(false)
                Text(t("Farmer des pièces neuves (≈ 40 CV)")).tag(true)
            }
            Picker(t("Constellations (niveau 3)"), selection: $options.constellation) {
                ForEach(0...6, id: \.self) { Text(t("Toutes C{n}", ["n": $0])).tag($0) }
            }
            Picker(t("Raffinement (niveau 3)"), selection: $options.refinement) {
                ForEach(1...5, id: \.self) { Text(t("Toutes R{n}", ["n": $0])).tag($0) }
            }
            let sets = metadata.artifacts.keys.filter { catalogue.artifacts[$0] != nil }.sorted { compareText(catalogue.setName($0), catalogue.setName($1)) < 0 }
            ForEach(keys, id: \.self) { k in
                let own = weaponChoices(k, data, catalogue, metadata, ideal: false)
                let game = stableSorted(weaponChoices(k, data, catalogue, metadata, ideal: true)) { a, b in b.rarity != a.rarity ? b.rarity - a.rarity : compareText(a.name, b.name) }
                let def = defaultWeapon(k, data, catalogue, metadata, model.planner, ideal: true)
                DisclosureGroup {
                    Picker(t("Arme possédée (niveau 2)"), selection: member(k, \.weapon)) {
                        Text(t("Automatique (meilleure)")).tag("")
                        ForEach(own) { w in
                            Text("\(w.name) R\(w.refinement ?? 1)" + ((w.location ?? "").isEmpty || w.location == k ? "" : " · " + t("équipée ailleurs"))).tag(String(w.index ?? -1))
                        }
                    }
                    Picker(t("Arme (niveau 3)"), selection: member(k, \.idealWeapon)) {
                        Text(t("Automatique · {name}", ["name": def?.name ?? "—"])).tag("")
                        ForEach(game) { w in Text("\(String(repeating: "★", count: w.rarity)) \(w.name)").tag(w.key) }
                    }
                    Picker(t("Constellation (niveau 3)"), selection: member(k, \.constellation)) {
                        Text(t("Comme le réglage global")).tag(Int?.none)
                        ForEach(0...6, id: \.self) { Text("C\($0)").tag(Int?.some($0)) }
                    }
                    Picker(t("Raffinement (niveau 3)"), selection: member(k, \.refinement)) {
                        Text(t("Comme le réglage global")).tag(Int?.none)
                        ForEach(1...5, id: \.self) { Text("R\($0)").tag(Int?.some($0)) }
                    }
                    Picker(t("Set farmé (niveaux 2 et 3)"), selection: member(k, \.set)) {
                        Text(t("Set actuel majoritaire")).tag("")
                        ForEach(sets, id: \.self) { Text(catalogue.setName($0)).tag($0) }
                    }
                } label: {
                    HStack {
                        Portrait(key: k, size: 32)
                        Text(catalogue.characterName(k))
                        Text("C\(data.characters.first { $0.key == k }?.constellation ?? 0)").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
        } header: {
            Text(t("Régler les niveaux 2 et 3 (armes, constellations, artéfacts)"))
        }
        .cardRows()
    }

    private func member<V>(_ key: String, _ field: WritableKeyPath<ScenarioOptions.Member, V>) -> Binding<V> {
        Binding(get: { (options.members[key] ?? ScenarioOptions.Member())[keyPath: field] },
                set: { var m = options.members[key] ?? ScenarioOptions.Member(); m[keyPath: field] = $0; options.members[key] = m })
    }
}
