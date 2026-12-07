import Foundation

// Port of InventoryKamera's text rules (FrenchRecognition.cs, GenshinProcesor.cs): OCR text -> GOOD keys.
struct Recognition {
    static let stats: [String: String] = {
        var s = ["hp": "hp", "hp%": "hp_", "atk": "atk", "atk%": "atk_", "def": "def", "def%": "def_",
                 "energyrecharge": "enerRech_", "elementalmastery": "eleMas", "healingbonus": "heal_",
                 "critrate": "critRate_", "critdmg": "critDMG_", "physicaldmgbonus": "physical_dmg_"]
        for e in ["pyro", "hydro", "dendro", "electro", "anemo", "cryo", "geo"] { s["\(e)dmgbonus"] = "\(e)_dmg_" }
        return s
    }()
    static let slots = ["flower", "plume", "sands", "goblet", "circlet"]

    let replacements: [String: String]   // normalized French -> English
    let pattern: NSRegularExpression
    let pieces: [String: String]         // compact piece name (EN and FR) -> set GOOD key
    let characters: [String: String]     // compact character name (EN and FR) -> character GOOD key

    init(dataDir: URL) throws {
        func json(_ name: String) throws -> Any {
            try JSONSerialization.jsonObject(with: Data(contentsOf: dataDir.appendingPathComponent(name)))
        }
        let aliases = try json("french-aliases.json") as! [String: String]
        var map: [String: String] = [:]
        for (fr, en) in aliases { map[Self.normalize(fr)] = en }
        let extra = ["PV": "HP", "ATQ": "ATK", "DÉF": "DEF", "Recharge d'énergie": "Energy Recharge",
                     "Maîtrise élémentaire": "Elemental Mastery", "Bonus de soins": "Healing Bonus",
                     "Taux CRIT": "CRIT Rate", "DGT CRIT": "CRIT DMG", "Bonus de DGT physiques": "Physical DMG Bonus",
                     "Équipé par": "Equipped", "Équipé": "Equipped", "Equipped": "Equipped", "pièces": "piece",
                     "Voyageur": "Traveler", "Voyageuse": "Traveler", "Nomade": "Wanderer"]
        for (fr, en) in extra { map[Self.normalize(fr)] = en }
        for e in ["Pyro", "Hydro", "Cryo", "Anémo", "Géo", "Électro", "Dendro"] {
            map[Self.normalize("Bonus de DGT " + e)] = Self.normalize(e) + " DMG Bonus"
        }
        replacements = map
        let alternation = map.keys.sorted { $0.count > $1.count }
            .map { NSRegularExpression.escapedPattern(for: $0).replacingOccurrences(of: " ", with: "\\s*") }
            .joined(separator: "|")
        pattern = try NSRegularExpression(pattern: "(?<![\\p{L}\\p{N}])(?:\(alternation))(?![\\p{L}\\p{N}])")

        var frByEnglish: [String: [String]] = [:]
        for (fr, en) in aliases { frByEnglish[Self.compact(en), default: []].append(Self.compact(fr)) }

        var p: [String: String] = [:]
        let sets = try json("artifacts.json") as! [String: [String: Any]]
        for set in sets.values {
            let key = set["GOOD"] as! String
            for piece in (set["artifacts"] as! [String: [String: Any]]).values {
                let en = piece["normalizedName"] as! String
                p[en] = key
                for fr in frByEnglish[en] ?? [] { p[fr] = key }
            }
        }
        pieces = p

        var c: [String: String] = [:]
        let chars = try json("characters.json") as! [String: [String: Any]]
        for (name, value) in chars {
            let key = value["GOOD"] as! String
            c[name] = key
            for fr in frByEnglish[Self.compact(key)] ?? [] { c[fr] = key }
        }
        c["traveler"] = c["traveler"] ?? "Traveler"
        c["voyageur"] = "Traveler"; c["voyageuse"] = "Traveler"
        characters = c
    }

    static func normalize(_ text: String) -> String {
        text.folding(options: [.diacriticInsensitive], locale: nil).lowercased()
            .replacingOccurrences(of: "’", with: "'").replacingOccurrences(of: "œ", with: "o")
            .replacingOccurrences(of: "\u{00a0}", with: " ").replacingOccurrences(of: "\u{202f}", with: " ")
    }

