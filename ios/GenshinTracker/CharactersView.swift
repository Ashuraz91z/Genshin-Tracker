import SwiftUI

/// Personnages possédés : recherche, élément, rareté et tri comme le site (web/components/Tracker.jsx, vue « characters »).
struct CharactersView: View {
    @Environment(AppModel.self) private var model
    @State private var search = ""
    @State private var element: Element?
    @State private var rarity = ""
    @State private var sort = "level"
    @State private var editor: ArtifactEditTarget?

    private var characters: [Character] {
        let query = search.trimmingCharacters(in: .whitespaces), catalogue = model.catalogue
        let kept = model.data.characters.filter {
            let ref = catalogue.characters[$0.key]
            return (query.isEmpty || catalogue.characterName($0.key).localizedStandardContains(query))
                && (element == nil || catalogue.element(of: $0.key) == element)
                && (rarity.isEmpty || String(ref?.rarity ?? 0) == rarity)
        }
        return stableSorted(kept) { a, b in
            let ra = catalogue.characters[a.key]?.rarity ?? 0, rb = catalogue.characters[b.key]?.rarity ?? 0
            switch sort {
            case "name": return compareText(catalogue.characterName(a.key), catalogue.characterName(b.key))
            case "rarity": return rb != ra ? rb - ra : (b.level ?? 0) - (a.level ?? 0)
            default: return (b.level ?? 0) - (a.level ?? 0)
            }
        }
    }

    var body: some View {
        NavigationStack {
            Group {
                if model.data.characters.isEmpty {
                    NoScanView()
                } else if characters.isEmpty {
                    ContentUnavailableView(t("Aucun personnage trouvé"), image: "icon-search", description: Text(t("Essayez un autre nom ou un autre élément.")))
                } else {
                    ScrollView {
                        Text(tn(characters.count, "{n} personnage", "{n} personnages"))
                            .font(.subheadline).foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal)
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 160), spacing: 12)], spacing: 12) {
                            ForEach(characters) { character in
                                NavigationLink(value: character.key) { CharacterCard(character: character) }
                                    .buttonStyle(.plain)
                            }
                        }
                        .padding([.horizontal, .bottom])
                    }
                }
            }
            .screenBackground()
            .refreshable { await model.refresh() }
            .searchable(text: $search, prompt: t("Rechercher un personnage…"))
            .navigationTitle(t("Personnages"))
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button { editor = ArtifactEditTarget(characterKey: "", slotKey: "flower") } label: {
                        Text(t("+ Ajouter un artéfact"))
                    }
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Picker(t("Élément"), selection: $element) {
                            Text(t("Tous les éléments")).tag(Element?.none)
                            ForEach(Element.allCases) { Label($0.name, image: $0.symbol).tag(Element?.some($0)) }
                        }
                        Picker(t("Rareté"), selection: $rarity) {
                            Text(t("Toutes")).tag("")
                            Text(t("5 étoiles")).tag("5")
                            Text(t("4 étoiles")).tag("4")
                        }
                        Picker(t("Trier par"), selection: $sort) {
                            Text(t("Niveau")).tag("level")
                            Text(t("Rareté")).tag("rarity")
                            Text(t("Nom A → Z")).tag("name")
                        }
                    } label: {
                        Label(t("Filtres et tri"), image: "icon-search")
                    }
                }
            }
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
            .sheet(item: $editor) { ArtifactEditorView(target: $0) }
        }
    }
}

/// Vignette d'un personnage (CharacterCard du site).
struct CharacterCard: View {
    let character: Character
    @Environment(AppModel.self) private var model

    var body: some View {
        let reference = model.catalogue.characters[character.key]
        let equipment = characterEquipment(model.data, model.catalogue, character.key)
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
            Text("\(t("Nv.")) \(character.level ?? 1) · C\(character.constellation ?? 0)").font(.caption).foregroundStyle(.secondary)
            Loadout(equipment: equipment)
        }
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 16).fill(Theme.card))
        .contentShape(Rectangle())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }
}

/// Arme et 5 artéfacts en vignettes (Loadout du site) ; un carré pointillé marque ce que le scan n'a pas identifié.
struct Loadout: View {
    let equipment: CharacterLoadout

