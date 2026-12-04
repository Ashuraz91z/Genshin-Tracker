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
    var teams: [Team]
    var manualArtifacts: [ManualArtifact]
    var devices: [Device]
    var scans: [Scan]

    enum CodingKeys: String, CodingKey { case user, billing, locked, data, customizations, devices, scans }
    private struct Customizations: Decodable {
        var prefs: Prefs?
        var teams: Lossy<Team>?
        var artifacts: Lossy<ManualArtifact>?
    }

    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        user = try? c.decode(AccountUser.self, forKey: .user)
        billing = try? c.decode(Billing.self, forKey: .billing)
        locked = (try? c.decode(Bool.self, forKey: .locked)) ?? false
        data = try? c.decode(GameData.self, forKey: .data)
        let custom = try? c.decode(Customizations.self, forKey: .customizations)
        prefs = custom?.prefs ?? Prefs()
        teams = custom?.teams?.items ?? []
        manualArtifacts = custom?.artifacts?.items ?? []
        devices = (try? c.decode(Lossy<Device>.self, forKey: .devices))?.items ?? []
        scans = (try? c.decode(Lossy<Scan>.self, forKey: .scans))?.items ?? []
    }
}

struct AccountUser: Decodable {
    var name: String?
    var email: String?
    var emailVerified: Bool?
    var newsletter: Bool?
    var admin: Bool?
}

/// Correction d'artéfact saisie à la main (customizations.artifacts).
struct ManualArtifact: Decodable {
    var id: String
    var characterKey: String?
    var source: String?
}

/// Équipe enregistrée (web/lib/customization.mjs validateTeam).
struct Team: Codable, Identifiable, Hashable {
    var id: String?
    var name: String
    var characters: [String]
    var duration = 20
    var enemyLevel = 100
    var resistance: Double = 10
    var iterations = 100
    var rotation = ""
    var energy = "normal"

    init(name: String, characters: [String] = []) { self.name = name; self.characters = characters }

    enum CodingKeys: String, CodingKey { case id, name, characters, duration, enemyLevel, resistance, iterations, rotation, energy }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try? c.decode(String.self, forKey: .id)
        name = try c.decode(String.self, forKey: .name)
        characters = (try? c.decode([String].self, forKey: .characters)) ?? []
        duration = (try? c.decode(Int.self, forKey: .duration)) ?? 20
        enemyLevel = (try? c.decode(Int.self, forKey: .enemyLevel)) ?? 100
        resistance = (try? c.decode(Double.self, forKey: .resistance)) ?? 10
        iterations = (try? c.decode(Int.self, forKey: .iterations)) ?? 100
        rotation = (try? c.decode(String.self, forKey: .rotation)) ?? ""
        energy = (try? c.decode(String.self, forKey: .energy)) ?? "normal"
    }

    var payload: [String: Any] {
        var out: [String: Any] = ["name": name, "characters": characters.filter { !$0.isEmpty }, "duration": duration, "enemyLevel": enemyLevel,
                                  "resistance": resistance, "iterations": iterations, "rotation": rotation, "energy": energy]
        if let id { out["id"] = id }
        return out
    }
}

/// Relevé reçu (journal des scans, web/components/Collection.jsx Activity).
struct Scan: Decodable, Identifiable {
    var id: String
    var captured: String?
    var received: String?
    var device: String?
    var report: Report
    var counts: [String: Int]
    var applied: [String: String]

    struct Event: Decodable { var at: String?; var message: String }
    struct Partial: Decodable { var key: String }
    struct Report: Decodable {
        var status: String?
        var errors: [String] = []
        var errorCount = 0
        var rejectedArtifacts = 0
        var partialCharacters: [Partial] = []
        var events: [Event] = []
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: AnyKey.self)
            status = try? c.decode(String.self, forKey: AnyKey(stringValue: "status"))
            errors = (try? c.decode([String].self, forKey: AnyKey(stringValue: "errors"))) ?? []
            errorCount = (try? c.decode(Int.self, forKey: AnyKey(stringValue: "errorCount"))) ?? 0
            rejectedArtifacts = (try? c.decode(Int.self, forKey: AnyKey(stringValue: "rejectedArtifacts"))) ?? 0
            partialCharacters = (try? c.decode(Lossy<Partial>.self, forKey: AnyKey(stringValue: "partialCharacters")))?.items ?? []
            events = (try? c.decode(Lossy<Event>.self, forKey: AnyKey(stringValue: "events")))?.items ?? []
        }
    }

    enum CodingKeys: String, CodingKey { case id = "scan_id", captured, received, device, report, counts, applied }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        id = try c.decode(String.self, forKey: .id)
        captured = try? c.decode(String.self, forKey: .captured)
        received = try? c.decode(String.self, forKey: .received)
        device = try? c.decode(String.self, forKey: .device)
        report = try c.decode(Report.self, forKey: .report)
        counts = (try? c.decode(LossyDict<Int>.self, forKey: .counts))?.items ?? [:]
        applied = (try? c.decode(LossyDict<String>.self, forKey: .applied))?.items ?? [:]
    }
}

