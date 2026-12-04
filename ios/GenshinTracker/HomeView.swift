import SwiftUI

/// Accueil : la Vue d'ensemble du site (web/components/Overview.jsx, Resources.jsx, FarmToday.jsx).
struct HomeView: View {
    @Environment(AppModel.self) private var model
    @State private var farm = FarmSettings()

    var body: some View {
        NavigationStack {
            Group {
                if model.data.characters.isEmpty && model.data.materials.isEmpty {
                    List {
                        header
                        AccountBanners()
                        Section { NoScanView().listRowBackground(Color.clear) }
                    }
                } else {
                    content
                }
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .refreshable { await model.refresh() }
            .navigationTitle(t("Accueil"))
            .toolbar { ToolbarItem(placement: .topBarTrailing) { LanguageMenu() } }
            .navigationDestination(for: String.self) { CharacterDetailView(key: $0) }
            .task { await model.loadPlanner() }
        }
    }

    private var content: some View {
        let data = model.data, catalogue = model.catalogue
        let plan = model.planner.map { farm.plan(data, catalogue, $0, model.teams) }
        return List {
            header
            AccountBanners()
            CurrenciesSection()
            TodaySection(plan: plan, planDay: farm.day)
            if data.materials["Primogem"] != nil { WishesSection() }
            if let planner = model.planner, !data.characters.isEmpty {
                FarmPlanSection(farm: $farm, planner: planner, plan: plan!)
            }
            SummarySection(data: data)
            if !data.characters.isEmpty {
                CompanionsSection()
                TipsSection(tips: progressionTips(data))
                ForgottenSection()
            }
            KameraSection()
        }
    }

    private var header: some View {
        Section {
            VStack(alignment: .leading, spacing: 6) {
                Text(t("Bonjour, {name}", ["name": model.account?.user?.name ?? t("voyageur")])).font(.title2.bold())
                let profile = model.data.profile
                let facts = [profile?.nickname, profile?.adventureRank.map { t("Rang d’aventure") + " \($0)" },
                             profile?.worldLevel.map { t("Niveau du monde") + " \($0)" },
                             profile?.uid.map { "UID \($0)" }].compactMap { $0 }
                if !facts.isEmpty { Text(facts.joined(separator: " · ")).font(.subheadline).foregroundStyle(.secondary) }
                if let at = model.data.updatedAt {
                    Label(t("Dernier relevé {date}", ["date": relative(at) ?? when(at)]), image: "icon-clock").font(.footnote).foregroundStyle(.secondary)
                }
            }
            .padding(.vertical, 4)
            .accessibilityElement(children: .combine)
        }
        .listRowBackground(Color.clear)
    }
}

/// Bandeaux du site : relevé à vérifier, e-mail manquant, fin d'essai (statut seulement, sans achat).
struct AccountBanners: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let account = model.account
        let latest = account?.scans.first
        let attention = latest.map { s in s.report.errorCount > 0 || !s.report.partialCharacters.isEmpty || s.applied.values.contains { ["empty_scan", "preserved_previous"].contains($0) } } ?? false
        if attention, let s = latest {
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("Le dernier relevé demande une vérification")).font(.headline)
                    Text(([s.counts["characters"] == 0 ? t("Aucun personnage valide reçu.") : nil,
                           s.report.errorCount > 0 ? tn(s.report.errorCount, "{n} erreur de lecture.", "{n} erreurs de lecture.") : nil,
                           s.report.partialCharacters.isEmpty ? nil : tn(s.report.partialCharacters.count, "{n} personnage incomplet.", "{n} personnages incomplets.")]
                        .compactMap { $0 } + [t("Vos données précédentes ont été conservées là où le relevé était incomplet.")]).joined(separator: " "))
                        .font(.subheadline).foregroundStyle(.secondary)
                    Button(t("Voir les détails et les étapes")) { model.tab = .more; model.morePath = [.sync] }
                }
            }
            .listRowBackground(Theme.urgent.opacity(0.12))
        }
        if account?.user?.email == nil {
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("Ajoutez votre adresse e-mail")).font(.headline)
                    Text(t("Elle permet de récupérer votre mot de passe et de recevoir vos factures.")).font(.subheadline).foregroundStyle(.secondary)
                    Button(t("Ajouter mon e-mail")) { model.tab = .more; model.morePath = [.settings] }
                }
            }
            .cardRows()
        }
        if let billing = account?.billing, billing.trial == true, let ends = parseDate(billing.trialEnds) {
            let left = max(0, Int((ends.timeIntervalSinceNow / 86400).rounded(.up)))
            if left <= 5 {
                Section {
                    Label(tn(left, "Essai gratuit · {n} jour restant", "Essai gratuit · {n} jours restants"), image: "icon-clock")
                        .font(.subheadline.bold())
                }
                .cardRows()
            }
        }
    }
}

