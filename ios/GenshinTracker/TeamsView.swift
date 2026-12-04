import SwiftUI

/// Équipes (web/components/Teams.jsx, SourcedTeams.jsx, Recommendations.jsx quand aucune équipe n'existe).
enum TeamRoute: Hashable { case editor(Team), sourced }

struct TeamsView: View {
    @Environment(AppModel.self) private var model
    @State private var path = NavigationPath()

    var body: some View {
        NavigationStack(path: $path) {
            List {
                Section {
                    ForEach(model.teams) { team in
                        NavigationLink(value: TeamRoute.editor(team)) { TeamRow(team: team) }
                    }
                    if model.teams.isEmpty {
                        Text(t("Créez une équipe avec vos personnages importés. Les équipements suivent les données du compte."))
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    Button { path.append(TeamRoute.editor(Team(name: t("Nouvelle équipe")))) } label: {
                        Label(t("+ Nouvelle"), image: "icon-users")
                    }
                    .frame(minHeight: 44)
                } header: {
                    Text(t("Mes équipes"))
                }
                .cardRows()

                Section {
                    NavigationLink(value: TeamRoute.sourced) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(t("Les compositions de genshin-builds.com")).font(.headline)
                            Text(t("Seulement celles que je peux former")).font(.caption).foregroundStyle(.secondary)
                        }
                    }
                } header: {
                    Text(t("ÉQUIPES RECOMMANDÉES"))
                }
                .cardRows()

                if model.teams.isEmpty && !model.data.characters.isEmpty {
                    BoxTeamsSections()
                }
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .refreshable { await model.refresh() }
            .navigationTitle(t("Équipes"))
            .navigationDestination(for: TeamRoute.self) { route in
                switch route {
                case .editor(let team): TeamEditorView(initial: team) { saved in
                    if !path.isEmpty { path.removeLast() }
                    if let saved { path.append(TeamRoute.editor(saved)) }
                }
                case .sourced: SourcedTeamsView()
                }
            }
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
        }
    }
}

struct TeamRow: View {
    let team: Team
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(team.name).font(.headline)
            HStack(spacing: 6) { ForEach(team.characters, id: \.self) { Portrait(key: $0, size: 36) } }
            Text(tn(team.characters.count, "{n} personnage", "{n} personnages") + " · \(team.duration) s").font(.caption).foregroundStyle(.secondary)
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(team.name), \(team.characters.map { model.catalogue.characterName($0) }.joined(separator: ", "))")
    }
}

/// Composer, analyser et enregistrer une équipe (Teams.jsx), avec ses trois niveaux de dégâts (TeamInsights.jsx).
struct TeamEditorView: View {
    let initial: Team
    /// Appelé après un enregistrement (équipe enregistrée) ou une suppression (nil).
    let onDone: (Team?) -> Void
    @Environment(AppModel.self) private var model
    @State private var draft: Team
    @State private var saving = false
    @State private var error = ""
    @State private var running = false
    @State private var confirmDelete = false

    init(initial: Team, onDone: @escaping (Team?) -> Void) {
        self.initial = initial
        self.onDone = onDone
        _draft = State(initialValue: initial)
    }