    var body: some View {
        let weapon = equipment.weapon
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                thumb(weapon, size: 34)
                VStack(alignment: .leading, spacing: 1) {
                    Text(weapon?.name ?? t("Arme non identifiée")).font(.caption.bold()).lineLimit(1)
                    if let weapon {
                        Text("\(t("Niv. {level}", ["level": weapon.level ?? 1])) · R\(weapon.weapon?.refinement ?? 1)").font(.caption2).foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
            }
            HStack(spacing: 4) {
                ForEach(slotOrder, id: \.self) { slot in
                    let item = equipment.slots[slot]?.first
                    VStack(spacing: 2) {
                        thumb(item, size: 26)
                        Text(item.map { "+\($0.level ?? 0)" } ?? "—").font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                    }
                    .frame(maxWidth: .infinity)
                }
            }
        }
        .padding(8)
        .background(RoundedRectangle(cornerRadius: 10).fill(Color.primary.opacity(0.05)))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel([weapon?.name ?? t("Arme non identifiée"), t("{n}/5 emplacements identifiés", ["n": equipment.identifiedSlots])].joined(separator: ", "))
    }

    @ViewBuilder private func thumb(_ item: InventoryItem?, size: CGFloat) -> some View {
        if let item {
            RemoteImage(path: item.image)
                .frame(width: size, height: size)
                .background(Theme.rarity(item.rarity).opacity(0.55))
                .clipShape(RoundedRectangle(cornerRadius: 6))
        } else {
            RoundedRectangle(cornerRadius: 6).strokeBorder(style: StrokeStyle(lineWidth: 1, dash: [3]))
                .foregroundStyle(.secondary)
                .frame(width: size, height: size)
        }
    }
}

/// Ce que l'éditeur d'artéfacts doit ouvrir : personnage, emplacement et éventuelle pièce à corriger.
struct ArtifactEditTarget: Identifiable {
    var characterKey: String
    var slotKey: String
    var initial: Artifact?
    var initialSource: String?
    let id = UUID()
}

/// Fiche d'un personnage (web/components/CharacterDetails.jsx, UpgradeGuide.jsx, CharacterEquipment.jsx).
struct CharacterDetailView: View {
    let key: String
    @Environment(AppModel.self) private var model
    @State private var editor: ArtifactEditTarget?

    var body: some View {
        let catalogue = model.catalogue, data = model.data
        let reference = catalogue.characters[key]
        if let character = data.characters.first(where: { $0.key == key }) {
            let equipment = characterEquipment(data, catalogue, key)
            List {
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
                                    Text("\(t(elementName(reference?.element))) · \(t("{n} ÉTOILES", ["n": reference?.rarity ?? 0]))").font(.caption.bold()).foregroundStyle(Theme.gold)
                                }
                                Text(reference?.name ?? key).font(.title2.bold())
                                Text(t("Niveau {level} · Constellation {c}", ["level": character.level ?? 1, "c": character.constellation ?? 0]))
                                    .font(.subheadline).foregroundStyle(.secondary)
                            }
                        }
                        .padding(.vertical, 4)
                        .accessibilityElement(children: .combine)
                        HStack {
                            ForEach(Array(zip(talentNames, ["Attaque normale", "Compétence", "Déchaînement"])), id: \.0) { name, label in
                                VStack(spacing: 2) {
                                    Text("\(t("Nv.")) \(character.talent?[name] ?? 1)").font(.headline.monospacedDigit())
                                    Text(t(label)).font(.caption).foregroundStyle(.secondary).multilineTextAlignment(.center)
                                }
                                .frame(maxWidth: .infinity)
                                .accessibilityElement(children: .combine)
                            }
                        }
                        .padding(.vertical, 4)
                        Button {
                            FarmSettings.focus(on: key)
                            model.tab = .home
                        } label: {
                            Label(t("Farmer pour {name}", ["name": reference?.name ?? key]), image: "icon-calendar")
                        }
                        .frame(minHeight: 44)
                    } footer: {
                        Text(t("Aptitudes de base relevées, avant bonus de constellation."))
                    }

                    GuideSections(character: character)
                    StatsSection(pieces: equipment.pieces)
                    EquipmentSections(characterKey: key, equipment: equipment) { slot, item in
                        editor = ArtifactEditTarget(characterKey: key, slotKey: slot, initial: item,
                                                    initialSource: model.account?.manualArtifacts.first { $0.id == item?.manualId }?.source)
                    }
                }
                .cardRows()
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .navigationTitle(reference?.name ?? key)
            .navigationBarTitleDisplayMode(.inline)
            .sheet(item: $editor) { ArtifactEditorView(target: $0) }
            .task { await model.loadPlanner(); await model.loadSimMetadata() }
        } else {
            ContentUnavailableView(t("Personnage absent du relevé"), image: "icon-info",
                                   description: Text(t("Retournez à la collection pour choisir un personnage importé.")))
        }
    }
}

