import SwiftUI

/// Prévision de primogemmes (web/components/Primos.jsx). Primogemmes et pierres viennent du dernier relevé ;
/// pity, garantie, date visée et sources sont des réglages du compte (POST /api/prefs), enregistrés comme sur le site.
struct PrimosView: View {
    @Environment(AppModel.self) private var model
    @State private var draft = Draft()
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
        let primos = model.data.materials["Primogem"], fates = model.data.materials["IntertwinedFate"]
        let f = forecast(primos: primos ?? 0, fates: fates ?? 0, target: target, settings: draft.sources)
        let need = wishesToGuarantee(pity: draft.pity, guaranteed: draft.guaranteed)

        NavigationStack {
            Form {
                Section {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("≈ \(number(f.wishes)) vœux").font(.largeTitle.bold()).foregroundStyle(Theme.gold)
                        Label("D’ici le \(target.formatted(.dateTime.day().month(.wide).year().locale(french))) · dans \(f.days) jour\(f.days > 1 ? "s" : "")",
                              systemImage: "calendar")
                            .font(.subheadline).foregroundStyle(.secondary)
                    }
                    .padding(.vertical, 6)
                    .accessibilityElement(children: .combine)

                    LabeledContent("Primogemmes actuelles", value: primos.map(number) ?? "—")
                    LabeledContent("Pierres de la fatalité", value: fates.map(number) ?? "—")
                    ForEach(f.rows.filter { $0.primos > 0 || $0.fates > 0 }) { row in
                        LabeledContent(row.source.name.replacingOccurrences(of: #" \(.*\)$"#, with: "", options: .regularExpression),
                                       value: "+ \(number(row.primos))\(row.fates > 0 ? " · +\(row.fates) vœux" : "")")
                    }
                    LabeledContent {
                        Text("\(number(f.totalPrimos))\(f.totalFates > 0 ? " + \(number(f.totalFates)) pierres" : "")").bold()
                    } label: {
                        Text("Total").bold()
                    }
                    Label(f.wishes >= need
                          ? "5★ de la bannière garanti : il vous faut au pire \(need) vœux."
                          : "Pas encore garanti : il faut au pire \(need) vœux, il en manque \(need - f.wishes).",
                          systemImage: f.wishes >= need ? "checkmark.seal.fill" : "info.circle")
                        .foregroundStyle(f.wishes >= need ? Theme.gold : .secondary)
                } header: {
                    Text("Vos vœux à venir")
                } footer: {
                    if primos == nil { Text("Aucune primogemme relevée : la prévision part de zéro. Kamera les lit sur l’écran des vœux.") }
                }
                .listRowBackground(Theme.card)

                Section("Vos réglages") {
                    Stepper(value: $draft.pity, in: 0...89) {
                        LabeledContent("Pity actuelle", value: "\(draft.pity)")
                    }
                    .accessibilityHint("Vœux depuis le dernier 5★")
                    Toggle("Prochain 5★ garanti (50/50 perdu la dernière fois)", isOn: $draft.guaranteed)
                    Picker("Jusqu’à", selection: targetChoice(banners: banners, target: target)) {
                        ForEach(Array(banners.enumerated()), id: \.offset) { index, banner in
                            Text("\(index == 0 ? "Prochaine bannière" : banner.label) · \(banner.date.formatted(.dateTime.day().month(.wide).locale(french)))")
                                .tag("b\(index)")
                        }
                        Text("Autre date").tag("custom")
                    }
                    if !draft.target.hasPrefix("b") {
                        DatePicker("Date", selection: customDate(target), in: Calendar.current.startOfDay(for: Date())..., displayedComponents: .date)
                    }
                }
                .listRowBackground(Theme.card)

                Section {
                    ForEach(f.rows) { row in
                        VStack(alignment: .leading, spacing: 8) {
                            Toggle(row.source.name, isOn: sourceOn(row))
                            if row.on {
                                HStack {
                                    TextField("Montant", value: sourceAmount(row), format: .number)
                                        .keyboardType(.numberPad)
                                        .frame(maxWidth: 120)
                                        .textFieldStyle(.roundedBorder)
                                        .accessibilityLabel("Primogemmes \(period(row.source.per)) : \(row.source.name)")
                                    Text(period(row.source.per) + (row.source.fates > 0 ? " + \(row.source.fates) vœux" : ""))
                                        .font(.caption).foregroundStyle(.secondary)
                                    Spacer()
                                    Text("+\(number(row.primos))").font(.subheadline.monospacedDigit()).foregroundStyle(Theme.gold)
                                }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                } header: {
                    Text("Détail des revenus")
                } footer: {
                    Text("Montants estimés pour un joueur qui termine tout ; ils changent selon les versions, ajustez-les si besoin. Enregistré sur votre compte.")
                }
                .listRowBackground(Theme.card)

                Section("Taux de base") {
                    Text("5★ : 0,6 % par vœu ; la probabilité monte à partir du 74e vœu, 100 % au 90e.")
                    Text("4★ : 5,1 % par vœu, au moins un tous les 10 vœux.")
                    Text("Un 5★ sur deux est le personnage à l’affiche ; si on perd, le suivant est garanti.")
                }
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .listRowBackground(Theme.card)
            }
            .screenBackground()
            .scrollDismissesKeyboard(.interactively)
            .refreshable { await model.refresh() }
            .navigationTitle("Primos")
        }
        .onAppear {
            guard !loaded else { return }
            draft = Draft(model.prefs)
            loaded = true
        }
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

    private func period(_ per: IncomeSource.Period) -> String {
        switch per {
        case .day: "par jour"
        case .month: "par mois"
        case .version: "par version"
        }
    }

    private func targetChoice(banners: [Banner], target: Date) -> Binding<String> {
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
