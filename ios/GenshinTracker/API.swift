import Foundation
import Security

struct APIError: LocalizedError {
    let message: String
    let status: Int
    var errorDescription: String? { message }
}

/// Client de l'API du site (web/lib/api.mjs).
/// La session est le cookie `gt_session` (HttpOnly, SameSite=Strict) : on le lit dans la réponse de /api/login,
/// on le garde dans le trousseau et on le renvoie nous-mêmes. Ça évite de dépendre de la façon dont
/// HTTPCookieStorage traite SameSite, et la session survit aux relances de l'app (7 jours côté serveur).
enum API {
    #if DEBUG
    // Pour tester contre le site local : lancer avec la variable GT_ORIGIN=http://127.0.0.1:8788.
    static let origin = ProcessInfo.processInfo.environment["GT_ORIGIN"] ?? "https://genshin-tracker.com"
    #else
    static let origin = "https://genshin-tracker.com"
    #endif
    static let site = URL(string: origin)!

    private static let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.httpShouldSetCookies = false
        config.httpCookieAcceptPolicy = .never
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.timeoutIntervalForRequest = 20
        return URLSession(configuration: config)
    }()

    private struct ErrorBody: Decodable { let error: String? }

    @discardableResult
    static func send(_ path: String, method: String = "GET", body: [String: Any]? = nil) async throws -> Data {
        var request = URLRequest(url: URL(string: path, relativeTo: site)?.absoluteURL ?? site.appending(path: path))
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token = Keychain.token { request.setValue("gt_session=\(token)", forHTTPHeaderField: "Cookie") }
        if method != "GET" {
            // Le serveur refuse tout POST sans en-tête Origin égal à son adresse publique.
            request.setValue(origin, forHTTPHeaderField: "Origin")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONSerialization.data(withJSONObject: body ?? [:])
        }
        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIError(message: t("Réponse illisible du serveur."), status: 0) }
        if let url = http.url, let fields = http.allHeaderFields as? [String: String] {
            for cookie in HTTPCookie.cookies(withResponseHeaderFields: fields, for: url) where cookie.name == "gt_session" {
                Keychain.token = cookie.value.isEmpty ? nil : cookie.value
            }
        }
        guard (200..<300).contains(http.statusCode) else {
            let message = (try? JSONDecoder().decode(ErrorBody.self, from: data))?.error
            throw APIError(message: message.map { t($0) } ?? t("Le serveur a répondu avec l’erreur {n}.", ["n": http.statusCode]), status: http.statusCode)
        }
        return data
    }

    /// URL absolue d'une image servie par le site (« /assets/portraits/Furina.png »).
    static func asset(_ path: String?) -> URL? {
        guard let path, !path.isEmpty else { return nil }
        return URL(string: path, relativeTo: site)?.absoluteURL
    }

    /// Page du site, dans la langue de l'app (/en/… en anglais, comme web/lib/i18n.mjs localePath).
    static func page(_ path: String) -> URL {
        let localized = currentLanguage == .en && path.hasPrefix("/") && !path.hasPrefix("/simulator") && !path.hasPrefix("/api") ? (path == "/" ? "/en" : "/en" + path) : path
        return URL(string: localized, relativeTo: site)?.absoluteURL ?? site
    }

    static func message(for error: Error) -> String {
        if let error = error as? APIError { return error.message }
        if error is URLError { return t("Connexion impossible. Vérifiez votre accès à Internet et réessayez.") }
        if error is DecodingError { return t("Réponse inattendue du serveur. Mettez l’app à jour ou réessayez plus tard.") }
        return error.localizedDescription
    }
}

/// Jeton de session dans le trousseau (accessible après le premier déverrouillage, jamais sauvegardé hors de l'appareil).
enum Keychain {
    private static var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "com.luxaudere.genshintracker",
         kSecAttrAccount as String: "gt_session"]
    }

    static var token: String? {
        get {
            var q = query
            q[kSecReturnData as String] = true
            q[kSecMatchLimit as String] = kSecMatchLimitOne
            var out: AnyObject?
            guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
            return String(data: data, encoding: .utf8)
        }
        set {
            SecItemDelete(query as CFDictionary)
            guard let newValue, let data = newValue.data(using: .utf8) else { return }
            var q = query
            q[kSecValueData as String] = data
            q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(q as CFDictionary, nil)
        }
    }
}

/// Dernières réponses gardées sur l'appareil pour ouvrir l'app hors ligne.
enum DiskCache {
    private static func url(_ name: String) -> URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0].appending(path: name)
    }
    static func save(_ data: Data, as name: String) { try? data.write(to: url(name), options: .atomic) }
    static func load(_ name: String) -> Data? { try? Data(contentsOf: url(name)) }
    static func remove(_ name: String) { try? FileManager.default.removeItem(at: url(name)) }
}
