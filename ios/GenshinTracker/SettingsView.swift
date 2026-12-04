import SwiftUI

/// Réglages : compte, liens vers le site pour le reste (abonnement, synchro Kamera, équipes), déconnexion.
/// Aucun achat ni lien d'achat dans l'app : l'abonnement se gère sur le site.
struct SettingsView: View {
    @Environment(AppModel.self) private var model
    @State private var confirmLogout = false
    @State private var deleteOpen = false

    var body: some View {
        let user = model.account?.user
        NavigationStack {
            List {
                Section("Compte") {
                    LabeledContent("Pseudo", value: user?.name ?? "—")
                    if let email = user?.email {
                        LabeledContent("E-mail") {
                            VStack(alignment: .trailing) {
                                Text(email)
                                if user?.emailVerified == false { Text("Non vérifiée").font(.caption).foregroundStyle(Theme.urgent) }
                            }
                        }
                    }
                    LabeledContent("Accès", value: accessText)
                }
                .listRowBackground(Theme.card)

                Section {
                    if model.account?.devices.isEmpty ?? true {
                        Text("Aucun appareil relié").foregroundStyle(.secondary)
                    }
                    ForEach(model.account?.devices ?? []) { device in
                        LabeledContent(device.name ?? "Appareil", value: relative(device.lastSeen).map { "Dernier envoi \($0)" } ?? "Jamais utilisé")
                    }
                } header: {
                    Text("Kamera FR")
                } footer: {
                    Text("Kamera FR lit votre compte sur PC Windows et envoie les relevés à votre carnet.")
                }
                .listRowBackground(Theme.card)

                Section {
                    siteLink("Compte et abonnement", "person.crop.circle", "/parametres")
                    siteLink("Synchronisation Kamera", "arrow.triangle.2.circlepath", "/sync")
                    siteLink("Équipes", "person.3", "/teams")
                    siteLink("Aide et contact", "questionmark.circle", "/aide")
                    siteLink("Confidentialité", "hand.raised", "/confidentialite")
                    siteLink("Conditions d’utilisation", "doc.text", "/conditions-utilisation")
                } header: {
                    Text("Sur genshin-tracker.com")
                } footer: {
                    Text("Ces pages s’ouvrent dans Safari.")
                }
                .listRowBackground(Theme.card)

                Section {
                    Button("Se déconnecter", role: .destructive) { confirmLogout = true }
                        .frame(minHeight: 44)
                    Button("Supprimer mon compte", role: .destructive) { deleteOpen = true }
                        .frame(minHeight: 44)
                } footer: {
                    Text("Genshin Tracker \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "")")
                }
                .listRowBackground(Theme.card)
            }
            .listStyle(.insetGrouped)
            .screenBackground()
            .navigationTitle("Réglages")
            .confirmationDialog("Se déconnecter de Genshin Tracker ?", isPresented: $confirmLogout, titleVisibility: .visible) {
                Button("Se déconnecter", role: .destructive) { Task { await model.logout() } }
            }
            .sheet(isPresented: $deleteOpen) { DeleteAccountView() }
        }
    }

    private var accessText: String {
        guard let billing = model.account?.billing else { return "—" }
        if billing.subscribed == true {
            if billing.canceling == true, let until = parseDate(billing.until) {
                return "Abonné jusqu’au \(until.formatted(.dateTime.day().month(.wide).year().locale(french)))"
            }
            return "Abonné"
        }
        if billing.trial == true, let ends = parseDate(billing.trialEnds) {
            return "Essai jusqu’au \(ends.formatted(.dateTime.day().month(.wide).year().locale(french)))"
        }
        return billing.active == true ? "Actif" : "Inactif"
    }

    private func siteLink(_ title: String, _ symbol: String, _ path: String) -> some View {
        Link(destination: API.page(path)) {
            HStack {
                Label(title, systemImage: symbol)
                Spacer()
                Image(systemName: "arrow.up.right").font(.footnote).foregroundStyle(.tertiary).accessibilityHidden(true)
            }
            .frame(minHeight: 44)
        }
    }
}

/// Suppression définitive du compte (POST /api/account/delete, mot de passe demandé, abonnement résilié par le serveur).
private struct DeleteAccountView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var password = ""
    @State private var busy = false
    @State private var error: String?
    @State private var confirm = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Text("Votre carnet, vos relevés et vos réglages seront effacés définitivement. Un abonnement en cours est résilié. Cette action ne peut pas être annulée.")
                    SecureField("Mot de passe", text: $password).textContentType(.password)
                } footer: {
                    if let error { Text(error).foregroundStyle(Theme.urgent) }
                }
                .listRowBackground(Theme.card)
                Section {
                    Button(role: .destructive) { confirm = true } label: {
                        HStack { Spacer(); if busy { ProgressView() } else { Text("Supprimer définitivement") }; Spacer() }.frame(minHeight: 44)
                    }
                    .disabled(password.isEmpty || busy)
                }
                .listRowBackground(Theme.card)
            }
            .screenBackground()
            .navigationTitle("Supprimer le compte")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Annuler") { dismiss() } } }
            .confirmationDialog("Supprimer définitivement votre compte ?", isPresented: $confirm, titleVisibility: .visible) {
                Button("Supprimer", role: .destructive) {
                    busy = true
                    error = nil
                    Task {
                        do {
                            try await model.deleteAccount(password: password)
                        } catch {
                            self.error = API.message(for: error)
                        }
                        busy = false
                    }
                }
            }
        }
    }
}