    /// Lowercase letters and digits only (C#: Regex.Replace(text.ToLower(), @"[\W]", "")).
    static func compact(_ text: String) -> String {
        String(normalize(text).unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) && $0.isASCII })
    }

    /// French game terms -> English, as FrenchRecognition.ForScanner.
    func forScanner(_ text: String) -> String {
        let s = Self.normalize(text)
        let ns = s as NSString
        var out = ""; var last = 0
        for m in pattern.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
            out += ns.substring(with: NSRange(location: last, length: m.range.location - last))
            let found = ns.substring(with: m.range)
            let key = found.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression)
            out += replacements[key] ?? replacements.first { $0.key.replacingOccurrences(of: " ", with: "") == key.replacingOccurrences(of: " ", with: "") }?.value ?? found
            last = m.range.location + m.range.length
        }
        return out + ns.substring(from: last)
    }

    static func similarity(_ a: String, _ b: String) -> Double {
        let a = Array(a), b = Array(b)
        if a.isEmpty || b.isEmpty { return 0 }
        var row = Array(0...b.count)
        for i in 1...a.count {
            var prev = row[0]; row[0] = i
            for j in 1...b.count {
                let cur = row[j]
                row[j] = min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] == b[j - 1] ? 0 : 1))
                prev = cur
            }
        }
        return (1 - Double(row[b.count]) / Double(max(a.count, b.count))) * 100
    }

    static func closest(_ source: String, in targets: [String: String], min: Double) -> String? {
        if source.isEmpty { return nil }
        if let v = targets[source] { return v }
        let contained = targets.keys.filter { $0.contains(source) }
        if contained.count == 1 { return targets[contained[0]] }
        var best: (String, Double)? = nil
        for (k, v) in targets {
            let s = similarity(source, k)
            if s > min && s > (best?.1 ?? 0) { best = (v, s) }
        }
        return best?.0
    }

    func set(fromName ocr: String) -> String? {
        Self.closest(Self.compact(ocr), in: pieces, min: 80)
    }

    func slot(_ ocr: String) -> String? {
        let t = Self.compact(forScanner(ocr))
        return Self.slots.first { t.contains($0) }
    }

    func mainStat(_ ocr: String, slot: String) -> String? {
        if slot == "flower" { return "hp" }
        if slot == "plume" { return "atk" }
        let t = forScanner(ocr).lowercased().replacingOccurrences(of: "[\\W_0-9]", with: "", options: .regularExpression)
        guard let s = Self.closest(t, in: Self.stats, min: 80) else { return nil }
        return ["hp", "atk", "def"].contains(s) ? s + "_" : s
    }

    static func level(_ ocr: String) -> Int? {
        Int(ocr.filter(\.isNumber)).flatMap { (0...20).contains($0) ? $0 : nil }
    }

    /// "1234/2400" -> 1234. Nil when unreadable: no count is ever invented.
    static func count(_ ocr: String) -> Int? {
        let parts = ocr.filter { $0.isNumber || $0 == "/" }.split(separator: "/")
        guard parts.count == 2, let n = Int(parts[0]), let cap = Int(parts[1]), cap > 0, n <= cap else { return nil }
        return n
    }

    /// Nil key marks an unreadable line: the whole piece is then excluded.
    func substats(_ ocr: String) -> [(key: String?, value: Double)] {
        var result: [(String?, Double)] = []
        for raw in forScanner(ocr).split(separator: "\n") {
            var line = Self.normalize(String(raw)).replacingOccurrences(of: "\\s", with: "", options: .regularExpression)
            if line.isEmpty { continue }
            if line.contains(":") || line.contains("piece") || line.contains("set") || line.contains("2-") { break }
            if !line.contains(where: \.isNumber) { continue }
            // Locked preview rolls ("(à activer)") are not active substats.
            if line.range(of: "\\(a[a-z]*\\)?$", options: .regularExpression) != nil { continue }
            line = line.replacingOccurrences(of: "^[^a-z]*", with: "", options: .regularExpression)
            guard let m = line.range(of: "\\d", options: .regularExpression) else { continue }
            let name = String(line[..<m.lowerBound]).replacingOccurrences(of: "[^a-z]", with: "", options: .regularExpression)
            let valueText = String(line[m.lowerBound...])
            let percent = valueText.contains("%")
            let number = Double(valueText.replacingOccurrences(of: "[\\s%+]", with: "", options: .regularExpression)
                .replacingOccurrences(of: ",", with: "."))
            let key = Self.closest(name + (percent ? "%" : ""), in: Self.stats, min: 80)
            if let key, let number, number > 0, !(percent && number < 1) { result.append((key, number)) }
            else { result.append((nil, -1)) }
        }
        return result
    }

    func character(_ ocr: String) -> String? {
        let t = forScanner(ocr)
        guard let r = t.range(of: "equipped", options: .caseInsensitive) else { return nil }
        let name = Self.compact(String(t[r.upperBound...]))
        return Self.closest(name, in: characters, min: 80)
    }
}
