import Foundation

// Deux langues comme le site (web/lib/i18n.mjs) : le texte est écrit en français dans le code, l'anglais vient du
// String Catalog (Localizable.xcstrings, généré depuis web/lib/locales/en par ios/scripts/strings.mjs), indexé par le texte français.
// Une phrase française construite par la logique portée (conseils, analyse d'équipe…) est retrouvée par les mêmes motifs à trous.

enum Language: String, CaseIterable, Identifiable {
    case fr, en
    var id: String { rawValue }
    var locale: Locale { Locale(identifier: self == .en ? "en_US" : "fr_FR") }
    var name: String { self == .en ? "English" : "Français" }

    /// Choix enregistré dans les réglages de l'app, sinon langue de l'appareil (anglais si elle n'est pas le français).
    static var stored: Language? {
        get { UserDefaults.standard.string(forKey: "gt-locale").flatMap(Language.init(rawValue:)) }
        set { UserDefaults.standard.set(newValue?.rawValue, forKey: "gt-locale") }
    }
    static var device: Language { Locale.preferredLanguages.first?.hasPrefix("fr") == true ? .fr : .en }
    static var effective: Language { stored ?? device }
}

/// Langue en cours, lue par t() et les formats de nombres et de dates.
nonisolated(unsafe) private(set) var currentLanguage = Language.effective
var appLocale: Locale { currentLanguage.locale }

func setLanguage(_ choice: Language?) {
    Language.stored = choice
    currentLanguage = Language.effective
}

private enum English {
    static let table: [String: String] = {
        guard let path = Bundle.main.path(forResource: "en", ofType: "lproj"), let bundle = Bundle(path: path),
              let url = bundle.url(forResource: "Localizable", withExtension: "strings"),
              let dict = NSDictionary(contentsOf: url) as? [String: String] else { return [:] }
        return dict
    }()

    struct Pattern { let regex: NSRegularExpression; let names: [String]; let en: String }

    static let patterns: [Pattern] = {
        guard let url = Bundle.main.url(forResource: "patterns", withExtension: "json"),
              let data = try? Data(contentsOf: url), let keys = try? JSONDecoder().decode([String].self, from: data) else { return [] }
        let hole = try! NSRegularExpression(pattern: #"\{(\w+)\}"#)
        return keys.compactMap { fr in
            guard let en = table[fr] else { return nil }
            var names: [String] = [], source = "", last = fr.startIndex
            for match in hole.matches(in: fr, range: NSRange(fr.startIndex..., in: fr)) {
                let range = Range(match.range, in: fr)!, name = Range(match.range(at: 1), in: fr)!
                source += NSRegularExpression.escapedPattern(for: String(fr[last..<range.lowerBound])) + #"([\s\S]+?)"#
                names.append(String(fr[name]))
                last = range.upperBound
            }
            source += NSRegularExpression.escapedPattern(for: String(fr[last...]))
            guard let regex = try? NSRegularExpression(pattern: "^" + source + "$") else { return nil }
            return Pattern(regex: regex, names: names, en: en)
        }
    }()

    nonisolated(unsafe) static var seen: [String: String] = [:]
}

func fill(_ text: String, _ vars: [String: Any]) -> String {
    guard !vars.isEmpty else { return text }
    var out = text
    for (key, value) in vars { out = out.replacingOccurrences(of: "{\(key)}", with: "\(value)") }
    return out
}

/// Nombre formaté à la française dans une phrase (« 1 234 567 », « 1,2 M ») → format anglais (1,234,567 / 1.2M).
private func englishNumber(_ value: String) -> String {
    let pattern = #"^(-?\d{1,3}(?:[ \x{202f}\x{a0}]\d{3})*)(?:,(\d+))?([ \x{202f}\x{a0}]?(?:M|k|%))?$"#
    guard let regex = try? NSRegularExpression(pattern: pattern),
          let m = regex.firstMatch(in: value, range: NSRange(value.startIndex..., in: value)) else { return value }
    func part(_ i: Int) -> String? { Range(m.range(at: i), in: value).map { String(value[$0]) } }
    var out = (part(1) ?? "").replacingOccurrences(of: #"[ \x{202f}\x{a0}]"#, with: ",", options: .regularExpression)
    if let decimals = part(2) { out += "." + decimals }
    if let unit = part(3)?.trimmingCharacters(in: .whitespaces.union(CharacterSet(charactersIn: "\u{202f}\u{a0}"))) { out += unit }
    return out
}

/// Traduit un texte français (web/lib/i18n.mjs translate), en remplissant ses {trous}.
func t(_ text: String, _ vars: [String: Any] = [:]) -> String { translate(currentLanguage, text, vars) }

func translate(_ language: Language, _ text: String, _ vars: [String: Any] = [:]) -> String {
    guard language == .en, !text.isEmpty else { return fill(text, vars) }
    if let en = English.table[text] { return fill(en, vars) }
    if !vars.isEmpty { return fill(text, vars) }
    if let cached = English.seen[text] { return cached }
    var out = text
    let range = NSRange(text.startIndex..., in: text)
    for p in English.patterns {
        guard let m = p.regex.firstMatch(in: text, range: range) else { continue }
        var values: [String: Any] = [:]
        for (i, name) in p.names.enumerated() {
            if let r = Range(m.range(at: i + 1), in: text) { values[name] = translate(.en, englishNumber(String(text[r]))) }
        }
        out = fill(p.en, values)
        break
    }
    if English.seen.count < 5000 { English.seen[text] = out }
    return out
}

/// Accord simple : t(n > 1 ? pluriel : singulier, {n}).
func tn(_ n: Int, _ one: String, _ many: String, _ vars: [String: Any] = [:]) -> String {
    var v = vars
    if v["n"] == nil { v["n"] = number(n) }
    return t(n > 1 ? many : one, v)
}