/// Guide d'amélioration et matériaux jusqu'au niveau 90 (UpgradeGuide.jsx).
private struct GuideSections: View {
    let character: Character
    @Environment(AppModel.self) private var model
    private let levels = [3: ("Priorité", Theme.urgent), 2: ("Ensuite", Theme.gold), 1: ("Bonus", Theme.mint)]

    var body: some View {
        let catalogue = model.catalogue
        if let planner = model.planner {
            let guide = upgradeGuide(character, model.data, catalogue, planner)
            Section {
                if let book = guide.book {
                    Label(book.today ? t("Livres d’aptitude disponibles aujourd’hui") : t("Livres : {days}", ["days": daysLabel(book.info)]), image: "icon-calendar")
                        .font(.subheadline).foregroundStyle(book.today ? Theme.mint : .secondary)
                }
                if guide.steps.isEmpty {
                    Text(t("Personnage au maximum de ce que vos relevés permettent de mesurer. Prochaine étape : améliorer les sous-statistiques en farmant les artéfacts."))
                }
                ForEach(Array(guide.steps.enumerated()), id: \.offset) { _, step in
                    let level = levels[step.priority] ?? ("Bonus", Theme.mint)
                    VStack(alignment: .leading, spacing: 4) {
                        Pill(text: "\(t(level.0)) · \(t(step.area))", color: level.1)
                        Text(t(step.title)).font(.headline)
                        Text(t(step.text)).font(.subheadline).foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 2)
                    .accessibilityElement(children: .combine)
                }
            } header: {
                Text(t("Ce qui fera progresser {name}", ["name": catalogue.characterName(character.key)]))
            }
            Section {
                if guide.missing.isEmpty {
                    Text(guide.needs > 0 ? t("Vous avez déjà tous les matériaux nécessaires.") : t("Aucun coût restant connu pour ce personnage."))
                        .foregroundStyle(.secondary)
                } else {
                    Text(t("{n} matériau(x) manquant(s) d’après votre dernier scan · {mora} Mora au total (hors EXP de personnage).",
                           ["n": guide.missing.count, "mora": number(guide.mora)]))
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                ForEach(guide.missing) { m in
                    HStack(spacing: 12) {
                        RemoteImage(path: m.image).frame(width: 36, height: 36)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(m.name).font(.subheadline.bold())
                            Text("\(number(m.owned)) / \(number(m.count)) · \(t("manque {n}", ["n": number(m.missing)]))").font(.caption).foregroundStyle(.secondary)
                            if let farm = m.farm { Text(daysLabel(farm)).font(.caption).foregroundStyle(openOn(farm, weekday()) ? Theme.mint : .secondary) }
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            } header: {
                Text(t("Matériaux jusqu’au niveau 90 et aptitudes 10/10/10"))
            } footer: {
                Text(t("Coûts et jours des donjons : genshin-db (novembre 2026). Les quantités possédées viennent des onglets matériaux scannés ; un matériau non scanné compte comme 0."))
            }
        } else {
            Section { ProgressView(t("Chargement du guide d’amélioration…")) }
        }
    }
}

/// Statistiques apportées par les artéfacts relevés (statistique principale selon rareté et niveau, plus sous-statistiques).
private struct StatsSection: View {
    let pieces: [Artifact]
    @Environment(AppModel.self) private var model

    var body: some View {
        if let metadata = model.simMetadata, !pieces.isEmpty {
            let totals = artifactTotals(pieces, metadata)
            Section {
                ForEach(totals, id: \.key) { s in
                    LabeledContent(statName(s.key), value: statValue(s.key, s.key.hasSuffix("_") ? s.value * 100 : s.value))
                        .foregroundStyle(s.key.hasPrefix("crit") ? Theme.gold : .primary)
                }
            } header: {
                Text(t("Statistiques des artéfacts"))
            } footer: {
                Text(t("Somme des statistiques principales et secondaires des pièces relevées, hors personnage, arme et passifs. Le site ne calcule pas de statistiques finales."))
            }
        }
    }
}

/// Arme et artéfacts (CharacterEquipment.jsx), chaque pièce modifiable.
private struct EquipmentSections: View {
    let characterKey: String
    let equipment: CharacterLoadout
    let onEdit: (String, Artifact?) -> Void
    @Environment(AppModel.self) private var model

    var body: some View {
        let cv = equipment.pieces.reduce(0) { $0 + critValue($1) }
        Section {
            if equipment.weapons.isEmpty {
                Label(t("Arme non identifiée"), image: "icon-sword").foregroundStyle(.secondary)
            }
            ForEach(equipment.weapons) { item in
                HStack(spacing: 12) {
                    RemoteImage(path: item.image).frame(width: 48, height: 48)
                        .background(Theme.rarity(item.rarity).opacity(0.4)).clipShape(RoundedRectangle(cornerRadius: 10))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(t(item.weaponType ?? "")).font(.caption).foregroundStyle(.secondary)
                        HStack(spacing: 6) {
                            Text(item.name).font(.headline)
                            if item.lock { Icon("icon-lock", size: 12).foregroundStyle(.secondary).accessibilityLabel(t("Arme verrouillée")) }
                        }
                        Text("\(t("Niv. {n}", ["n": item.level ?? 1])) · R\(item.weapon?.refinement ?? 1)").font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .accessibilityElement(children: .combine)
            }
            if !equipment.sets.isEmpty {
                ForEach(equipment.sets, id: \.key) { set in
                    HStack {
                        RemoteImage(path: set.image).frame(width: 28, height: 28)
                        Text(set.name).font(.subheadline)
                        Spacer()
                        Text(tn(set.count, "{n} pièce", "{n} pièces")).font(.subheadline.bold())
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        } header: {
            Text(t("Arme et artéfacts"))
        } footer: {
            Text(equipment.sets.isEmpty ? "" : t("Les bonus actifs ne sont pas déduits de ces relevés."))
        }

        Section {
            if equipment.ambiguous {
                Label(t("Plusieurs objets sont associés au même emplacement. Les relevés peuvent contenir d’anciens équipements ; tous sont affichés, sans en choisir un à votre place."), image: "icon-info")
                    .font(.caption).foregroundStyle(Theme.urgent)
            }
            ForEach(slotOrder, id: \.self) { slot in
                let items = equipment.slots[slot] ?? []
                if items.isEmpty {
                    Button { onEdit(slot, nil) } label: {
                        HStack {
                            Icon("icon-flower", size: 18).foregroundStyle(.secondary)
                            VStack(alignment: .leading) {
                                Text(t(["flower", "plume", "goblet", "circlet"].contains(slot) ? "{slot} non identifiée" : "{slot} non identifié", ["slot": slotName(slot)]))
                                    .foregroundStyle(.secondary)
                                Text(t("Ajouter un artéfact")).font(.subheadline.bold()).foregroundStyle(Theme.gold)
                            }
                            Spacer()
                            Text("+").font(.title3).foregroundStyle(Theme.gold).accessibilityHidden(true)
                        }
                        .frame(minHeight: 44)
                    }
                }
                ForEach(items) { item in
                    if let a = item.artifact {
                        VStack(alignment: .leading, spacing: 6) {
                            HStack(alignment: .top, spacing: 12) {
                                RemoteImage(path: item.image).frame(width: 48, height: 48)
                                    .background(Theme.rarity(item.rarity).opacity(0.4)).clipShape(RoundedRectangle(cornerRadius: 10))
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("\(slotName(slot)) · \(item.setName)").font(.caption).foregroundStyle(.secondary)
                                    HStack(spacing: 6) {
                                        Text("\(statName(a.mainStatKey)) +\(a.level ?? 0)").font(.headline)
                                        if item.lock { Icon("icon-lock", size: 12).foregroundStyle(.secondary).accessibilityLabel(t("Pièce verrouillée")) }
                                    }
                                    if a.manualId != nil { Pill(text: t("Saisie manuelle"), color: Theme.mint) }
                                }
                                Spacer()
                                CvBadge(artifact: a, large: true)
                            }
                            Substats(stats: a.substats ?? []).font(.subheadline)
                            Button(t("Modifier")) { onEdit(slot, a) }
                                .font(.subheadline.bold())
                                .accessibilityLabel(t("Modifier {slot} {name}", ["slot": slotName(slot).lowercased(), "name": item.name]))
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
        } header: {
            Text(t("Artéfacts"))
        } footer: {
            Text(t("{n}/5 emplacements identifiés · CV total {cv}", ["n": equipment.identifiedSlots, "cv": decimal(cv)]) + ". "
                 + t("D’après vos relevés. Un emplacement non identifié ne signifie pas qu’il est vide dans le jeu."))
        }
    }
}
