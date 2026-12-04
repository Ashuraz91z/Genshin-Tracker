import Foundation
import Observation

enum AppTab: Hashable { case home, characters, teams, inventory, more }

/// Équipes de genshin-builds.com (web/public/assets/teams-genshin-builds.json).
struct SourcedTeamsFile: Decodable {
    struct Member: Decodable { var key: String; var role: String; var weapons: [String] = [] }
    struct Entry: Decodable { var character: String; var rank: Int; var tier: String?; var url: String; var members: [Member] }
    var fetchedAt: String?
    var teams: [Entry] = []
}

/// État partagé de l'app : session, compte, catalogue et données de référence du site.
@Observable @MainActor
final class AppModel {
    var signedIn = Keychain.token != nil
    var account: Account?
    var catalogue = Catalogue()
    var planner: PlannerData?
    var simMetadata: SimMetadata?
    var sourcedTeams: SourcedTeamsFile?
    /// Erreur de chargement quand rien n'est encore affiché.
    var loadError: String?
    /// Erreur ponctuelle (rafraîchissement, enregistrement) montrée en alerte.
    var notice: String?
    /// Message de confirmation, montré brièvement.
    var toast: String?
    var tab: AppTab = .home
    var morePath: [MoreSection] = []
    /// Lien de réinitialisation du mot de passe ouvert dans l'app.
    var resetToken: String?
    var language = currentLanguage
    var appearance = Appearance(rawValue: UserDefaults.standard.string(forKey: "gt-appearance") ?? "") ?? .system

    private var started = false
    private var catalogueLanguage: Language?

    var data: GameData { account?.data ?? GameData() }
    var prefs: Prefs { account?.prefs ?? Prefs() }
    var teams: [Team] { account?.teams ?? [] }

    func start() async {
        guard !started else { return }
        started = true
        if let cached = DiskCache.load(file("catalogue")), let decoded = try? JSONDecoder().decode(Catalogue.self, from: cached) { catalogue = decoded }
        guard signedIn else { await loadCatalogue(); return }
        if let cached = DiskCache.load("account.json"), let decoded = try? JSONDecoder().decode(Account.self, from: cached) { account = decoded }
        await refresh()
    }

    private func file(_ name: String) -> String { "\(name).\(currentLanguage.rawValue).json" }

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
        await loadCatalogue()
    }

    private func loadCatalogue() async {
        guard catalogueLanguage != currentLanguage else { return }
        if let raw = try? await API.send(currentLanguage == .en ? "/api/catalogue?lang=en" : "/api/catalogue"),
           let decoded = try? JSONDecoder().decode(Catalogue.self, from: raw), !decoded.isEmpty {
            catalogue = decoded
            catalogueLanguage = currentLanguage
            DiskCache.save(raw, as: file("catalogue"))
        }
    }

    /// Fichier statique du site, gardé sur l'appareil (repli hors ligne).
    private func asset<T: Decodable>(_ path: String, cache: String) async -> T? {
        if let raw = try? await API.send(path), let decoded = try? JSONDecoder().decode(T.self, from: raw) {
            DiskCache.save(raw, as: cache)
            return decoded
        }
        return DiskCache.load(cache).flatMap { try? JSONDecoder().decode(T.self, from: $0) }
    }

    /// Coûts et jours des donjons (planner.json), chargés une fois par langue.
    func loadPlanner() async {
        guard planner == nil else { return }
        planner = await asset(currentLanguage == .en ? "/assets/planner.en.json" : "/assets/planner.json", cache: file("planner"))
    }

    func loadSimMetadata() async {
        guard simMetadata == nil else { return }
        simMetadata = await asset("/simulator/data.json", cache: "simulator.json")
    }

    func loadSourcedTeams() async {
        guard sourcedTeams == nil else { return }
        sourcedTeams = await asset("/assets/teams-genshin-builds.json", cache: "teams-genshin-builds.json")
    }

    func setLanguage(_ choice: Language?) {
        GenshinTracker.setLanguage(choice)
        language = currentLanguage
        planner = nil
        catalogueLanguage = nil
        if let cached = DiskCache.load(file("catalogue")), let decoded = try? JSONDecoder().decode(Catalogue.self, from: cached) { catalogue = decoded }
        Task { await loadCatalogue(); await loadPlanner() }
    }

    func setAppearance(_ value: Appearance) {
        appearance = value
        UserDefaults.standard.set(value.rawValue, forKey: "gt-appearance")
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
        guard Keychain.token != nil else { throw APIError(message: t("La session n’a pas pu être ouverte. Réessayez."), status: 0) }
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

    /// Réponses de /api/prefs, /api/teams, /api/manual-artifacts : le compte sans `billing`, qu'on garde.
    private func apply(_ raw: Data) throws {
        var next = try JSONDecoder().decode(Account.self, from: raw)
        next.billing = next.billing ?? account?.billing
        account = next
    }

    func savePrefs(_ prefs: [String: Any]) async {
        do { try apply(try await API.send("/api/prefs", method: "POST", body: prefs)) } catch { notice = API.message(for: error) }
    }

    /// Enregistre une équipe et renvoie sa version enregistrée (avec son identifiant).
    @discardableResult
    func saveTeam(_ team: Team) async throws -> Team? {
        try apply(try await API.send("/api/teams", method: "POST", body: team.payload))
        return team.id.flatMap { id in teams.first { $0.id == id } } ?? teams.last
    }

    func removeTeam(_ id: String) async throws {
        try apply(try await API.send("/api/teams/" + (id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id), method: "DELETE"))
    }

    func saveArtifact(_ body: [String: Any]) async throws {
        try apply(try await API.send("/api/manual-artifacts", method: "POST", body: body))
    }

    func removeArtifact(_ id: String) async throws {
        try apply(try await API.send("/api/manual-artifacts/" + (id.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? id), method: "DELETE"))
    }

    func flash(_ text: String) {
        toast = text
        Task { try? await Task.sleep(for: .seconds(4)); if toast == text { toast = nil } }
    }
}
