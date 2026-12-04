import SwiftUI

/// Texte bilingue des pages qui ne passent pas par le dictionnaire du site (Help.jsx, ResetPassword.jsx, roadmap).
private func L(_ fr: String, _ en: String) -> String { currentLanguage == .en ? en : fr }

/// Aide et contact (web/components/Help.jsx) : FAQ, demandes et réponses (GET/POST /api/support), formulaire.
/// Les questions sur le paiement et la résiliation ne sont pas reprises : l'abonnement se gère sur le site.
struct HelpView: View {
    @Environment(AppModel.self) private var model

    struct Ticket: Decodable, Identifiable {
        struct Message: Decodable { var at: String?; var author: String?; var body: String }
        var id: String
        var subject: String
        var status: String?
        var messages: [Message] = []
    }
    private struct Tickets: Decodable { var tickets: [Ticket]? }

    @State private var tickets: [Ticket]?
    @State private var subject = ""
    @State private var message = ""
    @State private var replies: [String: String] = [:]
    @State private var busy = false
    @State private var notice: (text: String, error: Bool)?

    private var faq: [(String, String)] {
        [
            (L("Mon import ne fonctionne pas", "My import does not work"),
             L("Vérifiez que le fichier est un export au format GOOD (.json) de moins de 16 Mo. Si Kamera affiche des erreurs de lecture, relancez le scan avec le jeu en 1920×1080, en français, et sans fenêtre par-dessus. Le journal de la page Synchronisation détaille ce qui a été reçu ou conservé.",
               "Check that the file is a GOOD (.json) export under 16 MB. If Kamera shows reading errors, run the scan again with the game at 1920×1080, in French, and with no window on top. The log on the Sync page details what was received or kept.")),
            (L("Kamera n’arrive pas à se connecter", "Kamera cannot connect"),
             L("Générez un nouveau code dans Synchronisation (il expire après 10 minutes), ou connectez-vous directement avec votre pseudo et votre mot de passe dans l’onglet Connexion de l’application.",
               "Generate a new code in Sync (it expires after 10 minutes), or sign in directly with your username and password in the app’s Sign in tab.")),
            (L("Je n’ai pas reçu l’e-mail de confirmation", "I did not get the confirmation email"),
             L("Regardez dans les indésirables, puis utilisez « Renvoyer le lien de confirmation » dans Paramètres › Profil.",
               "Check your spam folder, then use “Resend the confirmation link” in Settings › Profile.")),
        ]
    }