/// Bande des monnaies (Resources.jsx Currencies), avec la jauge de la réserve de moras.
private struct CurrenciesSection: View {
    @Environment(AppModel.self) private var model
    private let items = [("Primogem", "Primogemmes"), ("IntertwinedFate", "Pierres de la fatalité"), ("AcquaintFate", "Pierres de la destinée"),
                         ("MasterlessStarglitter", "Astéries libres"), ("MasterlessStardust", "Astrions libres"), ("Mora", "Moras")]

    var body: some View {
        let materials = model.data.materials
        let floor = moraFloor(adventureRank: model.data.profile?.adventureRank)
        if items.contains(where: { materials[$0.0] != nil }) {
            Section(t("Monnaies du compte")) {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 140), spacing: 12)], spacing: 12) {
                    ForEach(items, id: \.0) { key, label in
                        let value = materials[key]
                        HStack(alignment: .top, spacing: 10) {
                            RemoteImage(path: "/assets/materials/\(key).png").frame(width: 32, height: 32)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(value.map(number) ?? "—").font(.headline.monospacedDigit())
                                Text(t(label)).font(.caption).foregroundStyle(.secondary).lineLimit(2)
                                if key == "Primogem", let value, value >= 160 {
                                    Text(t(value < 320 ? "≈ {n} vœu" : "≈ {n} vœux", ["n": number(value / 160)])).font(.caption2).foregroundStyle(Theme.gold)
                                }
                                if key == "Mora", let value {
                                    Gauge(value: Double(value) / Double(floor), color: value < floor / 4 ? Theme.urgent : Theme.gold)
                                    Text("\(t("Conseillé")) \(number(floor))")
                                        .font(.caption2).foregroundStyle(.secondary)
                                }
                            }
                            Spacer(minLength: 0)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
                .padding(.vertical, 6)
            }
            .cardRows()
        }
    }
}

/// « À faire aujourd'hui » : urgences des monnaies et priorités choisies dans le plan de farm (Resources.jsx Today).
private struct TodaySection: View {
    let plan: FarmPlanResult?
    let planDay: Int
    @Environment(AppModel.self) private var model

    var body: some View {
        let tasks = todayTasks(data: model.data, prefs: model.prefs, catalogue: model.catalogue, planner: model.planner, plan: plan, planDay: planDay)
        let urgent = tasks.filter { $0.level == .urgent }.count, important = tasks.count - urgent
        Section {
            ForEach(tasks) { task in TaskRow(task: task) }
            if plan != nil && !tasks.contains(where: \.chosen) {
                Label(t("Choisissez vos donjons, boss ou artéfacts avec « Mettre en priorité » dans le plan de farm : ils s’afficheront ici chaque jour où ils sont ouverts."), image: "icon-star")
                    .font(.subheadline).foregroundStyle(.secondary)
            } else if tasks.isEmpty {
                Label(t("Rien d’urgent aujourd’hui."), image: "icon-check").foregroundStyle(.secondary)
            }
        } header: {
            HStack {
                Text(t("À faire aujourd’hui"))
                Spacer()
                if urgent > 0 { Pill(text: tn(urgent, "{n} urgent", "{n} urgents"), color: Theme.urgent) }
                if important > 0 { Pill(text: tn(important, "{n} priorité", "{n} priorités")) }
            }
        } footer: {
            Text(t("Nouvelle journée à 4 h, heure du serveur"))
        }
        .cardRows()
    }
}

