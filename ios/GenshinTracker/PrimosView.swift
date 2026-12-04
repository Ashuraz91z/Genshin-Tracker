import SwiftUI

/// Primogemmes et pierres de la fatalité (web/components/Primos.jsx, localStorage « gt-primos ») :
/// saisies à la main, remplacées une fois par le relevé suivant quand Kamera en apporte de nouvelles.
struct PrimoStock: Equatable {
    var primos = 0
    var fates = 0
    var scanAt: String?

    private static let key = "gt-primos"

    static func stored() -> PrimoStock {
        let d = UserDefaults.standard.dictionary(forKey: key) ?? [:]
        return PrimoStock(primos: d["primos"] as? Int ?? 0, fates: d["fates"] as? Int ?? 0, scanAt: d["scanAt"] as? String)
    }

    func save() {
        var d: [String: Any] = ["primos": primos, "fates": fates]
        if let scanAt { d["scanAt"] = scanAt }
        UserDefaults.standard.set(d, forKey: Self.key)
    }

    /// Valeurs à jour : un nouveau relevé des matériaux remplace la saisie manuelle une fois.
    static func current(_ data: GameData) -> PrimoStock {
        var stock = stored()
        let at = data.watermarks["materials"] ?? data.profile?.at
        if let at, stock.scanAt != at, data.materials["Primogem"] != nil || data.materials["IntertwinedFate"] != nil {
            stock.primos = data.materials["Primogem"] ?? stock.primos
            stock.fates = data.materials["IntertwinedFate"] ?? stock.fates
            stock.scanAt = at
            stock.save()
        }
        return stock
    }
}

/// Prévision de primogemmes. Pity, garantie, date visée et sources sont des réglages du compte (POST /api/prefs).
struct PrimosView: View {
    @Environment(AppModel.self) private var model
    @State private var draft = Draft()
    @State private var stock = PrimoStock()
    @State private var loaded = false
    @State private var saveTask: Task<Void, Never>?

    struct Draft: Equatable {
        var pity = 0
        var guaranteed = false
        var target = "b0"
        var sources: [String: SourcePref] = [:]

        init() {}
        init(_ prefs: Prefs) {
            pity = prefs.pity ?? 0
            guaranteed = prefs.guaranteed ?? false
            target = prefs.target ?? "b0"
            sources = prefs.sources ?? [:]
        }

        var payload: [String: Any] {
            ["pity": pity, "guaranteed": guaranteed, "target": target,
             "sources": sources.mapValues { source -> [String: Any] in
                 var row: [String: Any] = [:]
                 if let on = source.on { row["on"] = on }
                 if let amount = source.amount { row["amount"] = amount }
                 return row
             }]
        }
    }

