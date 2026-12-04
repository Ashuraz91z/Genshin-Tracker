import SwiftUI

/// Connexion et inscription (POST /api/login, /api/register). Pas de captcha ni de 2FA côté joueur :
/// la double authentification du site ne protège que les pages d'administration.
struct LoginView: View {
    @Environment(AppModel.self) private var model
    @State private var creating = false
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var newsletter = false
    @State private var terms = false
    @State private var busy = false
    @State private var error: String?
    @State private var forgotOpen = false

    private var canSubmit: Bool {
        let base = name.trimmingCharacters(in: .whitespaces).count >= 3 && !password.isEmpty
        return creating ? base && email.contains("@") && password.count >= 8 && terms : base
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(spacing: 8) {
                        Image("mark").resizable().frame(width: 64, height: 64).accessibilityHidden(true)
                        Text("Genshin Tracker").font(.largeTitle.bold())
                        Text(t("Votre carnet de progression Genshin Impact")).foregroundStyle(.secondary).multilineTextAlignment(.center)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 12)
                    .listRowBackground(Color.clear)
                }

                Section {
                    Picker(t("Mode"), selection: $creating) {
                        Text(t("Connexion")).tag(false)
                        Text(t("Créer un compte")).tag(true)
                    }
                    .pickerStyle(.segmented)
                    .listRowBackground(Color.clear)
                }

                Section {
                    TextField(t("Pseudo"), text: $name)
                        .textContentType(.username)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    if creating {
                        TextField(t("Adresse e-mail"), text: $email)
                            .textContentType(.emailAddress)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled()
                    }
                    SecureField(t("Mot de passe"), text: $password)
                        .textContentType(creating ? .newPassword : .password)
                } footer: {
                    if creating { Text(t("Pseudo : 3 à 32 lettres, chiffres, espaces ou tirets. Mot de passe : 8 caractères minimum.")) }
                }
                .listRowBackground(Theme.card)

                if creating {
                    Section {
                        Toggle(isOn: $terms) {
                            Text(LocalizedStringKey(t("J’accepte les [conditions d’utilisation](https://genshin-tracker.com/conditions-utilisation) et la [politique de confidentialité](https://genshin-tracker.com/confidentialite)")))
                        }
                        Toggle(t("Recevoir les nouveautés par e-mail"), isOn: $newsletter)
                    } footer: {
                        Text(t("L’essai gratuit commence à la création du compte. Un e-mail de vérification vous sera envoyé."))
                    }
                    .listRowBackground(Theme.card)
                }

                if let error {
                    Section {
                        Label(error, image: "icon-info").foregroundStyle(Theme.urgent)
                    }
                    .listRowBackground(Theme.card)
                    .accessibilityAddTraits(.isStaticText)
                }

                Section {
                    Button(action: submit) {
                        HStack {
                            Spacer()
                            if busy { ProgressView() } else { Text(creating ? t("Créer mon compte") : t("Se connecter")).bold() }
                            Spacer()
                        }
                        .frame(minHeight: 44)
                    }
                    .disabled(!canSubmit || busy)
                    .listRowBackground(canSubmit ? Theme.gold : Theme.card)
                    .foregroundStyle(canSubmit ? Theme.night : .secondary)
                }
                if !creating {
                    Section {
                        Button(t("Mot de passe oublié ?")) { forgotOpen = true }
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .listRowBackground(Color.clear)
                    }
                }
            }
            .screenBackground()
            .onSubmit(submit)
            .onChange(of: creating) { error = nil }
            .sheet(isPresented: $forgotOpen) { ForgotPasswordView() }
        }
    }

    private func submit() {
        guard canSubmit, !busy else { return }
        busy = true
        error = nil
        Task {
            do {
                let trimmed = name.trimmingCharacters(in: .whitespaces)
                if creating {
                    try await model.register(name: trimmed, email: email.trimmingCharacters(in: .whitespaces), password: password, newsletter: newsletter)
                } else {
                    try await model.login(name: trimmed, password: password)
                }
            } catch {
                self.error = API.message(for: error)
            }
            busy = false
        }
    }
}

/// POST /api/password/forgot : le lien de réinitialisation arrive par e-mail et s'ouvre sur le site.
struct ForgotPasswordView: View {
    @Environment(AppModel.self) private var model
    @Environment(\.dismiss) private var dismiss
    @State private var email = ""
    @State private var busy = false
    @State private var result: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField(t("Adresse e-mail du compte"), text: $email)
                        .textContentType(.emailAddress)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                } footer: {
                    Text(result ?? t("Nous vous envoyons un lien pour choisir un nouveau mot de passe."))
                }
                .listRowBackground(Theme.card)
                Section {
                    Button {
                        busy = true
                        Task {
                            do {
                                try await model.forgotPassword(email: email.trimmingCharacters(in: .whitespaces))
                                result = t("Si un compte utilise cette adresse, un e-mail vient de partir. Pensez à vérifier les indésirables.")
                            } catch {
                                result = API.message(for: error)
                            }
                            busy = false
                        }
                    } label: {
                        HStack { Spacer(); if busy { ProgressView() } else { Text(t("Envoyer le lien")) }; Spacer() }.frame(minHeight: 44)
                    }
                    .disabled(!email.contains("@") || busy)
                    .listRowBackground(Theme.card)
                }
            }
            .screenBackground()
            .navigationTitle(t("Mot de passe oublié"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button(t("Fermer")) { dismiss() } } }
        }
    }
}
