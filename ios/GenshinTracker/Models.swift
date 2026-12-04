import Foundation

// Formes des réponses de l'API (web/lib/api.mjs, web/store.mjs). Décodage tolérant : un champ absent ou
// un élément mal formé est ignoré au lieu de faire échouer tout le compte.

/// GET /api/account : `{user, data, customizations, devices, scans, billing}` ou `{user, billing, locked: true}`.
struct Account: Decodable {
    var user: AccountUser?
    var billing: Billing?
    var locked: Bool
    var data: GameData?
    var prefs: Prefs
    var devices: [Device]

    enum CodingKeys: String, CodingKey { case user, billing, locked, data, customizations, devices }
    private struct Customizations: Decodable { var prefs: Prefs? }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        user = try? c.decode(AccountUser.self, forKey: .user)
        billing = try? c.decode(Billing.self, forKey: .billing)
        locked = (try? c.decode(Bool.self, forKey: .locked)) ?? false
        data = try? c.decode(GameData.self, forKey: .data)
        prefs = (try? c.decode(Customizations.self, forKey: .customizations))?.prefs ?? Prefs()
        devices = (try? c.decode(Lossy<Device>.self, forKey: .devices))?.items ?? []
    }
}

struct AccountUser: Decodable {
    var name: String?
    var email: String?
    var emailVerified: Bool?
    var admin: Bool?
}

/// web/lib/billing.mjs billingView : dates en ISO 8601.
struct Billing: Decodable {
    var active: Bool?
    var trial: Bool?
    var trialEnds: String?
    var subscribed: Bool?
    var until: String?
    var canceling: Bool?
}

struct Device: Decodable, Identifiable {
    var id: String
    var name: String?
    var created: String?
    var lastSeen: String?
    enum CodingKeys: String, CodingKey { case id, name, created, lastSeen = "last_seen" }
}

/// Réglages gardés sur le compte (web/lib/customization.mjs validatePrefs).
struct Prefs: Decodable, Equatable {
    var pity: Int?
    var guaranteed: Bool?
    var shopDone: String?
    var target: String?
    var sources: [String: SourcePref]?
}

struct SourcePref: Codable, Equatable {
    var on: Bool?
    var amount: Int?
}

/// Inventaire au format GOOD (web/lib/demo-account.mjs pour un exemple complet).
struct GameData: Decodable {
    var characters: [Character] = []
    var weapons: [Weapon] = []
    var artifacts: [Artifact] = []
    var materials: [String: Int] = [:]
    var profile: Profile?
    var updatedAt: String?

    init() {}
    enum CodingKeys: String, CodingKey { case characters, weapons, artifacts, materials, profile, updatedAt }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        characters = (try? c.decode(Lossy<Character>.self, forKey: .characters))?.items ?? []
        weapons = (try? c.decode(Lossy<Weapon>.self, forKey: .weapons))?.items ?? []
        artifacts = (try? c.decode(Lossy<Artifact>.self, forKey: .artifacts))?.items ?? []
        materials = (try? c.decode(LossyDict<Int>.self, forKey: .materials))?.items ?? [:]
        profile = try? c.decode(Profile.self, forKey: .profile)
        updatedAt = try? c.decode(String.self, forKey: .updatedAt)
    }

    var isEmpty: Bool { characters.isEmpty && weapons.isEmpty && artifacts.isEmpty && materials.isEmpty }
}

struct Profile: Decodable {
    var nickname: String?
    var uid: String?
    var adventureRank: Int?
    var worldLevel: Int?
}

struct Talent: Decodable, Hashable {
    var auto: Int?
    var skill: Int?
    var burst: Int?
}

struct Character: Decodable, Hashable, Identifiable {
    var key: String
    var level: Int?
    var ascension: Int?
    var constellation: Int?
    var talent: Talent?
    var id: String { key }
}

struct Weapon: Decodable, Hashable {
    var key: String
    var level: Int?
    var ascension: Int?
    var refinement: Int?
    var location: String?
    var lock: Bool?
}

struct Substat: Decodable, Hashable {
    var key: String
    var value: Double?
}

struct Artifact: Decodable, Hashable {
    var setKey: String
    var slotKey: String
    var level: Int?
    var rarity: Int?
    var mainStatKey: String?
    var location: String?
    var lock: Bool?
    var substats: [Substat]?
}

// MARK: - Catalogue (GET /api/catalogue, même fichier que web/public/assets/catalogue.json)

struct Catalogue: Decodable {
    var characters: [String: CatalogueCharacter] = [:]
    var weapons: [String: CatalogueItem] = [:]
    var materials: [String: CatalogueItem] = [:]
    var artifacts: [String: CatalogueSet] = [:]

    init() {}
    enum CodingKeys: String, CodingKey { case characters, weapons, materials, artifacts }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        characters = (try? c.decode(LossyDict<CatalogueCharacter>.self, forKey: .characters))?.items ?? [:]
        weapons = (try? c.decode(LossyDict<CatalogueItem>.self, forKey: .weapons))?.items ?? [:]
        materials = (try? c.decode(LossyDict<CatalogueItem>.self, forKey: .materials))?.items ?? [:]
        artifacts = (try? c.decode(LossyDict<CatalogueSet>.self, forKey: .artifacts))?.items ?? [:]
    }

    var isEmpty: Bool { characters.isEmpty }
    func characterName(_ key: String) -> String { characters[key]?.name ?? key }
    func materialName(_ key: String) -> String { materials[key]?.name ?? key }
    func setName(_ key: String) -> String { artifacts[key]?.name ?? key }
    func artifactImage(_ artifact: Artifact) -> String? { artifacts[artifact.setKey]?.pieces?[artifact.slotKey]?.image }
    func element(of key: String) -> Element? { Element(catalogue: characters[key]?.element) }
}