private struct TaskRow: View {
    let task: TodayTask
    @Environment(AppModel.self) private var model

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .top, spacing: 12) {
                Group {
                    if let image = task.image { RemoteImage(path: image) } else { Icon(task.icon ?? "icon-star", size: 24).foregroundStyle(Theme.gold) }
                }
                .frame(width: 32, height: 32)
                VStack(alignment: .leading, spacing: 4) {
                    HStack(alignment: .firstTextBaseline) {
                        Text(t(task.title)).font(.headline)
                        Spacer()
                        Pill(text: task.chosen ? t("Votre priorité") : task.level == .urgent ? t("Urgent") : t("Priorité"),
                             color: task.level == .urgent ? Theme.urgent : Theme.gold)
                    }
                    if let badge = task.badge { Pill(text: t(badge), color: Theme.mint) }
                    if let sub = task.sub { Text(t(sub)).font(.subheadline).foregroundStyle(.secondary) }
                    if let text = task.text { Text(t(text)).font(.subheadline).foregroundStyle(.secondary) }
                    if let more = task.more { Text(more).font(.subheadline).foregroundStyle(.secondary) }
                    if let missing = task.missing { Text(t("Il manque {n} {name}", ["n": number(missing.count), "name": missing.name])).font(.caption.bold()) }
                    if !task.avoid.isEmpty {
                        Text(t("Évitez {list} : ennemis insensibles", ["list": task.avoid.map { t($0) }.joined(separator: currentLanguage == .en ? " and " : " et ")]))
                            .font(.caption).foregroundStyle(Theme.urgent)
                    }
                    if let e = estimateText(task.estimate) { Text(e).font(.caption).foregroundStyle(Theme.mint) }
                    if !task.who.isEmpty { WhoRow(keys: task.who, limit: 8) }
                }
            }
            .accessibilityElement(children: .combine)
            if task.shop {
                Button(t("C’est fait pour ce mois")) { Task { await model.savePrefs(["shopDone": monthKey()]) } }
                    .buttonStyle(.bordered)
                    .frame(minHeight: 44)
            }
        }
        .padding(.vertical, 4)
    }
}

/// « Pour » suivi des portraits des personnages concernés.
struct WhoRow: View {
    let keys: [String]
    var limit = 6
    @Environment(AppModel.self) private var model

    var body: some View {
        HStack(spacing: 4) {
            Text(t("Pour")).font(.caption.italic()).foregroundStyle(.secondary)
            ForEach(keys.prefix(limit), id: \.self) { Portrait(key: $0, size: 24) }
            if keys.count > limit { Text("+\(keys.count - limit)").font(.caption2).foregroundStyle(.secondary) }
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(t("Pour") + " " + keys.map(model.catalogue.characterName).joined(separator: ", "))
    }
}

/// Résumé de la prévision (le détail est dans Plus › Primos).
private struct WishesSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let prefs = model.prefs, banners = nextBanners()
        let target = targetDate(prefs.target, banners: banners)
        let stock = PrimoStock.current(model.data)
        let f = forecast(primos: stock.primos, fates: stock.fates, target: target, settings: prefs.sources ?? [:])
        Section(t("Vos vœux à venir")) {
            Button { model.tab = .more; model.morePath = [.primos] } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(t("≈ {n} vœux", ["n": number(f.wishes)])).font(.title2.bold()).foregroundStyle(Theme.gold)
                        Text(tn(f.days, "D’ici le {date} · dans {n} jour", "D’ici le {date} · dans {n} jours", ["date": longDate(target, year: false)]))
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    Spacer()
                    Icon("icon-chevron", size: 14).foregroundStyle(.tertiary).accessibilityHidden(true)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint(t("Prévision de primogemmes"))
        }
        .cardRows()
    }
}

private struct SummarySection: View {
    let data: GameData
    @Environment(AppModel.self) private var model

    var body: some View {
        Section(t("Votre compte")) {
            Grid(horizontalSpacing: 12, verticalSpacing: 12) {
                GridRow {
                    stat("icon-users", data.characters.count, "Personnages") { model.tab = .characters }
                    stat("icon-sword", data.weapons.count, "Armes") { model.tab = .inventory }
                }
                GridRow {
                    stat("icon-flower", data.artifacts.count, "Artéfacts") { model.tab = .inventory }
                    stat("icon-box", data.materials.count, "Matériaux") { model.tab = .inventory }
                }
            }
            .padding(.vertical, 6)
            HStack {
                ForEach(Element.allCases) { element in
                    let count = data.characters.filter { model.catalogue.element(of: $0.key) == element }.count
                    VStack(spacing: 4) {
                        Icon(element.symbol, size: 22).foregroundStyle(Color(hex: element.hex))
                        Text("\(count)").font(.footnote.monospacedDigit().bold())
                    }
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(element.name) : \(count)")
                }
            }
            LabeledContent(t("Artéfacts 5★"), value: number(data.artifacts.filter { $0.rarity == 5 }.count))
            LabeledContent(t("Armes équipées"), value: number(data.weapons.filter { !($0.location ?? "").isEmpty }.count))
            LabeledContent(t("Sets relevés"), value: number(Set(data.artifacts.map(\.setKey)).count))
        }
        .cardRows()
    }