    var body: some View {
        List {
            Section {
                Text(L("Les réponses aux questions fréquentes, et un formulaire pour nous écrire si quelque chose ne fonctionne pas.",
                       "Answers to frequently asked questions, and a form to write to us if something does not work."))
                    .font(.subheadline).foregroundStyle(.secondary)
                ForEach(faq, id: \.0) { q, a in
                    DisclosureGroup(q) { Text(a).font(.subheadline).foregroundStyle(.secondary) }
                }
            } header: {
                Text(L("Questions fréquentes", "Frequently asked questions"))
            }
            .cardRows()

            if let tickets, !tickets.isEmpty {
                Section(L("Vos demandes", "Your requests")) {
                    ForEach(tickets) { ticket in thread(ticket) }
                }
                .cardRows()
            }

            Section {
                TextField(L("Ex. : mon import ne passe pas", "E.g. my import does not go through"), text: Binding(get: { subject }, set: { subject = String($0.prefix(120)) }))
                    .accessibilityLabel(L("Sujet", "Subject"))
                TextField(L("Décrivez ce que vous faisiez et ce qui s’est passé.", "Describe what you were doing and what happened."),
                          text: Binding(get: { message }, set: { message = String($0.prefix(5000)) }), axis: .vertical)
                    .lineLimit(5...12)
                    .accessibilityLabel(L("Message", "Message"))
                Button { Task { await send() } } label: {
                    Text(busy ? L("Envoi…", "Sending…") : L("Envoyer", "Send")).frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .disabled(busy || subject.trimmingCharacters(in: .whitespaces).count < 3 || message.trimmingCharacters(in: .whitespaces).count < 10)
                if let notice { Text(notice.text).foregroundStyle(notice.error ? Theme.urgent : Theme.mint) }
            } header: {
                Text(L("Nous écrire", "Write to us"))
            }
            .cardRows()
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .scrollDismissesKeyboard(.interactively)
        .navigationTitle(L("Aide et contact", "Help and contact"))
        .refreshable { await load() }
        .task { await load() }
    }

    private func thread(_ ticket: Ticket) -> some View {
        let labels = ["open": L("En attente de réponse", "Awaiting reply"), "answered": L("Répondu", "Answered"), "closed": L("Fermé", "Closed")]
        return DisclosureGroup {
            ForEach(Array(ticket.messages.enumerated()), id: \.offset) { _, m in
                VStack(alignment: .leading, spacing: 4) {
                    Text("\(m.author == "admin" ? "Genshin Tracker" : L("Vous", "You")) · \(parseDate(m.at).map { $0.formatted(date: .abbreviated, time: .shortened) } ?? "")")
                        .font(.caption).foregroundStyle(m.author == "admin" ? Theme.gold : .secondary)
                    Text(m.body).font(.subheadline)
                }
                .padding(.vertical, 2)
            }
            TextField(L("Répondre", "Reply"), text: Binding(get: { replies[ticket.id] ?? "" }, set: { replies[ticket.id] = String($0.prefix(5000)) }), axis: .vertical)
                .lineLimit(2...6)
            Button(L("Envoyer la réponse", "Send reply")) { Task { await reply(ticket) } }
                .disabled(busy || (replies[ticket.id] ?? "").trimmingCharacters(in: .whitespaces).isEmpty)
        } label: {
            HStack {
                Text(ticket.subject).font(.subheadline.bold())
                Spacer()
                Pill(text: labels[ticket.status ?? ""] ?? (ticket.status ?? ""), color: ticket.status == "answered" ? Theme.mint : ticket.status == "closed" ? .secondary : Theme.gold)
            }
        }
    }

    private func load() async {
        if let raw = try? await API.send("/api/support"), let decoded = try? JSONDecoder().decode(Tickets.self, from: raw) { tickets = decoded.tickets }
    }

    private func send() async {
        busy = true; notice = nil
        do {
            // `website` : piège à robots du formulaire du site, laissé vide.
            let raw = try await API.send("/api/support", method: "POST", body: ["subject": subject, "body": message, "website": ""])
            let json = (try? JSONSerialization.jsonObject(with: raw)) as? [String: Any]
            subject = ""; message = ""
            await load()
            notice = ((json?["email"] as? String).map { L("Message envoyé. Nous vous répondrons à \($0).", "Message sent. We will reply to \($0).") } ?? L("Réponse envoyée.", "Reply sent."), false)
        } catch { notice = (API.message(for: error), true) }
        busy = false
    }

    private func reply(_ ticket: Ticket) async {
        busy = true; notice = nil
        do {
            try await API.send("/api/support/" + (ticket.id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? ticket.id), method: "POST", body: ["body": replies[ticket.id] ?? ""])
            replies[ticket.id] = nil
            await load()
            notice = (L("Réponse envoyée.", "Reply sent."), false)
        } catch { notice = (API.message(for: error), true) }
        busy = false
    }
}

/// Lien « /mot-de-passe?token=… » ouvert dans l'app (web/components/ResetPassword.jsx, POST /api/password/reset).
struct ResetPasswordView: View {
    let token: String
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var password = ""
    @State private var confirm = ""
    @State private var busy = false
    @State private var error = ""
    @State private var done = false

    var body: some View {
        NavigationStack {
            Form {
                if token.isEmpty {
                    Section(L("Lien incomplet", "Incomplete link")) {
                        Text(L("Ouvrez le lien reçu par e-mail en entier, ou refaites une demande depuis la page de connexion.",
                               "Open the link you received by email in full, or request a new one from the sign-in page."))
                    }
                    .cardRows()
                } else if done {
                    Section(L("Mot de passe modifié", "Password changed")) {
                        Text(L("Vous pouvez vous connecter avec votre nouveau mot de passe. Par sécurité, vos autres sessions ont été fermées ; vos PC associés restent reliés.",
                               "You can now sign in with your new password. For security, your other sessions have been closed; your linked PCs stay connected."))
                        Button(L("Se connecter", "Sign in")) { dismiss() }.buttonStyle(.borderedProminent)
                    }
                    .cardRows()
                } else {
                    Section {
                        SecureField(L("Nouveau mot de passe", "New password"), text: $password).textContentType(.newPassword)
                        SecureField(L("Confirmer le mot de passe", "Confirm password"), text: $confirm).textContentType(.newPassword)
                        if !error.isEmpty { Text(error).foregroundStyle(Theme.urgent) }
                        Button { Task { await submit() } } label: {
                            Text(busy ? L("Enregistrement…", "Saving…") : L("Enregistrer le mot de passe", "Save password")).frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(busy || password.count < 8 || confirm.isEmpty)
                    } header: {
                        Text(L("Choisir un nouveau mot de passe", "Choose a new password"))
                    } footer: {
                        Text(L("Utilisez un mot de passe d’au moins 8 caractères, différent de celui de votre compte HoYoverse.",
                               "Use a password of at least 8 characters, different from your HoYoverse account password."))
                    }
                    .cardRows()
                }
            }
            .screenBackground()
            .navigationTitle(L("Mot de passe", "Password"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Fermer")) { dismiss() } } }
        }
    }

    private func submit() async {
        error = ""
        guard password == confirm else { error = L("Les deux mots de passe ne correspondent pas.", "The two passwords do not match."); return }
        busy = true
        do {
            try await API.send("/api/password/reset", method: "POST", body: ["token": token, "password": password])
            done = true
        } catch { self.error = API.message(for: error) }
        busy = false
    }
}

/// Roadmap (web/app/roadmap/page.jsx), sans le lien de don.
struct RoadmapView: View {
    var body: some View {
        let now = [("icon-refresh", L("Chaque version de Genshin", "Every Genshin version"), L("Nouveaux personnages, armes et artéfacts, simulateur mis à jour.", "New characters, weapons and artifacts, simulator kept up to date.")),
                   ("icon-monitor", L("UID lu par le scanner", "UID read by the scanner"), L("Kamera FR relève votre UID Genshin tout seul.", "Kamera FR reads your Genshin UID by itself.")),
                   ("icon-star", L("Lettre d’information", "Newsletter"), L("Les nouveautés du carnet, pour les comptes qui l’ont acceptée.", "News about the notebook, for accounts that accepted it."))]
        let steps = [(L("25 €", "€25"), L("Application Android", "Android app"), L("Le compte développeur Google Play (environ 25 €, payé une seule fois) pour sortir le carnet sur le Play Store.", "The Google Play developer account (about €25, paid once) to publish the notebook on the Play Store.")),
                     (L("100 €", "€100"), L("Application iPhone", "iPhone app"), L("Le compte développeur Apple (environ 99 € par an) pour sortir le carnet sur l’App Store.", "The Apple developer account (about €99 a year) to publish the notebook on the App Store.")),
                     (L("Ensuite", "Then"), L("Paliers suivants", "Next milestones"), L("Annoncés ici dès qu’ils seront fixés, selon vos idées.", "Announced here as soon as they are set, based on your ideas."))]
        let later = [("icon-bulb", L("Assistant IA", "AI assistant"), L("Il répond à partir de votre compte : « qui monter en premier ? », « que me manque-t-il pour ce personnage ? »", "It answers from your account: “who should I level first?”, “what is missing for this character?”"), L("Chaque question est facturée par le fournisseur d’IA.", "Every question is billed by the AI provider.")),
                     ("icon-clock", L("Rappels", "Reminders"), L("Résine pleine, fin de bannière, domaine du jour : par e-mail ou notification.", "Full resin, banner ending, today’s domain: by email or notification."), L("Envoi de messages en grand nombre.", "Sending large volumes of messages.")),
                     ("icon-upload", L("Scan depuis le téléphone", "Scanning from your phone"), L("À partir de captures d’écran, sans PC Windows.", "From screenshots, without a Windows PC."), L("La lecture des images demande un serveur plus puissant.", "Reading images needs a more powerful server.")),
                     ("icon-shield", L("Sauvegardes hors serveur", "Off-server backups"), L("Une copie automatique de chaque carnet, ailleurs que sur le serveur.", "An automatic copy of each notebook, kept somewhere other than the server."), L("Stockage externe payé au mois.", "External storage paid monthly."))]
        List {
            Section {
                Text(L("La suite du voyage.", "The rest of the journey.")).font(.title.bold()).foregroundStyle(Theme.gold)
                Text(L("Genshin Tracker n’est pas fait pour gagner de l’argent. Les abonnements et les dons paient le site, et tout le reste revient au carnet. Voici ce qu’ils financeront ensuite.",
                       "Genshin Tracker is not built to make money. Subscriptions and donations pay for the site, and everything else goes back into the notebook. Here is what they will fund next."))
                    .foregroundStyle(.secondary)
            }
            .cardRows()

            Section(L("À chaque mise à jour", "With every update")) {
                ForEach(now, id: \.1) { icon, title, text in
                    row(icon: icon, title: title, text: text, badge: L("En cours", "In progress"))
                }
            }
            .cardRows()

            Section {
                ForEach(Array(steps.enumerated()), id: \.offset) { i, s in
                    HStack(alignment: .top, spacing: 12) {
                        Text("\(i + 1)").font(.headline).frame(width: 30, height: 30).background(Circle().fill(Theme.gold.opacity(0.2))).foregroundStyle(Theme.gold)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(s.0).font(.caption.bold()).foregroundStyle(Theme.gold)
                            Text(s.1).font(.headline)
                            Text(s.2).font(.subheadline).foregroundStyle(.secondary)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            } header: {
                Text(L("Chaque palier débloque une plateforme", "Each milestone unlocks a platform"))
            } footer: {
                Text(L("Chaque palier correspond à ce que les abonnements et les dons auront réuni. Quand il est atteint, on le lance.",
                       "Each milestone matches what subscriptions and donations have raised. When it is reached, we launch."))
            }
            .cardRows()

            Section {
                ForEach(later, id: \.1) { icon, title, text, cost in
                    VStack(alignment: .leading, spacing: 4) {
                        row(icon: icon, title: title, text: text, badge: nil)
                        Text("\(L("Pourquoi ça coûte :", "Why it costs money:")) \(cost)").font(.caption).foregroundStyle(.secondary)
                    }
                }
            } header: {
                Text(L("Quand les abonnements suivront", "When subscriptions cover the costs"))
            } footer: {
                Text(L("Ces fonctions coûtent chaque mois. Elles arriveront quand les abonnements couvriront ce coût, pas avant : pas de fonction lancée puis coupée.",
                       "These features cost money every month. They will arrive once subscriptions cover that cost, not before: no feature launched only to be switched off."))
            }
            .cardRows()

            Section {
                Text(L("Il vous manque quelque chose pour préparer vos sessions ? Décrivez-le. Chaque idée est lue par une personne, et les plus demandées passent en priorité.",
                       "Missing something to prepare your sessions? Describe it. Every idea is read by a person, and the most requested ones come first."))
                NavigationLink(value: MoreSection.help) { Label(L("Proposer une idée", "Suggest an idea"), image: "icon-bulb") }
            } header: {
                Text(L("Demander une fonctionnalité", "Request a feature"))
            }
            .cardRows()
        }
        .listStyle(.insetGrouped)
        .screenBackground()
        .navigationTitle(t("Roadmap"))
    }

    private func row(icon: String, title: String, text: String, badge: String?) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Icon(icon, size: 22).foregroundStyle(Theme.gold).frame(width: 28)
            VStack(alignment: .leading, spacing: 2) {
                HStack {
                    Text(title).font(.headline)
                    if let badge { Pill(text: badge, color: Theme.mint) }
                }
                Text(text).font(.subheadline).foregroundStyle(.secondary)
            }
        }
        .accessibilityElement(children: .combine)
    }
}
