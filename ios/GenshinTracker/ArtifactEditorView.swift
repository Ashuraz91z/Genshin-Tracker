import SwiftUI

/// Ajouter ou corriger un artéfact (web/components/ArtifactEditor.jsx) : POST /api/manual-artifacts.
/// Les corrections restent séparées des scans ; « Annuler la correction manuelle » les retire (DELETE).
struct ArtifactEditorView: View {
    let target: ArtifactEditTarget
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    @State private var owner = ""
    @State private var slotKey = "flower"
    @State private var mode = "catalogue"
    @State private var search = ""
    @State private var selected = ""
    @State private var source: String?
    @State private var rarity = 5
    @State private var level = 0
    @State private var main = "hp"
    @State private var subs = Array(repeating: SubDraft(), count: 4)
    @State private var locked = false
    @State private var start = 3
    @State private var busy = false
    @State private var error = ""
    @State private var ready = false

    var body: some View {
        let catalogue = model.catalogue
        let set = catalogue.artifacts[selected]
        let rarities = set?.rarities ?? (set.map { [$0.rarity ?? 5] } ?? [5, 4, 3, 2, 1])
        let rolls = rollCheck(subs, rarity: rarity, level: level, start: start)
        let up = upgradeCount(level), cap = boostBudget(level, start), unlock = up - cap, lines = activeLines(level, start)
        let boosts = subs.reduce(0) { $0 + boostsOf($1) }
        let range = startLines[rarity] ?? (0, 0)
        let mainValue = model.simMetadata?.mainStats[String(rarity)]?[main].flatMap { level < $0.count ? $0[level] : nil }

        NavigationStack {
            Form {
                Section {
                    Picker(t("Personnage"), selection: $owner) {
                        Text(t("Choisir un personnage…")).tag("")
                        ForEach(ownerOptions(), id: \.0) { Text($0.1).tag($0.0) }
                    }
                    Picker(t("Emplacement"), selection: Binding(get: { slotKey }, set: { next in
                        slotKey = next; selected = ""; source = nil; main = mainStats[next]![0]; subs = Array(repeating: SubDraft(), count: 4)
                    })) {
                        ForEach(slotOrder, id: \.self) { Text(slotName($0)).tag($0) }
                    }
                } header: {
                    Text(t("COMPLÉTER SON ÉQUIPEMENT"))
                } footer: {
                    Text(t("Puis choisissez la pièce dans le catalogue du jeu ou dans votre inventaire. Les corrections restent séparées de vos scans."))
                }
                .cardRows()

                Section {
                    Picker(t("Source"), selection: $mode) {
                        Text(t("Catalogue du jeu")).tag("catalogue")
                        Text(t("Mon inventaire")).tag("inventory")
                    }
                    .pickerStyle(.segmented)
                    TextField(t("Rechercher un set ou une pièce…"), text: $search)
                        .textInputAutocapitalization(.never)
                    ScrollView(.horizontal) {
                        LazyHStack(spacing: 10) {
                            if mode == "catalogue" {
                                ForEach(catalogueSets(), id: \.key) { entry in
                                    pieceButton(image: entry.piece.image, title: entry.piece.name ?? entry.key, subtitle: entry.set.name ?? entry.key,
                                                selected: selected == entry.key && source == nil) { chooseSet(entry.key) }
                                }
                            } else {
                                ForEach(Array(existing().enumerated()), id: \.offset) { _, a in
                                    pieceButton(image: catalogue.artifactImage(a), title: "\(catalogue.pieceName(a) ?? a.setKey) · +\(a.level ?? 0)",
                                                subtitle: "\(t("{n} étoiles", ["n": a.rarity ?? 0])) · \(a.location.flatMap { $0.isEmpty ? nil : catalogue.characterName($0) } ?? t("Sans personnage identifié"))",
                                                selected: source == artifactIdentity(a)) { chooseExisting(a) }
                                }
                            }
                        }
                        .padding(.vertical, 4)
                    }
                    .frame(height: 132)
                    if (mode == "catalogue" ? catalogueSets().count : existing().count) == 0 {
                        Text(t("Aucune pièce trouvée. Essayez le catalogue du jeu.")).foregroundStyle(.secondary)
                    }
                } header: {
                    Text(t("Pièces disponibles"))
                }
                .cardRows()

                Section {
                    Picker(t("Rareté"), selection: Binding(get: { rarity }, set: { r in
                        rarity = r; start = (startLines[r] ?? (0, 0)).0; level = min(level, maxArtifactLevel(r))
                    })) {
                        ForEach(rarities, id: \.self) { Text(t("{n} étoiles", ["n": $0])).tag($0) }
                    }
                    Stepper(value: $level, in: 0...maxArtifactLevel(rarity)) {
                        LabeledContent(t("Niveau"), value: "+\(level)")
                    }
                    Picker(t("Lignes au départ"), selection: $start) {
                        ForEach(range.0...range.1, id: \.self) { n in
                            Text(t("{n} lignes", ["n": n]) + (n == 3 && rarity == 5 ? t(" (4e grisée, activée à +4)") : "")).tag(n)
                        }
                    }
                    Picker(t("Statistique principale"), selection: Binding(get: { main }, set: { next in
                        main = next; subs = subs.map { $0.key == next ? SubDraft() : $0 }
                    })) {
                        ForEach(mainStats[slotKey] ?? [], id: \.self) { Text(statName($0)).tag($0) }
                    }
                    if let mainValue {
                        Text(t("Valeur principale : {v} · calculée selon le niveau et la rareté",
                               ["v": decimal(mainValue * (main.hasSuffix("_") ? 100 : 1)) + (main.hasSuffix("_") ? " %" : "")]))
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                .cardRows()

                Section {
                    ForEach(0..<4, id: \.self) { i in subRow(i, cap: cap, boosts: boosts) }
                } header: {
                    Text(t("Statistiques secondaires"))
                } footer: {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(t("Améliorations : {n}", ["n": up]) + " " + t("(niveau {n})", ["n": level])
                             + (unlock > 0 ? " · " + (unlock == 1 ? t("+4 active la 4e ligne") : t("{n} servent à activer des lignes", ["n": unlock])) : "")
                             + " · " + t("tirages répartis :") + " \(boosts) " + t("sur {n}", ["n": cap])
                             + (cap > boosts ? " · " + t("il en reste {n}", ["n": cap - boosts]) : "") + ". "
                             + t("Un tirage = une amélioration reçue par la ligne ; la valeur de départ n'en est pas un."))
                        if subs.contains(where: { !$0.key.isEmpty }) {
                            Text(rollMessage(rolls, cap: cap, lines: lines, boosts: boosts))
                                .foregroundStyle(rolls.ok == false ? Theme.urgent : rolls.ok == true ? Theme.mint : .secondary)
                        }
                        ForEach(subs.filter { !$0.key.isEmpty }, id: \.key) { s in
                            Text(t("{stat} · valeurs possibles : {values}", ["stat": statName(s.key),
                                                                            "values": rollTiers(s.key).map { decimal($0, digits: 2) }.joined(separator: " / ") + (s.key.hasSuffix("_") ? " %" : "")]))
                        }
                    }
                }
                .cardRows()

                Section {
                    Toggle(t("Pièce verrouillée"), isOn: $locked)
                    if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
                    Button {
                        Task { await submit() }
                    } label: {
                        Text(busy ? t("Enregistrement…") : owner.isEmpty ? t("Choisissez un personnage") : t("Enregistrer et équiper")).frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(busy || selected.isEmpty || owner.isEmpty)
                    if let id = target.initial?.manualId {
                        Button(t("Annuler la correction manuelle"), role: .destructive) {
                            Task {
                                busy = true
                                do { try await model.removeArtifact(id); dismiss() } catch { self.error = API.message(for: error); busy = false }
                            }
                        }
                        .disabled(busy)
                    }
                }
                .cardRows()
            }
            .screenBackground()
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("\(slotName(slotKey)) · \(owner.isEmpty ? t("personnage à choisir") : catalogue.characterName(owner))")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Fermer")) { dismiss() } } }
            .task { await model.loadSimMetadata() }
            .onAppear(perform: setUp)
        }
        .presentationDetents([.large])
        .accessibilityLabel(t("Ajouter ou corriger un artéfact"))
        .tint(Theme.gold)
    }

    private func setUp() {
        guard !ready else { return }
        ready = true
        let a = target.initial
        owner = target.characterKey
        slotKey = target.slotKey
        selected = a?.setKey ?? ""
        source = target.initialSource ?? (a != nil && a?.manualId == nil ? artifactIdentity(a!) : nil)
        rarity = a?.rarity ?? 5
        level = a?.level ?? 0
        main = a?.mainStatKey ?? mainStats[slotKey]![0]
        subs = (0..<4).map { i in (a?.substats ?? []).indices.contains(i) ? draft(a!.substats![i]) : SubDraft() }
        locked = a?.lock ?? false
        start = a?.startLines ?? (startLines[rarity] ?? (0, 0)).0
    }

    private func draft(_ s: Substat) -> SubDraft { SubDraft(key: s.key, value: s.value.map { String(format: "%.2f", $0) } ?? "", rolls: 1) }
    private func boostsOf(_ s: SubDraft) -> Int { s.key.isEmpty ? 0 : max(1, s.rolls) - 1 }

    /// Tous les personnages du jeu ; ceux du relevé d'abord.
    private func ownerOptions() -> [(String, String)] {
        let catalogue = model.catalogue, owned = Set(model.data.characters.map(\.key))
        let list = catalogue.characters.keys.map { key in (key, catalogue.characterName(key) + (owned.contains(key) ? "" : t(" (hors relevé)"))) }
        return list.sorted { a, b in
            let oa = owned.contains(a.0), ob = owned.contains(b.0)
            return oa != ob ? oa : compareText(a.1, b.1) < 0
        }
    }

    private func matches(_ text: String) -> Bool {
        search.isEmpty || text.lowercased(with: appLocale).contains(search.lowercased(with: appLocale))
    }

    private func catalogueSets() -> [(key: String, set: CatalogueSet, piece: CataloguePiece)] {
        model.catalogue.artifacts.compactMap { key, set in
            guard let piece = set.pieces?[slotKey], matches("\(set.name ?? "") \(piece.name ?? "")") else { return nil }
            return (key, set, piece)
        }
        .sorted { compareText($0.set.name ?? $0.key, $1.set.name ?? $1.key) < 0 }
    }

    private func existing() -> [Artifact] {
        model.data.artifacts.filter { a in
            a.slotKey == slotKey && a.manualId == nil && matches("\(model.catalogue.setName(a.setKey)) \(model.catalogue.pieceName(a) ?? "")")
        }
    }

    private func chooseSet(_ key: String) {
        selected = key; source = nil
        let ref = model.catalogue.artifacts[key]
        let allowed = ref?.rarities ?? [ref?.rarity ?? 5]
        if !allowed.contains(rarity) { let r = allowed.max() ?? 5; rarity = r; level = min(level, maxArtifactLevel(r)) }
    }

    private func chooseExisting(_ a: Artifact) {
        selected = a.setKey; source = artifactIdentity(a)
        rarity = a.rarity ?? 5; level = a.level ?? 0
        start = a.startLines ?? (startLines[rarity] ?? (0, 0)).0
        main = a.mainStatKey ?? main
        subs = (0..<4).map { i in (a.substats ?? []).indices.contains(i) ? draft(a.substats![i]) : SubDraft() }
        locked = a.lock ?? false
    }

    private func pieceButton(image: String?, title: String, subtitle: String, selected: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                RemoteImage(path: image).frame(width: 56, height: 56)
                Text(title).font(.caption.bold()).lineLimit(2).multilineTextAlignment(.center)
                Text(subtitle).font(.caption2).foregroundStyle(.secondary).lineLimit(2).multilineTextAlignment(.center)
            }
            .frame(width: 110, height: 124)
            .background(RoundedRectangle(cornerRadius: 12).strokeBorder(selected ? Theme.gold : Color.primary.opacity(0.12), lineWidth: selected ? 2 : 1))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }

    @ViewBuilder
    private func subRow(_ i: Int, cap: Int, boosts: Int) -> some View {
        let s = subs[i]
        VStack(alignment: .leading, spacing: 6) {
            Picker(t("Sous-statistique {n}", ["n": i + 1]), selection: Binding(get: { s.key }, set: { key in
                let rolls = subs[i].rolls
                subs[i] = SubDraft(key: key, value: key.isEmpty ? "" : String(format: "%.2f", (substatRolls[key] ?? 0) * Double(rolls)), rolls: rolls)
            })) {
                Text(t("Aucune")).tag("")
                ForEach(substatKeys.filter { k in k != main && !subs.enumerated().contains { $0.offset != i && $0.element.key == k } }, id: \.self) {
                    Text(statName($0)).tag($0)
                }
            }
            if !s.key.isEmpty {
                HStack {
                    Picker(t("Tirages {n}", ["n": i + 1]), selection: Binding(get: { boostsOf(s) }, set: { n in
                        let rolls = n + 1
                        subs[i].rolls = rolls
                        subs[i].value = String(format: "%.2f", (substatRolls[s.key] ?? 0) * Double(rolls))
                    })) {
                        ForEach(0...5, id: \.self) { n in
                            if n <= cap - (boosts - boostsOf(s)) || n == boostsOf(s) { Text(tn(n, "{n} tirage", "{n} tirages")).tag(n) }
                        }
                    }
                    .labelsHidden()
                    Spacer()
                    Picker(t("Valeur {n}", ["n": i + 1]), selection: $subs[i].value) {
                        ForEach(valueOptions(s), id: \.self) { v in
                            Text(decimal(Double(v) ?? 0, digits: 2) + (s.key.hasSuffix("_") ? " %" : "")).tag(v)
                        }
                    }
                    .labelsHidden()
                }
            }
        }
    }

    /// Valeurs exactes possibles pour le nombre de tirages (la valeur par défaut est le maximum).
    private func valueOptions(_ s: SubDraft) -> [String] {
        guard !s.key.isEmpty else { return s.value.isEmpty ? [] : [s.value] }
        let list = Array(Set(achievableValues(s.key, s.rolls).map { String(format: "%.2f", $0) })).sorted { Double($0)! < Double($1)! }
        return list.contains(s.value) || s.value.isEmpty ? list : list + [s.value]
    }

    private func rollMessage(_ r: RollCheck, cap: Int, lines: Int, boosts: Int) -> String {
        guard let ok = r.ok else { return t("Indiquez combien de tirages a reçus chaque sous-stat (0 à {n}).", ["n": cap]) }
        if ok { return t(cap > 1 ? "Cohérent : {cap} tirages répartis sur {lines} sous-stats." : "Cohérent : {cap} tirage répartis sur {lines} sous-stats.", ["cap": cap, "lines": lines]) }
        if let over = r.over { return t(cap > 1 ? "{stat} : {cap} tirages maximum sur une ligne." : "{stat} : {cap} tirage maximum sur une ligne.", ["stat": statName(over), "cap": cap]) }
        if r.lines != nil {
            return lines < subs.filter({ !$0.key.isEmpty }).count
                ? t("À ce niveau, il n'y a que {lines} sous-stats actives : la ligne grisée du jeu ne compte pas, laissez-la vide.", ["lines": lines])
                : t("À ce niveau, la pièce a {lines} sous-stats : ajoutez celle qui manque.", ["lines": lines])
        }
        if let bad = r.bad { return t("{stat} : sa valeur ne correspond pas à son nombre de tirages.", ["stat": statName(bad)]) }
        return t(boosts > 1 ? "{boosts} tirages répartis sur {cap} : {issue}." : "{boosts} tirage répartis sur {cap} : {issue}.",
                 ["boosts": boosts, "cap": cap, "issue": t(boosts < cap ? "il en manque" : "il y en a trop")])
    }

    private func submit() async {
        busy = true; error = ""
        var body: [String: Any] = ["characterKey": owner]
        body["source"] = source ?? NSNull()
        body["artifact"] = [
            "setKey": selected, "slotKey": slotKey, "rarity": rarity, "level": level, "mainStatKey": main,
            "substats": subs.filter { !$0.key.isEmpty }.map { ["key": $0.key, "value": Double($0.value.replacingOccurrences(of: ",", with: ".")) ?? 0, "rolls": $0.rolls] },
            "startLines": start, "lock": locked,
        ] as [String: Any]
        do {
            try await model.saveArtifact(body)
            model.flash(t("Artéfact enregistré."))
            dismiss()
        } catch {
            self.error = API.message(for: error)
        }
        busy = false
    }
}
