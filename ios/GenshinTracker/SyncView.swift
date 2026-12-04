import SwiftUI
import UniformTypeIdentifiers

/// Synchronisation (web/components/Tracker.jsx, vue « sync ») : appareils reliés, code d'association Kamera FR,
/// import d'un fichier GOOD depuis Fichiers et journal des scans.
struct SyncView: View {
    @Environment(AppModel.self) private var model
    @State private var pairing: (code: String, expiresAt: String?)?
    @State private var pairError = ""
    @State private var showPair = false
    @State private var importing = false
    @State private var pending: [String: Any]?
    @State private var replaceInventory = false
    @State private var busy = false
    @State private var revoking: Device?

    var body: some View {
        let devices = model.account?.devices ?? [], scans = model.account?.scans ?? []
        List {
            Section {
                Text(t("L’application envoie ses relevés sur votre compte après chaque export. Les inventaires précédents sont conservés lorsqu’un scan est partiel."))
                    .font(.subheadline).foregroundStyle(.secondary)
                if devices.isEmpty {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(t("Votre PC n’est pas encore associé")).font(.headline)
                        Text(t("Utilisez un code temporaire pour connecter l’application à ce compte.")).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                ForEach(devices) { device in
                    HStack(spacing: 12) {
                        Icon("icon-monitor", size: 22).foregroundStyle(Theme.gold)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(device.name ?? t("Appareil")).font(.headline)
                            Text(t("Dernier envoi : {date}", ["date": when(device.lastSeen)])).font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button(t("Dissocier"), role: .destructive) { revoking = device }.buttonStyle(.bordered)
                    }
                    .accessibilityElement(children: .combine)
                }
                Button { Task { await pair() } } label: {
                    Label(devices.isEmpty ? t("Associer un PC") : t("Associer un autre PC"), image: "icon-link")
                }
                .frame(minHeight: 44)
            } header: {
                Text(t("Un scan, et tout se retrouve ici."))
            }
            .cardRows()

            Section {
                ForEach(Array([("Associez Kamera", "Créez un code ici et saisissez-le dans l’onglet Connexion de l’application."),
                               ("Lancez votre scan", "Le relevé reste enregistré sur votre PC et est envoyé automatiquement."),
                               ("Retrouvez vos données", "Votre carnet se met à jour. Les erreurs restent visibles dans le journal.")].enumerated()), id: \.offset) { i, step in
                    HStack(alignment: .top, spacing: 12) {
                        Text("0\(i + 1)").font(.headline.monospacedDigit()).foregroundStyle(Theme.gold)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(t(step.0)).font(.headline)
                            Text(t(step.1)).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
                Link(destination: API.page("/api/download")) { Label(t("Télécharger l’application"), image: "icon-download") }
                    .frame(minHeight: 44)
            } header: {
                Text(t("Du jeu à votre carnet"))
            } footer: {
                Text(t("Application Kamera FR pour Windows"))
            }
            .cardRows()

            Section {
                Button { importing = true } label: { Label(t("Importer un fichier GOOD (.json)"), image: "icon-download") }
                    .frame(minHeight: 44)
                    .disabled(busy)
                if busy { ProgressView(t("Import en cours…")) }
            } header: {
                Text(t("Importer un relevé"))
            } footer: {
                Text(t("Le format GOOD est celui de Genshin Optimizer et d’Inventory Kamera. 16 Mo maximum."))
            }
            .cardRows()

            Section {
                if scans.isEmpty { Text(t("Vos prochains scans écriront la suite de ce carnet.")).foregroundStyle(.secondary) }
                ForEach(scans) { ScanRow(scan: $0, details: true) }
            } header: {
                Text(t("Journal des scans"))
            }
            .cardRows()
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .refreshable { await model.refresh() }
        .navigationTitle(t("Synchronisation"))
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            if case .success(let url) = result { Task { await read(url) } }
        }
        .sheet(isPresented: $showPair) { PairSheet(pairing: pairing, error: pairError) }
        .sheet(isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } })) { importChoice }
        .confirmationDialog(t("Dissocier"), isPresented: Binding(get: { revoking != nil }, set: { if !$0 { revoking = nil } }), titleVisibility: .visible) {
            Button(t("Dissocier"), role: .destructive) { if let d = revoking { Task { await revoke(d) } } }
        } message: {
            Text(t("Appareil dissocié. Ses prochains envois seront refusés."))
        }
    }

