import SwiftUI
import UniformTypeIdentifiers

/// Paramètres (web/components/Settings.jsx) : profil, statut d'accès, sécurité, appareils, données, affichage, effacement.
/// Aucun achat ni lien d'achat dans l'app : seul le statut de l'accès est affiché.
struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @State private var name = ""
    @State private var email = ""
    @State private var emailPassword = ""
    @State private var current = ""
    @State private var password = ""
    @State private var confirm = ""
    @State private var busy = ""
    @State private var confirmLogout = false
    @State private var danger: DangerAction?
    @State private var loaded = false

    enum DangerAction: String, Identifiable { case reset, delete; var id: String { rawValue } }

    var body: some View {
        @Bindable var model = model
        let user = model.account?.user, devices = model.account?.devices ?? [], scans = model.account?.scans ?? []
        let emailChanged = email.trimmingCharacters(in: .whitespaces).lowercased() != (user?.email ?? "")
        List {
            Section {
                LabeledContent(t("Pseudo")) {
                    TextField(t("Pseudo"), text: $name).multilineTextAlignment(.trailing)
                        .textContentType(.username).textInputAutocapitalization(.never).autocorrectionDisabled()
                }
                if name != (user?.name ?? "") {
                    Button(busy == "name" ? "…" : t("Enregistrer")) {
                        run("name", success: t("Pseudo mis à jour. Utilisez-le pour vous connecter.")) {
                            try await API.send("/api/account/name", method: "POST", body: ["name": name])
                        }
                    }
                    .disabled(busy == "name" || name.count < 3 || name.count > 32)
                }
                LabeledContent(t("Adresse e-mail")) {
                    TextField(t("vous@exemple.fr"), text: $email).multilineTextAlignment(.trailing)
                        .keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                }
                if !emailChanged, user?.email != nil {
                    Pill(text: user?.emailVerified == true ? t("Confirmée") : t("À confirmer"), color: user?.emailVerified == true ? Theme.mint : Theme.urgent)
                    if user?.emailVerified != true {
                        Button(t("Renvoyer le lien")) {
                            run("resend", success: t("Lien de confirmation renvoyé.")) { try await API.send("/api/email/resend", method: "POST") }
                        }
                        .disabled(busy == "resend")
                    }
                }
                if emailChanged {
                    if user?.email != nil {
                        SecureField(t("Mot de passe actuel, pour confirmer le changement"), text: $emailPassword).textContentType(.password)
                    }
                    Button(t("Enregistrer l’adresse")) {
                        run("email", success: t("Adresse enregistrée. Un lien de confirmation vient de vous être envoyé.")) {
                            try await API.send("/api/account/email", method: "POST", body: ["email": email.trimmingCharacters(in: .whitespaces), "password": emailPassword])
                            emailPassword = ""
                        }
                    }
                    .disabled(busy == "email" || email.isEmpty || (user?.email != nil && emailPassword.isEmpty))
                    Button(t("Annuler")) { email = user?.email ?? "" }
                }
                Toggle(isOn: Binding(get: { user?.newsletter == true }, set: { value in
                    run("newsletter", success: value ? t("Inscription à la newsletter enregistrée.") : t("Vous ne recevrez plus la newsletter.")) {
                        try await API.send("/api/account/email", method: "POST", body: ["newsletter": value])
                    }
                })) {
                    VStack(alignment: .leading) {
                        Text(t("Newsletter"))
                        Text(t("Nouveautés du site et conseils de progression. Désinscription à tout moment.")).font(.caption).foregroundStyle(.secondary)
                    }
                }
                .disabled(busy == "newsletter")
            } header: {
                Text(t("Profil"))
            } footer: {
                Text(t("C’est aussi votre identifiant de connexion."))
            }
            .cardRows()

            if let billing = model.account?.billing {
                Section {
                    let (badge, color, line) = access(billing)
                    Pill(text: badge, color: color)
                    Text(line).font(.subheadline).foregroundStyle(.secondary)
                } header: {
                    Text(t("Accès"))
                } footer: {
                    Text(t("L’accès se gère sur le site Genshin Tracker."))
                }
                .cardRows()
            }

            Section {
                SecureField(t("Mot de passe actuel"), text: $current).textContentType(.password)
                SecureField(t("Nouveau mot de passe"), text: $password, prompt: Text(t("8 caractères minimum"))).textContentType(.newPassword)
                SecureField(t("Confirmer le nouveau"), text: $confirm).textContentType(.newPassword)
                Button(t("Mettre à jour le mot de passe")) {
                    guard password == confirm else { model.notice = t("Les deux nouveaux mots de passe ne correspondent pas."); return }
                    run("password", success: t("Mot de passe mis à jour. Les autres navigateurs ont été déconnectés.")) {
                        try await API.send("/api/account/password", method: "POST", body: ["current": current, "password": password])
                        current = ""; password = ""; confirm = ""
                    }
                }
                .disabled(busy == "password" || current.isEmpty || password.count < 8 || confirm.isEmpty)
                Button(t("Déconnecter les autres navigateurs")) {
                    run("sessions", success: t("Les autres navigateurs ont été déconnectés.")) { try await API.send("/api/account/sessions", method: "POST") }
                }
                .disabled(busy == "sessions")
            } header: {
                Text(t("Sécurité"))
            } footer: {
                Text(t("Déconnecte tous les autres navigateurs. Vos PC associés à Kamera restent reliés."))
            }
            .cardRows()

            Section {
                if devices.isEmpty { Text(t("Aucun PC associé pour l’instant.")).foregroundStyle(.secondary) }
                ForEach(devices) { d in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(d.name ?? t("Appareil")).font(.headline)
                        Text(t("Associé le {created} · dernier envoi {last}", ["created": parseDate(d.created).map { longDate($0) } ?? "—",
                                                                            "last": parseDate(d.lastSeen).map { longDate($0) } ?? t("jamais")]))
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
                LabeledContent(t("Relevés reçus"), value: "\(scans.count)\(scans.count >= 30 ? "+" : "")")
                LabeledContent(t("Données mises à jour"), value: parseDate(model.data.updatedAt).map { longDate($0) } ?? "—")
                LabeledContent(t("Format"), value: "GOOD")
                Button { model.morePath.append(.sync) } label: { Label(t("Appareils et journal"), image: "icon-monitor") }
            } header: {
                Text(t("Appareils et journal"))
            }
            .cardRows()

            Section {
                ShareLink(item: ExportFile(kind: .good, good: try? goodFile(model.data)), preview: SharePreview("genshin-tracker-good.json")) {
                    Label(t("Inventaire au format GOOD"), image: "icon-download")
                }
                .disabled(model.data.updatedAt == nil)
                ShareLink(item: ExportFile(kind: .account, good: nil), preview: SharePreview("genshin-tracker-export.json")) {
                    Label(t("Toutes mes données"), image: "icon-download")
                }
                Link(t("Confidentialité"), destination: API.page("/confidentialite"))
            } header: {
                Text(t("Données et confidentialité"))
            } footer: {
                Text(t("Compte, inventaire, équipes, appareils, relevés et demandes d’aide, en JSON."))
            }
            .cardRows()

            Section {
                Picker(t("Thème"), selection: Binding(get: { model.appearance }, set: { model.setAppearance($0) })) {
                    ForEach(Appearance.allCases, id: \.self) { a in Label(t(a.label), image: a.icon).tag(a) }
                }
                Picker(t("Langue"), selection: Binding(get: { Language.stored }, set: { model.setLanguage($0) })) {
                    Text(t("Langue de l’appareil")).tag(Language?.none)
                    ForEach(Language.allCases) { Text($0.name).tag(Language?.some($0)) }
                }
            } header: {
                Text(t("Affichage"))
            } footer: {
                Text(t("Enregistré sur cet appareil uniquement."))
            }
            .cardRows()

            Section {
                Button(t("Effacer toutes mes données…"), role: .destructive) { danger = .reset }
                Button(t("Supprimer mon compte…"), role: .destructive) { danger = .delete }
                Button(t("Se déconnecter"), role: .destructive) { confirmLogout = true }
            } footer: {
                Text("Genshin Tracker \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
            }
            .cardRows()
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(t("Paramètres"))
        .onAppear {
            guard !loaded else { return }
            loaded = true
            name = user?.name ?? ""; email = user?.email ?? ""
        }
        .confirmationDialog(t("Se déconnecter"), isPresented: $confirmLogout, titleVisibility: .visible) {
            Button(t("Se déconnecter"), role: .destructive) { Task { await model.logout() } }
        }
        .sheet(item: $danger) { PasswordConfirmView(action: $0) }
    }

    /// Statut de l'accès, sans bouton ni lien d'achat.
    private func access(_ billing: Billing) -> (String, Color, String) {
        let date = { (s: String?) in parseDate(s).map { longDate($0) } ?? "—" }
        if billing.enabled == false { return (t("Actif"), Theme.mint, t("Accès complet")) }
        if ["past_due", "unpaid"].contains(billing.status ?? "") {
            return (t("Paiement en échec"), Theme.urgent, t("Votre dernier paiement n’est pas passé. Mettez à jour votre moyen de paiement pour garder l’accès."))
        }
        if billing.canceling == true { return (t("Résiliation programmée"), Theme.urgent, t("Vous gardez l’accès jusqu’au {date}. Aucun autre paiement ne sera prélevé.", ["date": date(billing.until)])) }
        if billing.subscribed == true {
            return (t("Actif"), Theme.mint, t(billing.status == "trialing" ? "Premier paiement le {date}." : "Prochain renouvellement le {date}.", ["date": date(billing.until)]))
        }
        if billing.trial == true {
            let days = max(0, Int(((parseDate(billing.trialEnds)?.timeIntervalSinceNow ?? 0) / 86_400).rounded(.up)))
            return (t("Essai gratuit"), Theme.mint, t(days > 1 ? "Encore {n} jours, jusqu’au {date}. Aucune carte enregistrée." : "Encore {n} jour, jusqu’au {date}. Aucune carte enregistrée.",
                                                    ["n": days, "date": date(billing.trialEnds)]))
        }
        return (t("Aucun abonnement"), .secondary, t("Votre carnet est en pause. Vos données sont conservées."))
    }

    private func run(_ key: String, success: String, _ work: @escaping () async throws -> Void) {
        busy = key
        Task {
            do {
                try await work()
                await model.refresh()
                model.flash(success)
            } catch {
                model.notice = API.message(for: error)
            }
            busy = ""
            if let user = model.account?.user { name = user.name ?? name; if key != "email" || user.email != nil { email = user.email ?? email } }
        }
    }
}

/// Fichier partagé depuis Paramètres : inventaire GOOD (calculé sur l'appareil) ou export complet du compte (GET /api/account/export).
struct ExportFile: Transferable {
    enum Kind { case good, account }
    let kind: Kind
    let good: Data?

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: .json) { file in
            let name = file.kind == .good ? "genshin-tracker-good.json" : "genshin-tracker-export.json"
            let url = FileManager.default.temporaryDirectory.appending(path: name)
            let data: Data
            if let good = file.good { data = good } else { data = try await API.send("/api/account/export") }
            try data.write(to: url, options: .atomic)
            return SentTransferredFile(url)
        }
    }
}