    private func stat(_ symbol: String, _ count: Int, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Icon(symbol, size: 22).foregroundStyle(Theme.gold).frame(width: 24).accessibilityHidden(true)
                VStack(alignment: .leading) {
                    Text(data.updatedAt == nil ? "—" : number(count)).font(.headline.monospacedDigit())
                    Text(t(label)).font(.caption).foregroundStyle(.secondary)
                }
                Spacer(minLength: 0)
            }
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
    }
}

/// Aperçu des personnages les plus avancés (Overview.jsx, « Vos compagnons de voyage »).
private struct CompanionsSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let top = stableSorted(model.data.characters) { ($1.level ?? 0) - ($0.level ?? 0) }.prefix(8)
        Section {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 12) {
                    ForEach(Array(top)) { c in
                        NavigationLink(value: c.key) { CharacterCard(character: c).frame(width: 112) }.buttonStyle(.plain)
                    }
                }
                .padding(.vertical, 6)
            }
            .listRowInsets(EdgeInsets(top: 0, leading: 12, bottom: 0, trailing: 12))
            Button(t("Tous les personnages ↗")) { model.tab = .characters }.frame(minHeight: 44)
        } header: {
            Text(t("Vos compagnons de voyage"))
        }
        .cardRows()
    }
}

private struct TipsSection: View {
    let tips: [ProgressTip]
    @Environment(AppModel.self) private var model

    var body: some View {
        Section(t("Pistes de progression")) {
            if tips.isEmpty {
                Text(t("Rien d’urgent d’après vos relevés : vos personnages avancés ont aptitudes et artéfacts à jour.")).font(.subheadline).foregroundStyle(.secondary)
            }
            ForEach(tips) { tip in
                NavigationLink(value: tip.key) {
                    HStack(spacing: 12) {
                        Portrait(key: tip.key, size: 40)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(model.catalogue.characterName(tip.key)).font(.headline)
                            Text(t(tip.text)).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                }
            }
        }
        .cardRows()
    }
}

/// « Trésors oubliés » : artéfacts 5★ non équipés au-dessus de 25 de valeur CRIT.
private struct ForgottenSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let items = forgottenArtifacts(model.data)
        Section(t("Trésors oubliés")) {
            if items.isEmpty { Text(t("Aucun artéfact 5★ non équipé au-dessus de 25 de valeur CRIT.")).font(.subheadline).foregroundStyle(.secondary) }
            ForEach(Array(items.enumerated()), id: \.offset) { _, a in
                HStack(spacing: 12) {
                    RemoteImage(path: model.catalogue.artifactImage(a)).frame(width: 36, height: 36)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("\(model.catalogue.setName(a.setKey)) · +\(a.level ?? 0)").font(.headline)
                        Text(t("Artéfact 5★ sans propriétaire identifié")).font(.caption).foregroundStyle(.secondary)
                    }
                    Spacer()
                    CvBadge(artifact: a)
                }
                .accessibilityElement(children: .combine)
            }
        }
        .cardRows()
    }
}

/// « Le lien avec votre compte » et « Dernières synchronisations ».
private struct KameraSection: View {
    @Environment(AppModel.self) private var model

    var body: some View {
        let devices = model.account?.devices ?? [], scans = model.account?.scans ?? []
        Section {
            LabeledContent(t("Appareil"), value: devices.first?.name ?? t("À connecter"))
            LabeledContent(t("Dernier envoi"), value: when(devices.first?.lastSeen))
            Button { model.tab = .more; model.morePath = [.sync] } label: {
                Label(devices.isEmpty ? t("Associer un appareil") : t("Associer un autre appareil"), image: "icon-link")
            }
            .frame(minHeight: 44)
            ForEach(scans.prefix(3)) { ScanRow(scan: $0, details: false) }
            if scans.isEmpty { Label(t("Vos prochains scans écriront la suite de ce carnet."), image: "icon-clock").font(.subheadline).foregroundStyle(.secondary) }
        } header: {
            Text(t("Le lien avec votre compte"))
        } footer: {
            Text(t("Application Kamera FR pour Windows"))
        }
        .cardRows()
    }
}