    var body: some View {
        let catalogue = model.catalogue, data = model.data
        let roster = data.characters.sorted { compareText(catalogue.characterName($0.key), catalogue.characterName($1.key)) < 0 }
        let persisted = model.teams.first { $0.id != nil && $0.id == draft.id }
        Form {
            TeamInsightsSections(draft: draft, running: $running)

            Section {
                TextField(t("Nom de l’équipe"), text: Binding(get: { draft.name }, set: { draft.name = String($0.prefix(60)) }))
                ForEach(0..<4, id: \.self) { i in
                    let key = i < draft.characters.count ? draft.characters[i] : ""
                    HStack(spacing: 12) {
                        if key.isEmpty {
                            Text("\(i + 1)").font(.headline).frame(width: 44, height: 44).background(Circle().fill(Color.primary.opacity(0.08)))
                        } else {
                            Portrait(key: key, size: 44)
                        }
                        VStack(alignment: .leading, spacing: 2) {
                            Picker(t("Personnage {n}", ["n": i + 1]), selection: memberBinding(i)) {
                                Text(t("Choisir un personnage")).tag("")
                                ForEach(roster.filter { $0.key == key || !draft.characters.contains($0.key) }) { c in
                                    Text("\(catalogue.characterName(c.key)) · \(t("Niv. {level}", ["level": c.level ?? 1]))").tag(c.key)
                                }
                            }
                            if !key.isEmpty {
                                let eq = characterEquipment(data, catalogue, key)
                                Text("\(eq.weapon?.name ?? t("Arme non identifiée")) · \(t("{n}/5 emplacements identifiés", ["n": eq.identifiedSlots]))")
                                    .font(.caption).foregroundStyle(.secondary)
                                NavigationLink(t("Voir / compléter ↗"), value: key).font(.caption)
                            }
                        }
                    }
                    .disabled(running)
                }
            } header: {
                Text(t("Composition"))
            }
            .cardRows()

            Section {
                Stepper(value: $draft.duration, in: 5...120) { LabeledContent(t("Durée (secondes)"), value: "\(draft.duration)") }
                Stepper(value: $draft.enemyLevel, in: 1...200) { LabeledContent(t("Niveau de l’ennemi"), value: "\(draft.enemyLevel)") }
                Stepper(value: $draft.resistance, in: -100...200, step: 5) { LabeledContent(t("Résistances (%)"), value: jsNumber(draft.resistance)) }
                Picker(t("Énergie"), selection: $draft.energy) {
                    Text(t("Gérée par le moteur")).tag("normal")
                    Text(t("Illimitée (test théorique)")).tag("unlimited")
                }
                Picker(t("Nombre de simulations"), selection: $draft.iterations) {
                    ForEach([20, 100, 500], id: \.self) { Text("\($0)").tag($0) }
                }
            } header: {
                Text(t("Hypothèses de simulation"))
            } footer: {
                Text(t("Un ennemi immobile, sans bouclier, avec la même résistance à tous les éléments. Niveaux, talents, constellations, armes et artéfacts viennent de votre compte ; les interactions et bonus sont gérés par le moteur. Aucun bonus de nourriture ou des Abysses ajouté."))
            }
            .disabled(running)
            .cardRows()

            Section {
                Button(t("Insérer une base")) {
                    if let metadata = model.simMetadata { draft.rotation = defaultRotation(draft.characters.filter { !$0.isEmpty }, metadata) }
                }
                .disabled(model.simMetadata == nil || running)
                DisclosureGroup(t("Personnaliser la rotation (avancé)")) {
                    TextEditor(text: Binding(get: { draft.rotation }, set: { draft.rotation = String($0.prefix(10_000)) }))
                        .font(.system(.footnote, design: .monospaced))
                        .frame(minHeight: 180)
                        .autocorrectionDisabled()
                        .textInputAutocapitalization(.never)
                        .accessibilityLabel(t("Rotation de l’équipe"))
                    Link(t("Syntaxe des rotations gcsim ↗"), destination: URL(string: "https://docs.gcsim.app/")!)
                }
                if let metadata = model.simMetadata {
                    DisclosureGroup(t("Voir les données exactes envoyées au moteur")) {
                        Text(buildSimulation(draft, data, catalogue, metadata).config)
                            .font(.system(.caption2, design: .monospaced))
                            .textSelection(.enabled)
                    }
                }
            } header: {
                Text(t("Rotation"))
            } footer: {
                Text(t("La base fait compétence → déchaînement → 3 attaques pour chaque personnage. Elle n’est pas une rotation optimisée. Adaptez l’ordre et les actions à votre équipe ; les coûts en énergie et les temps de recharge comptent."))
            }
            .cardRows()

            Section {
                if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
                Button { Task { await save() } } label: {
                    Text(saving ? t("Enregistrement…") : t("Enregistrer l’équipe")).frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .disabled(saving || running)
                if persisted != nil {
                    Button(t("Supprimer cette équipe"), role: .destructive) { confirmDelete = true }
                        .disabled(saving || running)
                }
            }
            .cardRows()
        }
        .screenBackground()
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(draft.name.isEmpty ? t("Votre équipe") : draft.name)
        .navigationBarTitleDisplayMode(.inline)
        .task { await model.loadSimMetadata(); await model.loadPlanner() }
        .confirmationDialog(t("Supprimer cette équipe"), isPresented: $confirmDelete, titleVisibility: .visible) {
            Button(t("Supprimer"), role: .destructive) { Task { await remove() } }
        }
    }

    private func memberBinding(_ i: Int) -> Binding<String> {
        Binding(get: { i < draft.characters.count ? draft.characters[i] : "" }, set: { value in
            var keys = (0..<4).map { n in n < draft.characters.count ? draft.characters[n] : "" }
            keys[i] = value
            draft.characters = keys
            error = ""
        })
    }

    private func save() async {
        saving = true; error = ""
        var team = draft
        team.characters = team.characters.filter { !$0.isEmpty }
        do {
            let saved = try await model.saveTeam(team)
            model.flash(t("Équipe enregistrée."))
            if let saved { draft = saved }
            if initial.id == nil { onDone(saved) }
        } catch {
            self.error = API.message(for: error)
        }
        saving = false
    }

    private func remove() async {
        guard let id = draft.id else { return }
        do { try await model.removeTeam(id); onDone(nil) } catch { self.error = API.message(for: error) }
    }
}
