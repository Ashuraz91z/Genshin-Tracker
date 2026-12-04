import SwiftUI

/// Grille des personnages possédés, avec recherche et filtre par élément.
struct CharactersView: View {
    @Environment(AppModel.self) private var model
    @State private var search = ""
    @State private var element: Element?

    private var characters: [Character] {
        let query = search.trimmingCharacters(in: .whitespaces)
        return model.data.characters
            .filter { element == nil || model.catalogue.element(of: $0.key) == element }
            .filter { query.isEmpty || model.catalogue.characterName($0.key).localizedStandardContains(query) }
            .sorted {
                ($0.level ?? 0, model.catalogue.characters[$0.key]?.rarity ?? 0) > ($1.level ?? 0, model.catalogue.characters[$1.key]?.rarity ?? 0)
            }
    }

    var body: some View {
        NavigationStack {
            Group {
                if model.data.characters.isEmpty {
                    NoScanView()
                } else if characters.isEmpty {
                    ContentUnavailableView.search(text: search)
                } else {
                    ScrollView {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 104), spacing: 12)], spacing: 12) {
                            ForEach(characters) { character in
                                NavigationLink(value: character.key) { CharacterCard(character: character) }
                                    .buttonStyle(.plain)
                            }
                        }
                        .padding()
                    }
                }
            }
            .screenBackground()
            .refreshable { await model.refresh() }
            .searchable(text: $search, prompt: "Rechercher un personnage")
            .navigationTitle("Personnages")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Picker("Élément", selection: $element) {
                            Text("Tous les éléments").tag(Element?.none)
                            ForEach(Element.allCases) { Label($0.rawValue, systemImage: $0.symbol).tag(Element?.some($0)) }
                        }
                    } label: {
                        Label("Filtrer par élément", systemImage: element == nil ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill")
                    }
                }
            }
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
        }
    }
}

private struct CharacterCard: View {
    let character: Character
    @Environment(AppModel.self) private var model

    var body: some View {
        let reference = model.catalogue.characters[character.key]
        VStack(spacing: 6) {
            ZStack(alignment: .topLeading) {
                RemoteImage(path: reference?.portrait)
                    .aspectRatio(1, contentMode: .fit)
                    .frame(maxWidth: .infinity)
                    .background(Theme.rarity(reference?.rarity).opacity(0.55))
                    .clipShape(RoundedRectangle(cornerRadius: 12))
                ElementBadge(element: Element(catalogue: reference?.element)).padding(4)
            }
            Text(reference?.name ?? character.key).font(.subheadline.bold()).lineLimit(1).minimumScaleFactor(0.8)
            Text("Nv. \(character.level ?? 1) · C\(character.constellation ?? 0)").font(.caption).foregroundStyle(.secondary)
        }
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 16).fill(Theme.card))
        .contentShape(Rectangle())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(reference?.name ?? character.key), \(Element(catalogue: reference?.element)?.rawValue ?? "sans élément"), niveau \(character.level ?? 1), constellation \(character.constellation ?? 0)")
        .accessibilityAddTraits(.isButton)
    }
}

/// Fiche d'un personnage (web/components/CharacterDetails.jsx, CharacterEquipment.jsx).
struct CharacterDetailView: View {
    let key: String
    @Environment(AppModel.self) private var model