/// Confirmation par mot de passe : effacer les données (POST /api/account/reset) ou supprimer le compte (POST /api/account/delete).
private struct PasswordConfirmView: View {
    let action: SettingsView.DangerAction
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        let reset = action == .reset
        NavigationStack {
            Form {
                Section {
                    if reset {
                        Text("• " + t("Personnages, armes, artéfacts, matériaux, équipes et journal des relevés sont effacés."))
                        Text("• " + t("Votre compte, votre abonnement et vos PC associés sont conservés : un prochain relevé Kamera ou import GOOD remplira à nouveau le carnet."))
                        Text("• " + t("Irréversible. Pensez à {link} avant.", ["link": t("exporter vos données")]))
                    } else {
                        Text("• " + t("Votre carnet, vos inventaires, équipes et PC associés sont effacés immédiatement."))
                        if model.account?.billing?.subscribed == true { Text("• " + t("Votre abonnement est arrêté tout de suite : aucun autre paiement ne sera prélevé.")) }
                        Text("• " + t("Cette action est irréversible. Pensez à {link} avant.", ["link": t("exporter vos données")]))
                    }
                    SecureField(t("Mot de passe, pour confirmer"), text: $password).textContentType(.password)
                } footer: {
                    if let error { Text(error).foregroundStyle(Theme.urgent) }
                }
                .cardRows()
                Section {
                    Button(role: .destructive) { Task { await submit() } } label: {
                        Text(busy ? (reset ? t("Effacement…") : t("Suppression…")) : (reset ? t("Tout effacer") : t("Supprimer définitivement")))
                            .frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .disabled(password.isEmpty || busy)
                }
                .cardRows()
            }
            .screenBackground()
            .navigationTitle(reset ? t("Effacer toutes mes données") : t("Supprimer mon compte"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Annuler")) { dismiss() } } }
        }
    }

    private func submit() async {
        busy = true; error = nil
        do {
            if action == .reset {
                try await API.send("/api/account/reset", method: "POST", body: ["password": password])
                PrimoStock().save()
                await model.refresh()
                model.flash(t("Toutes vos données importées ont été effacées."))
                dismiss()
            } else {
                try await model.deleteAccount(password: password)
            }
        } catch { self.error = API.message(for: error) }
        busy = false
    }
}