struct CatalogueCharacter: Decodable {
    var name: String?
    var rarity: Int?
    var element: String?
    var weapon: String?
    var portrait: String?
}

struct CatalogueItem: Decodable {
    var name: String?
    var rarity: Int?
    var image: String?
    var weapon: String?
}

struct CataloguePiece: Decodable {
    var name: String?
    var image: String?
}

struct CatalogueSet: Decodable {
    var name: String?
    var rarity: Int?
    var effect2Pc: String?
    var effect4Pc: String?
    var pieces: [String: CataloguePiece]?
}

// MARK: - Libellés (web/components/Collection.jsx, web/lib/collection.mjs)

enum Element: String, CaseIterable, Identifiable {
    case pyro = "Pyro", hydro = "Hydro", anemo = "Anémo", electro = "Électro", cryo = "Cryo", geo = "Géo", dendro = "Dendro"
    var id: String { rawValue }

    /// Le catalogue mélange « Anemo » et « Anémo » ; « Aucun » (Voyageur) n'a pas d'élément.
    init?(catalogue name: String?) {
        let fixed = ["Anemo": "Anémo", "Electro": "Électro", "Geo": "Géo"][name ?? ""] ?? name ?? ""
        self.init(rawValue: fixed)
    }

    var symbol: String {
        switch self {
        case .pyro: "icon-pyro"
        case .hydro: "icon-hydro"
        case .anemo: "icon-anemo"
        case .electro: "icon-electro"
        case .cryo: "icon-cryo"
        case .geo: "icon-geo"
        case .dendro: "icon-dendro"
        }
    }

    /// Mêmes teintes que le site (globals.css, [data-element]).
    var hex: UInt32 {
        switch self {
        case .pyro: 0xfb923c
        case .hydro: 0x38bdf8
        case .anemo: 0x2dd4bf
        case .electro: 0xc084fc
        case .cryo: 0x7dd3e8
        case .geo: 0xeab308
        case .dendro: 0x4ade80
        }
    }
}

let slotOrder = ["flower", "plume", "sands", "goblet", "circlet"]
let slotNames = ["flower": "Fleur", "plume": "Plume", "sands": "Sablier", "goblet": "Coupe", "circlet": "Couronne"]
let statNames = ["hp": "PV", "hp_": "PV %", "atk": "ATQ", "atk_": "ATQ %", "def": "DÉF", "def_": "DÉF %",
                 "enerRech_": "Recharge d’énergie", "eleMas": "Maîtrise élémentaire", "critRate_": "Taux CRIT",
                 "critDMG_": "DGT CRIT", "heal_": "Bonus de soins", "physical_dmg_": "DGT physiques",
                 "pyro_dmg_": "Bonus DGT Pyro", "hydro_dmg_": "Bonus DGT Hydro", "anemo_dmg_": "Bonus DGT Anémo",
                 "electro_dmg_": "Bonus DGT Électro", "cryo_dmg_": "Bonus DGT Cryo", "geo_dmg_": "Bonus DGT Géo",
                 "dendro_dmg_": "Bonus DGT Dendro"]

func statName(_ key: String?) -> String { key.map { statNames[$0] ?? $0 } ?? "—" }

/// « 10,5 % » pour les clés en pourcentage (suffixe « _ »), « 23 » sinon.
func statValue(_ key: String, _ value: Double?) -> String {
    guard let value else { return "—" }
    if key.hasSuffix("_") { return value.formatted(.number.precision(.fractionLength(0...1)).locale(french)) + " %" }
    return Int(value.rounded()).formatted(.number.locale(french))
}

let french = Locale(identifier: "fr_FR")
func number(_ n: Int) -> String { n.formatted(.number.locale(french)) }

/// Dates ISO 8601 du serveur, avec ou sans millisecondes.
func parseDate(_ text: String?) -> Date? {
    guard let text else { return nil }
    let withFraction = ISO8601DateFormatter()
    withFraction.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
    return withFraction.date(from: text) ?? ISO8601DateFormatter().date(from: text)
}

func relative(_ text: String?) -> String? {
    guard let date = parseDate(text) else { return nil }
    let formatter = RelativeDateTimeFormatter()
    formatter.locale = french
    return formatter.localizedString(for: date, relativeTo: Date())
}

// MARK: - Décodage tolérant

private struct Skip: Decodable { init(from decoder: Decoder) throws {} }

/// Tableau dont les éléments illisibles sont ignorés.
struct Lossy<T: Decodable>: Decodable {
    var items: [T] = []
    init(from decoder: Decoder) throws {
        var c = try decoder.unkeyedContainer()
        while !c.isAtEnd {
            if let item = try? c.decode(T.self) { items.append(item) } else { _ = try? c.decode(Skip.self) }
        }
    }
}

struct AnyKey: CodingKey {
    var stringValue: String
    var intValue: Int? { nil }
    init(stringValue: String) { self.stringValue = stringValue }
    init?(intValue: Int) { return nil }
}

/// Dictionnaire dont les valeurs illisibles sont ignorées.
struct LossyDict<T: Decodable>: Decodable {
    var items: [String: T] = [:]
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: AnyKey.self)
        for key in c.allKeys {
            if let value = try? c.decode(T.self, forKey: key) { items[key.stringValue] = value }
        }
    }
}