    private var importChoice: some View {
        NavigationStack {
            Form {
                Section {
                    Text(t("Les personnages et matériaux seront mis à jour. Pour les armes et artéfacts, ce fichier seul ne confirme pas un scan complet."))
                    Toggle(t("Remplacer les armes et artéfacts présents dans le fichier. Les objets absents seront retirés de ces catégories."), isOn: $replaceInventory)
                        .disabled(busy)
                } footer: {
                    Text(t("Sans cette option, les équipements déjà enregistrés sont conservés. Les catégories absentes du fichier restent inchangées."))
                }
                .cardRows()
                Section {
                    Button { if let good = pending { Task { await submit(good, replace: replaceInventory) } } } label: {
                        Text(busy ? t("Import en cours…") : t("Confirmer l’import")).frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .disabled(busy)
                }
                .cardRows()
            }
            .screenBackground()
            .navigationTitle(t("Importer votre relevé"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Fermer")) { pending = nil } } }
        }
        .presentationDetents([.medium, .large])
    }

    private func pair() async {
        pairing = nil; pairError = ""; showPair = true
        do {
            let raw = try await API.send("/api/pair", method: "POST", body: [String: Any]())
            let json = try JSONSerialization.jsonObject(with: raw) as? [String: Any]
            if let code = json?["code"] as? String { pairing = (code, json?["expiresAt"] as? String) } else { pairError = t("Une erreur est survenue") }
        } catch { pairError = API.message(for: error) }
    }

    private func revoke(_ device: Device) async {
        do {
            try await API.send("/api/devices/" + (device.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? device.id), method: "DELETE")
            await model.refresh()
            model.flash(t("Appareil dissocié. Ses prochains envois seront refusés."))
        } catch { model.notice = API.message(for: error) }
    }

    private func read(_ url: URL) async {
        busy = true
        defer { busy = false }
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        do {
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
            guard size <= 16 * 1024 * 1024 else { throw APIError(message: t("Fichier trop volumineux (16 Mo maximum)."), status: 0) }
            let raw = try Data(contentsOf: url)
            guard let good = try? JSONSerialization.jsonObject(with: raw) as? [String: Any] else {
                throw APIError(message: t("Le fichier JSON est illisible."), status: 0)
            }
            // Le serveur valide le fichier (validateScan) et renvoie un message clair en cas de problème.
            let data = model.data
            if (good["weapons"] != nil && !data.weapons.isEmpty) || (good["artifacts"] != nil && !data.artifacts.isEmpty) {
                replaceInventory = false
                pending = good
                return
            }
            await submit(good, replace: false)
        } catch { model.notice = API.message(for: error) }
    }

    private func submit(_ good: [String: Any], replace: Bool) async {
        busy = true
        defer { busy = false }
        do {
            let raw = try await API.send("/api/import", method: "POST", body: ["good": good, "replaceInventory": replace])
            let applied = ((try? JSONSerialization.jsonObject(with: raw)) as? [String: Any])?["applied"] as? [String: String] ?? [:]
            await model.refresh()
            pending = nil
            model.flash(applied.values.contains("preserved_previous")
                        ? t("Fichier reçu. Ancien équipement conservé : ouvrez le journal pour le détail.")
                        : t("Fichier reçu. Consultez le bilan et le journal des données."))
        } catch { model.notice = API.message(for: error) }
    }
}

/// Code d'association à usage unique pour Kamera FR.
private struct PairSheet: View {
    let pairing: (code: String, expiresAt: String?)?
    let error: String
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text(t("Dans l’application Windows, ouvrez {b}. Vous pouvez vous connecter directement avec votre compte du tracker, ou utiliser ce code une seule fois.", ["b": t("Connexion")]))
                }
                .cardRows()
                Section(t("Adresse du site")) {
                    Text(API.site.absoluteString).textSelection(.enabled).font(.body.monospaced())
                }
                .cardRows()
                Section {
                    if let pairing {
                        HStack {
                            Text(pairing.code).font(.title2.monospaced().bold()).textSelection(.enabled)
                            Spacer()
                            Button {
                                UIPasteboard.general.string = pairing.code
                                model.flash(t("Code copié. Collez-le dans Kamera."))
                            } label: { Icon("icon-copy", size: 20) }
                                .buttonStyle(.bordered)
                                .accessibilityLabel(t("Copier le code"))
                        }
                    } else if error.isEmpty {
                        ProgressView(t("Création du code…"))
                    }
                    if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
                } header: {
                    Text(t("Code d’association à usage unique"))
                } footer: {
                    Text(pairing.flatMap { parseDate($0.expiresAt) }.map {
                        t("Valable jusqu’à {time}. Usage unique. Gardez ce code privé.", ["time": $0.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).locale(appLocale))])
                    } ?? t("Valable 10 minutes."))
                }
                .cardRows()
                Section {
                    Link(destination: API.page("/api/download")) { Label(t("Vous n’avez pas encore Kamera ?"), image: "icon-download") }
                }
                .cardRows()
            }
            .screenBackground()
            .navigationTitle(t("Relier Kamera"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button(t("Fermer")) { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

/// Une ligne du journal des scans (Activity de web/components/Collection.jsx).
struct ScanRow: View {
    let scan: Scan
    var details = false
    @Environment(AppModel.self) private var model

    private static let categories = ["characters": "Personnages", "weapons": "Armes", "artifacts": "Artéfacts", "materials": "Matériaux", "quests": "Quêtes"]
    private static let outcomes = [
        "log_replaced": "journal de quêtes remplacé par ce relevé", "partial_merged": "pièces valides fusionnées, pièces précédentes conservées",
        "merged": "données fusionnées", "replaced": "inventaire actualisé, compteur concordant", "first_partial": "premier relevé partiel enregistré",
        "preserved_previous": "inventaire précédent conservé, scan incomplet", "older_scan": "relevé plus ancien, données actuelles conservées",
        "empty_scan": "aucune donnée lisible, données précédentes conservées", "manual_replaced": "inventaire remplacé à votre demande, import non vérifié",
    ]
    private static let order = ["characters", "weapons", "artifacts", "materials", "quests"]

    private var issue: Bool {
        !scan.report.errors.isEmpty || !scan.report.partialCharacters.isEmpty
            || ["interrupted", "failed", "finished_with_errors", "imported"].contains(scan.report.status ?? "")
            || scan.applied.values.contains { ["partial_merged", "preserved_previous", "first_partial", "older_scan", "empty_scan", "manual_replaced"].contains($0) }
    }

    private func sorted<T>(_ d: [String: T]) -> [(key: String, value: T)] {
        d.sorted { (Self.order.firstIndex(of: $0.key) ?? 9, $0.key) < (Self.order.firstIndex(of: $1.key) ?? 9, $1.key) }
    }

    var body: some View {
        let total = sorted(scan.counts).map { "\(number($0.value)) \(t(Self.categories[$0.key] ?? $0.key).lowercased(with: appLocale))" }.joined(separator: " · ")
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 12) {
                Icon(issue ? "icon-shield" : "icon-refresh", size: 20).foregroundStyle(issue ? Theme.urgent : Theme.mint)
                VStack(alignment: .leading, spacing: 2) {
                    Text(scan.device ?? t("Appareil")).font(.subheadline.bold())
                    Text(total.isEmpty ? t("Aucune catégorie actualisée") : total).font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Pill(text: issue ? t("À vérifier") : t("Reçu"), color: issue ? Theme.urgent : Theme.mint)
                    Text(when(scan.received)).font(.caption2).foregroundStyle(.secondary)
                }
            }
            .accessibilityElement(children: .combine)
            if details {
                DisclosureGroup(t("Détails du relevé")) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(t("Capture : {captured} · Réception : {received} · Statut : {status}. L’exhaustivité du compte reste non vérifiée.",
                               ["captured": when(scan.captured), "received": when(scan.received), "status": scan.report.status ?? "—"]))
                        ForEach(sorted(scan.applied), id: \.key) { key, value in
                            Text("• " + t("{category} : {n} reçus — {outcome}", ["category": t(Self.categories[key] ?? key), "n": number(scan.counts[key] ?? 0),
                                                                                 "outcome": t(Self.outcomes[value] ?? value)]))
                        }
                        if scan.report.rejectedArtifacts > 0 {
                            Text("• " + t("{n} artéfact(s) invalides exclus. Le reste du relevé a été traité ; l’ancien inventaire peut avoir été conservé.", ["n": scan.report.rejectedArtifacts]))
                        }
                        if scan.counts["characters"] == 0 {
                            Text("• " + t("Aucun personnage valide dans ce fichier. Vérifiez que la catégorie Personnages est cochée et consultez les erreurs OCR."))
                        }
                        ForEach(Array(scan.report.partialCharacters.enumerated()), id: \.offset) { _, c in
                            Text("• " + t("Personnage incomplet : {name}", ["name": model.catalogue.characterName(c.key)]))
                        }
                        ForEach(Array(scan.report.errors.enumerated()), id: \.offset) { _, e in Text("• " + t(e)) }
                        if scan.report.errorCount > scan.report.errors.count { Text("• " + t("Autres erreurs disponibles dans le rapport local de Kamera.")) }
                        if !scan.report.events.isEmpty {
                            Text(t("Étapes du scan")).font(.caption.bold()).padding(.top, 4)
                            ForEach(Array(scan.report.events.enumerated()), id: \.offset) { _, e in
                                Text("\(e.at.map { when($0) } ?? t("Heure inconnue")) \(t(e.message))")
                            }
                        }
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                }
                .font(.subheadline)
            }
        }
        .padding(.vertical, 2)
    }
}
