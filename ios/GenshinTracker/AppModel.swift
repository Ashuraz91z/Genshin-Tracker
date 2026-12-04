import Foundation
import Observation

enum Tab: Hashable { case home, characters, inventory, primos, settings }

/// État partagé de l'app : session, compte et catalogue.
@Observable @MainActor
final class AppModel {
    var signedIn = Keychain.token != nil
    var account: Account?
    var catalogue = Catalogue()
    /// Erreur de chargement quand rien n'est encore affiché.
    var loadError: String?
    /// Erreur ponctuelle (rafraîchissement, enregistrement) montrée en alerte.
    var notice: String?
    var tab: Tab = .home

    private var started = false
    private var catalogueLoaded = false

    var data: GameData { account?.data ?? GameData() }
    var prefs: Prefs { account?.prefs ?? Prefs() }

    func start() async {
        guard !started else { return }
        started = true
        if let cached = DiskCache.load("catalogue.json"), let decoded = try? JSONDecoder().decode(Catalogue.self, from: cached) {
            catalogue = decoded
        }
        guard signedIn else { return }
        if let cached = DiskCache.load("account.json"), let decoded = try? JSONDecoder().decode(Account.self, from: cached) {
            account = decoded
        }
        await refresh()
    }

    func refresh() async {
        loadError = nil
        do {
            let raw = try await API.send("/api/account")
            account = try JSONDecoder().decode(Account.self, from: raw)
            DiskCache.save(raw, as: "account.json")
        } catch let error as APIError where error.status == 401 {
            signOutLocally()
            return
        } catch {
            if account == nil { loadError = API.message(for: error) } else { notice = API.message(for: error) }
        }
        if !catalogueLoaded, let raw = try? await API.send("/api/catalogue"),
           let decoded = try? JSONDecoder().decode(Catalogue.self, from: raw), !decoded.isEmpty {
            catalogue = decoded
            catalogueLoaded = true
            DiskCache.save(raw, as: "catalogue.json")
        }
    }

    func login(name: String, password: String) async throws {
        try await API.send("/api/login", method: "POST", body: ["name": name, "password": password])
        try await didSignIn()
    }

    /// Mêmes champs que le formulaire du site (web/components/AuthScreen.jsx) ; les CGU sont acceptées dans l'écran.
    func register(name: String, email: String, password: String, newsletter: Bool) async throws {
        try await API.send("/api/register", method: "POST",
                           body: ["name": name, "email": email, "password": password, "newsletter": newsletter, "terms": true])
        try await didSignIn()
    }

    func forgotPassword(email: String) async throws {
        try await API.send("/api/password/forgot", method: "POST", body: ["email": email])
    }

    private func didSignIn() async throws {
        guard Keychain.token != nil else { throw APIError(message: "La session n’a pas pu être ouverte. Réessayez.", status: 0) }
        signedIn = true
        tab = .home
        await refresh()
    }

    func logout() async {
        _ = try? await API.send("/api/logout", method: "POST")
        signOutLocally()
    }

    func deleteAccount(password: String) async throws {
        try await API.send("/api/account/delete", method: "POST", body: ["password": password])
        signOutLocally()
    }

    func signOutLocally() {
        Keychain.token = nil
        DiskCache.remove("account.json")
        account = nil
        signedIn = false
        started = true
    }

    /// POST /api/prefs renvoie le compte sans `billing` : on garde celui qu'on avait.
    func savePrefs(_ prefs: [String: Any]) async {
        do {
            let raw = try await API.send("/api/prefs", method: "POST", body: prefs)
            var next = try JSONDecoder().decode(Account.self, from: raw)
            next.billing = next.billing ?? account?.billing
            account = next
        } catch {
            notice = API.message(for: error)
        }
    }
}
