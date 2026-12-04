import SwiftUI

/// Équipes recommandées par genshin-builds.com (web/components/SourcedTeams.jsx).
struct SourcedTeamsView: View {
    @Environment(AppModel.self) private var model
    @State private var onlyComplete = true
    @State private var query = ""
    @State private var limit = 12
    @State private var saved: Set<String> = []
    @State private var error = ""

    struct TeamGroup: Identifiable {
        var id: String
        var entry: SourcedTeamsFile.Entry
        var tier: String?
        var guides: [(character: String, url: String)]
        var have = 0
        var keys: [String] { entry.members.map(\.key) }
    }

    private static let tierRank = ["SS": 0, "S": 1, "A": 2, "B": 3]

    /// Même composition sur plusieurs pages de personnage : une seule carte, plusieurs guides.
    static func group(_ teams: [SourcedTeamsFile.Entry]) -> [TeamGroup] {
        var order: [String] = [], groups: [String: TeamGroup] = [:]
        for x in teams {
            let id = x.members.map(\.key).sorted().joined(separator: ",")
            var g = groups[id] ?? { order.append(id); return TeamGroup(id: id, entry: x, tier: x.tier, guides: []) }()
            if !g.guides.contains(where: { $0.character == x.character }) { g.guides.append((x.character, x.url)) }
            if (tierRank[x.tier ?? ""] ?? 9) < (tierRank[g.tier ?? ""] ?? 9) { g.tier = x.tier }
            groups[id] = g
        }
        return order.map { groups[$0]! }
    }