/// web/lib/billing.mjs billingView : dates en ISO 8601.
struct Billing: Decodable {
    var enabled: Bool?
    var status: String?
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
    var farmPriority: [String]?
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
    /// Date du dernier relevé de chaque catégorie (`materials`, …).
    var watermarks: [String: String] = [:]

    init() {}
    enum CodingKeys: String, CodingKey { case characters, weapons, artifacts, materials, profile, updatedAt, watermarks }
    init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        characters = (try? c.decode(Lossy<Character>.self, forKey: .characters))?.items ?? []
        weapons = (try? c.decode(Lossy<Weapon>.self, forKey: .weapons))?.items ?? []
        artifacts = (try? c.decode(Lossy<Artifact>.self, forKey: .artifacts))?.items ?? []
        materials = (try? c.decode(LossyDict<Int>.self, forKey: .materials))?.items ?? [:]
        profile = try? c.decode(Profile.self, forKey: .profile)
        updatedAt = try? c.decode(String.self, forKey: .updatedAt)
        watermarks = (try? c.decode(LossyDict<String>.self, forKey: .watermarks))?.items ?? [:]
    }

    var isEmpty: Bool { characters.isEmpty && weapons.isEmpty && artifacts.isEmpty && materials.isEmpty }
}

struct Profile: Decodable {
    var at: String?
    var nickname: String?
    var uid: String?
    var adventureRank: Int?
    var worldLevel: Int?
}

struct Talent: Codable, Hashable {
    var auto: Int?
    var skill: Int?
    var burst: Int?
    subscript(_ name: String) -> Int {
        switch name { case "auto": auto ?? 1; case "skill": skill ?? 1; default: burst ?? 1 }
    }
}

let talentNames = ["auto", "skill", "burst"]

struct Character: Codable, Hashable, Identifiable {
    var key: String
    var level: Int?
    var ascension: Int?
    var constellation: Int?
    var talent: Talent?
    var id: String { key }
}

struct Weapon: Codable, Hashable {
    var key: String
    var level: Int?
    var ascension: Int?
    var refinement: Int?
    var location: String?
    var lock: Bool?
}

struct Substat: Codable, Hashable {
    var key: String
    var value: Double?
}

struct Artifact: Codable, Hashable {
    var setKey: String
    var slotKey: String
    var level: Int?
    var rarity: Int?
    var mainStatKey: String?
    var location: String?
    var lock: Bool?
    var substats: [Substat]?
    var startLines: Int?
    /// Présent sur une pièce corrigée à la main (identifiant de la correction).
    var manualId: String?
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
    func weaponName(_ key: String) -> String { weapons[key]?.name ?? key }
    func pieceName(_ artifact: Artifact) -> String? { artifacts[artifact.setKey]?.pieces?[artifact.slotKey]?.name }
}

struct CatalogueCharacter: Decodable {
    var name: String?
    var title: String?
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
    var rarities: [Int]?
    var effect2Pc: String?
    var effect4Pc: String?
    var pieces: [String: CataloguePiece]?
}

// MARK: - Libellés (web/components/Collection.jsx, web/lib/collection.mjs)

enum Element: String, CaseIterable, Identifiable {
    case pyro = "Pyro", hydro = "Hydro", anemo = "Anémo", electro = "Électro", cryo = "Cryo", geo = "Géo", dendro = "Dendro"
    var id: String { rawValue }
    var name: String { t(rawValue) }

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

func statName(_ key: String?) -> String { key.map { t(statNames[$0] ?? $0) } ?? "—" }
func slotName(_ key: String) -> String { t(slotNames[key] ?? key) }

/// « 10,5 % » pour les clés en pourcentage (suffixe « _ »), « 23 » sinon.
func statValue(_ key: String, _ value: Double?) -> String {
    guard let value else { return "—" }
    if key.hasSuffix("_") { return decimal(value) + " %" }
    return Int(value.rounded()).formatted(.number.locale(appLocale))
}

func number(_ n: Int) -> String { n.formatted(.number.locale(appLocale)) }
/// Comme Intl.NumberFormat du site : jusqu'à 3 décimales par défaut.
func decimal(_ x: Double, digits: Int = 1) -> String { x.formatted(.number.precision(.fractionLength(0...digits)).locale(appLocale)) }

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
    formatter.locale = appLocale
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