    var body: some View {
        let banners = nextBanners()
        let target = targetDate(draft.target, banners: banners)
        let f = forecast(primos: stock.primos, fates: stock.fates, target: target, settings: draft.sources)
        let need = wishesToGuarantee(pity: draft.pity, guaranteed: draft.guaranteed)
        let up = featuredFor(target)

        Form {
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Text(t("≈ {n} vœux", ["n": number(f.wishes)])).font(.largeTitle.bold()).foregroundStyle(Theme.gold)
                    Label(tn(f.days, "D’ici le {date} · dans {n} jour", "D’ici le {date} · dans {n} jours", ["date": longDate(target, year: false)]),
                          image: "icon-calendar")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                .padding(.vertical, 6)
                .accessibilityElement(children: .combine)

                LabeledContent(t("Primogemmes actuelles"), value: number(stock.primos))
                ForEach(f.rows.filter { $0.on && $0.primos > 0 }) { row in
                    LabeledContent(t(row.source.name.replacingOccurrences(of: #" \(.*\)$"#, with: "", options: .regularExpression)),
                                   value: "+ \(number(row.primos))")
                }
                LabeledContent {
                    Text(number(f.totalPrimos) + (f.totalFates > 0 ? t(" + {n} pierres", ["n": number(f.totalFates)]) : "")).bold()
                } label: {
                    Text(t("Total")).bold()
                }
                Label(f.wishes >= need
                      ? t("5★ de la bannière garanti : il vous faut au pire {n} vœux.", ["n": need])
                      : t("Pas encore garanti : il faut au pire {need} vœux, il en manque {n}.", ["need": need, "n": need - f.wishes]),
                      image: f.wishes >= need ? "icon-check" : "icon-info")
                    .foregroundStyle(f.wishes >= need ? Theme.mint : .secondary)
            } header: {
                Text(t("Vos vœux à venir"))
            }
            .cardRows()

            Section {
                numberField(t("Primogemmes actuelles"), value: $stock.primos, range: 0...10_000_000)
                numberField(t("Pierres de la fatalité (roses)"), value: $stock.fates, range: 0...100_000)
                Stepper(value: $draft.pity, in: 0...89) {
                    LabeledContent(t("Pity actuelle (vœux depuis le dernier 5★)"), value: "\(draft.pity)")
                }
                Toggle(t("Prochain 5★ garanti (50/50 perdu la dernière fois)"), isOn: $draft.guaranteed)
                Picker(t("Jusqu’à"), selection: targetChoice(target: target)) {
                    ForEach(Array(banners.enumerated()), id: \.offset) { index, banner in
                        Text("\(index == 0 ? t("Prochaine bannière") : t(banner.label)) · \(longDate(banner.date, year: false))").tag("b\(index)")
                    }
                    Text(t("Autre date")).tag("custom")
                }
                if !draft.target.hasPrefix("b") {
                    DatePicker(t("Date"), selection: customDate(target), in: Calendar.current.startOfDay(for: Date())..., displayedComponents: .date)
                }
            } header: {
                Text(t("Vos réglages"))
            } footer: {
                Text(t("Primogemmes et pierres : saisies ici, ou lues par Kamera sur l’écran des vœux. Un nouveau relevé remplace votre saisie."))
            }
            .cardRows()

            Section {
                ForEach(f.rows) { row in
                    VStack(alignment: .leading, spacing: 8) {
                        Toggle(t(row.source.name), isOn: sourceOn(row))
                        if row.on {
                            HStack {
                                TextField(t("Montant"), value: sourceAmount(row), format: .number)
                                    .keyboardType(.numberPad)
                                    .frame(maxWidth: 120)
                                    .textFieldStyle(.roundedBorder)
                                    .accessibilityLabel(t("Primogemmes {per} : {name}", ["per": period(row.source.per), "name": t(row.source.name)]))
                                Text(period(row.source.per) + (row.source.fates > 0 ? t(" + {n} vœux", ["n": row.source.fates]) : ""))
                                    .font(.caption).foregroundStyle(.secondary)
                                Spacer()
                                Text("+" + number(row.primos) + (row.fates > 0 ? t(" · +{n} vœux", ["n": row.fates]) : ""))
                                    .font(.subheadline.monospacedDigit()).foregroundStyle(Theme.gold)
                            }
                        }
                    }
                    .padding(.vertical, 2)
                }
            } header: {
                Text(t("Détail des revenus"))
            } footer: {
                Text(t("Montants estimés pour un joueur qui termine tout ; ils changent selon les versions, ajustez-les si besoin. Les événements de version varient trop pour être devinés : indiquez leur total quand la version est annoncée. Enregistré sur votre compte."))
            }
            .cardRows()

            Section {
                Text(t("5★ : {base} % par vœu ; la probabilité monte à partir du {from}e vœu, 100 % au {hard}e.",
                       ["base": decimal(baseRates.fiveStar.base), "from": baseRates.fiveStar.softPityFrom, "hard": baseRates.fiveStar.hardPity]))
                Text(t("4★ : {base} % par vœu, au moins un tous les {n} vœux.", ["base": decimal(baseRates.fourStar.base), "n": baseRates.fourStar.guaranteedEvery]))
                Text(t(baseRates.fiftyFifty))
                if let up {
                    Text(t("Ups : {list} ({version}, vérifié le {checked}).", ["list": up.featured.joined(separator: currentLanguage == .en ? " and " : " et "),
                                                                             "version": t(up.version), "checked": t(up.checked)]))
                        .foregroundStyle(Theme.mint)
                } else {
                    Text(t("Ups : non renseignés pour cette date, à vérifier en jeu."))
                }
            } header: {
                Text(t("Taux de base"))
            } footer: {
                Text(t("Identiques pour tous les joueurs (bannière personnage)"))
            }
            .font(.subheadline)
            .cardRows()
        }
        .screenBackground()
        .scrollDismissesKeyboard(.interactively)
        .refreshable { await model.refresh(); stock = .current(model.data) }
        .navigationTitle(t("Primos"))
        .onAppear {
            guard !loaded else { return }
            draft = Draft(model.prefs)
            stock = .current(model.data)
            loaded = true
        }
        .onChange(of: stock) { _, next in if loaded { next.save() } }
        .onChange(of: model.prefs) { _, prefs in
            if saveTask == nil { draft = Draft(prefs) }
        }
        .onChange(of: draft) { _, next in
            guard loaded, next != Draft(model.prefs) else { return }
            saveTask?.cancel()
            // Même délai que le site : on attend la fin de la saisie avant d'enregistrer.
            saveTask = Task {
                try? await Task.sleep(for: .milliseconds(600))
                guard !Task.isCancelled else { return }
                await model.savePrefs(next.payload)
                saveTask = nil
            }
        }
    }

    private func numberField(_ label: String, value: Binding<Int>, range: ClosedRange<Int>) -> some View {
        LabeledContent(label) {
            TextField(label, value: Binding(get: { value.wrappedValue }, set: { value.wrappedValue = min(range.upperBound, max(range.lowerBound, $0)) }), format: .number)
                .keyboardType(.numberPad)
                .multilineTextAlignment(.trailing)
                .frame(maxWidth: 140)
        }
    }

    private func period(_ per: IncomeSource.Period) -> String {
        switch per {
        case .day: t("par jour")
        case .month: t("par mois")
        case .version: t("par version")
        }
    }

    private func targetChoice(target: Date) -> Binding<String> {
        Binding(
            get: { draft.target.hasPrefix("b") ? draft.target : "custom" },
            set: { draft.target = $0 == "custom" ? dayFormatter().string(from: target) : $0 }
        )
    }

    private func customDate(_ target: Date) -> Binding<Date> {
        Binding(get: { target }, set: { draft.target = dayFormatter().string(from: $0) })
    }

    private func sourceOn(_ row: ForecastRow) -> Binding<Bool> {
        Binding(get: { row.on }, set: { draft.sources[row.id, default: SourcePref()].on = $0 })
    }

    private func sourceAmount(_ row: ForecastRow) -> Binding<Int> {
        Binding(get: { row.amount }, set: { draft.sources[row.id, default: SourcePref()].amount = min(100_000, max(0, $0)) })
    }
}