    var body: some View {
        let catalogue = model.catalogue, data = model.data
        let reference = catalogue.characters[key]
        if let character = data.characters.first(where: { $0.key == key }) {
            let weapons = data.weapons.filter { $0.location == key }
            let artifacts = data.artifacts.filter { $0.location == key }
            List {
                // Group applique le fond de ligne à chaque section.
                Group {
                    Section {
                        HStack(spacing: 16) {
                            RemoteImage(path: reference?.portrait)
                                .frame(width: 96, height: 96)
                                .background(Theme.rarity(reference?.rarity).opacity(0.55))
                                .clipShape(RoundedRectangle(cornerRadius: 16))
                            VStack(alignment: .leading, spacing: 6) {
                                HStack(spacing: 6) {
                                    ElementBadge(element: Element(catalogue: reference?.element))
                                    Stars(count: reference?.rarity)
                                }
                                Text(reference?.name ?? key).font(.title2.bold())
                                if let weapon = reference?.weapon { Text(weapon).font(.subheadline).foregroundStyle(.secondary) }
                            }
                        }
                        .padding(.vertical, 4)
                        .accessibilityElement(children: .combine)
                        LabeledContent("Niveau", value: "\(character.level ?? 1)")
                        LabeledContent("Élévation", value: "\(character.ascension ?? 0) / 6")
                        LabeledContent("Constellation", value: "C\(character.constellation ?? 0)")
                    }

                    Section {
                        LabeledContent("Attaque normale", value: "Nv. \(character.talent?.auto ?? 1)")
                        LabeledContent("Compétence", value: "Nv. \(character.talent?.skill ?? 1)")
                        LabeledContent("Déchaînement", value: "Nv. \(character.talent?.burst ?? 1)")
                    } header: {
                        Text("Aptitudes")
                    } footer: {
                        Text("Aptitudes de base relevées, avant bonus de constellation.")
                    }

                    Section("Arme") {
                        if weapons.isEmpty {
                            Label("Arme non identifiée", systemImage: "questionmark.circle").foregroundStyle(.secondary)
                        }
                        ForEach(Array(weapons.enumerated()), id: \.offset) { _, weapon in
                            let item = catalogue.weapons[weapon.key]
                            HStack(spacing: 12) {
                                RemoteImage(path: item?.image).frame(width: 48, height: 48)
                                    .background(Theme.rarity(item?.rarity).opacity(0.4)).clipShape(RoundedRectangle(cornerRadius: 10))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(item?.name ?? weapon.key).font(.headline)
                                    Text("Niv. \(weapon.level ?? 1) · Raffinement \(weapon.refinement ?? 1)").font(.subheadline).foregroundStyle(.secondary)
                                }
                            }
                            .accessibilityElement(children: .combine)
                        }
                    }

                    Section {
                        ForEach(slotOrder, id: \.self) { slot in
                            let pieces = artifacts.filter { $0.slotKey == slot }
                            if pieces.isEmpty {
                                Label("\(slotNames[slot] ?? slot) non identifié\(slot == "sands" ? "" : "e")", systemImage: "questionmark.circle").foregroundStyle(.secondary)
                            }
                            ForEach(Array(pieces.enumerated()), id: \.offset) { _, artifact in
                                ArtifactRow(artifact: artifact, showOwner: false)
                            }
                        }
                    } header: {
                        Text("Artéfacts")
                    } footer: {
                        let cv = artifacts.reduce(0) { $0 + critValue($1) }
                        Text("Valeur CRIT totale : \(cv.formatted(.number.precision(.fractionLength(0...1)).locale(french))). D’après vos relevés : un emplacement non identifié n’est pas forcément vide dans le jeu.")
                    }

                    let sets = Dictionary(grouping: artifacts, by: \.setKey).map { (key: $0.key, count: $0.value.count) }.sorted { $0.count > $1.count }
                    if !sets.isEmpty {
                        Section("Sets relevés") {
                            ForEach(sets, id: \.key) { set in
                                LabeledContent(catalogue.setName(set.key), value: "\(set.count) pièce\(set.count > 1 ? "s" : "")")
                            }
                        }
                    }

                    Section {
                        Link(destination: API.page("/characters/\(key)")) {
                            Label("Guide d’amélioration et équipes sur le site", systemImage: "safari")
                        }
                        .frame(minHeight: 44)
                    }
                }
                .listRowBackground(Theme.card)
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .navigationTitle(reference?.name ?? key)
            .navigationBarTitleDisplayMode(.inline)
        } else {
            ContentUnavailableView("Personnage introuvable", systemImage: "person.crop.circle.badge.questionmark",
                                   description: Text("Il n’apparaît plus dans votre dernier relevé."))
        }
    }
}

/// Une pièce d'artéfact : image, statistique principale, valeur CRIT et sous-statistiques.
struct ArtifactRow: View {
    let artifact: Artifact
    var showOwner = true
    @Environment(AppModel.self) private var model

    var body: some View {
        let catalogue = model.catalogue
        let piece = catalogue.artifacts[artifact.setKey]?.pieces?[artifact.slotKey]
        let cv = critValue(artifact)
        HStack(alignment: .top, spacing: 12) {
            RemoteImage(path: piece?.image).frame(width: 48, height: 48)
                .background(Theme.rarity(artifact.rarity).opacity(0.4)).clipShape(RoundedRectangle(cornerRadius: 10))
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text("\(statName(artifact.mainStatKey)) +\(artifact.level ?? 0)").font(.headline)
                    Spacer()
                    if cv > 0 {
                        Text("CV \(cv.formatted(.number.precision(.fractionLength(0...1)).locale(french)))")
                            .font(.caption.bold().monospacedDigit())
                            .padding(.horizontal, 6).padding(.vertical, 2)
                            .background(Capsule().fill(Theme.gold.opacity(cv >= 35 ? 0.3 : 0.12)))
                            .foregroundStyle(Theme.gold)
                    }
                }
                Text("\(slotNames[artifact.slotKey] ?? artifact.slotKey) · \(catalogue.setName(artifact.setKey))")
                    .font(.subheadline).foregroundStyle(.secondary)
                if let substats = artifact.substats, !substats.isEmpty {
                    Text(substats.map { "\(statName($0.key)) \(statValue($0.key, $0.value))" }.joined(separator: " · "))
                        .font(.caption).foregroundStyle(.secondary)
                }
                if showOwner, let owner = artifact.location, !owner.isEmpty {
                    Text("Équipé par \(catalogue.characterName(owner))").font(.caption).foregroundStyle(Theme.gold)
                }
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }
}