    private func fold(_ s: String) -> String { s.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: nil) }
    private func site(_ url: String) -> URL? { URL(string: currentLanguage == .en ? url.replacingOccurrences(of: "/fr/", with: "/") : url) }

    var body: some View {
        let data = model.data, catalogue = model.catalogue, owned = Set(data.characters.map(\.key))
        let q = fold(query.trimmingCharacters(in: .whitespaces))
        let all = Self.group(model.sourcedTeams?.teams ?? []).map { g -> TeamGroup in var g = g; g.have = g.keys.filter { owned.contains($0) }.count; return g }
        let list = stableSorted(all.filter { x in
            (!onlyComplete || x.have == x.keys.count) && (q.isEmpty || x.keys.contains { fold(catalogue.characterName($0)).contains(q) })
        }) { a, b in
            b.have != a.have ? b.have - a.have : (Self.tierRank[a.tier ?? ""] ?? 9) != (Self.tierRank[b.tier ?? ""] ?? 9)
                ? (Self.tierRank[a.tier ?? ""] ?? 9) - (Self.tierRank[b.tier ?? ""] ?? 9) : a.entry.rank - b.entry.rank
        }
        let complete = list.filter { $0.have == $0.keys.count }.count

        List {
            Section {
                Toggle(t("Seulement celles que je peux former"), isOn: $onlyComplete)
                Text(t("Ces équipes viennent de {link}, relevées le {date}. Pour lire le guide complet d’une équipe et soutenir leur travail, ouvrez-la sur leur site. Celles que vous pouvez former apparaissent en premier.",
                       ["link": "genshin-builds.com", "date": parseDate(model.sourcedTeams?.fetchedAt).map { longDate($0) } ?? "…"]))
                    .font(.caption).foregroundStyle(.secondary)
                if let url = site("https://genshin-builds.com/fr/teams") { Link("genshin-builds.com ↗", destination: url).font(.subheadline) }
                if model.sourcedTeams != nil {
                    Text(tn(list.count, "{n} équipe", "{n} équipes") + (q.isEmpty ? "" : t(" avec « {query} »", ["query": query.trimmingCharacters(in: .whitespaces)]))
                         + " · " + (complete > 0 ? t("{n} que vous pouvez former", ["n": complete]) : t("aucune que vous pouvez former en entier")) + ".")
                        .font(.subheadline)
                } else {
                    ProgressView()
                }
                if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
            } header: {
                Text(t("Les compositions de genshin-builds.com"))
            }
            .cardRows()

            ForEach(list.prefix(limit)) { x in
                let lead = (x.entry.members.first { $0.role == "DPS principal" } ?? x.entry.members.first)?.key ?? ""
                Section {
                    ForEach(x.entry.members, id: \.key) { m in
                        NavigationLink(value: m.key) {
                            HStack(spacing: 10) {
                                Portrait(key: m.key, size: 36, grayscale: !owned.contains(m.key))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(catalogue.characterName(m.key)).font(.subheadline.bold())
                                    Text(t(m.role) + (owned.contains(m.key) ? "" : " · " + t("non possédé"))).font(.caption).foregroundStyle(.secondary)
                                }
                            }
                        }
                    }
                    Text(t(teamSummary(x.keys, catalogue))).font(.caption).foregroundStyle(.secondary)
                    DisclosureGroup(t("Armes conseillées")) {
                        ForEach(x.entry.members, id: \.key) { m in
                            Text("\(catalogue.characterName(m.key))\(currentLanguage == .fr ? " : " : ": ")\(m.weapons.map { catalogue.weaponName($0) }.joined(separator: ", "))").font(.caption)
                        }
                    }
                    .font(.subheadline)
                    Text(x.have == x.keys.count ? t("Vous avez les 4 personnages") : t("{have}/{total} personnages possédés", ["have": x.have, "total": x.keys.count]))
                        .font(.caption.bold()).foregroundStyle(x.have == x.keys.count ? Theme.mint : .secondary)
                    ForEach(x.guides, id: \.url) { g in
                        if let url = site(g.url) {
                            Link(x.guides.count == 1 ? t("Guide sur genshin-builds.com ↗") : "\(t("Guides sur genshin-builds.com :")) \(catalogue.characterName(g.character)) ↗", destination: url)
                                .font(.subheadline)
                        }
                    }
                    Button(saved.contains(x.id) ? t("Ajoutée à vos équipes ✓") : t("Ajouter à mes équipes")) {
                        Task {
                            error = ""
                            do {
                                try await model.saveTeam(Team(name: t("Équipe {name} (genshin-builds)", ["name": catalogue.characterName(lead)]), characters: x.keys))
                                saved.insert(x.id)
                            } catch { self.error = API.message(for: error) }
                        }
                    }
                    .disabled(saved.contains(x.id))
                } header: {
                    HStack {
                        if let tier = x.tier { Pill(text: t("Rang {tier}", ["tier": tier]), color: tier == "SS" ? Theme.mint : Theme.gold) }
                        Text(t("Équipe {name}", ["name": catalogue.characterName(lead)]))
                    }
                }
                .cardRows()
            }

            if list.count > limit {
                Button(t("Afficher 12 équipes de plus ({n} restantes)", ["n": list.count - limit])) { limit += 12 }.cardRows()
            }
            if model.sourcedTeams != nil && list.isEmpty {
                Text((q.isEmpty ? t("Aucune de ces équipes n’est complète avec vos personnages pour l’instant.")
                      : t(onlyComplete ? "Aucune équipe que vous pouvez former avec « {query} »." : "Aucune équipe avec « {query} ».", ["query": query.trimmingCharacters(in: .whitespaces)]))
                     + (onlyComplete ? " " + t("Décochez « Seulement celles que je peux former » pour voir les autres.") : ""))
                    .foregroundStyle(.secondary)
                    .cardRows()
            }
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .searchable(text: $query, prompt: t("Ex. Furina"))
        .navigationTitle(t("ÉQUIPES RECOMMANDÉES").capitalized(with: appLocale))
        .navigationBarTitleDisplayMode(.inline)
        .onChange(of: query) { limit = 12 }
        .onChange(of: onlyComplete) { limit = 12 }
        .task {
            await model.loadSourcedTeams()
            if model.sourcedTeams == nil { error = t("Équipes recommandées indisponibles pour le moment.") }
        }
    }
}
