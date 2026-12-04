import Foundation
import WebKit

// Portage de web/lib/simulation.mjs (configuration gcsim d'une équipe) et lancement du moteur gcsim du site.
// WebAssembly n'existe pas dans JavaScriptCore sur iOS : le moteur tourne dans une WKWebView invisible, ouverte sur le site,
// qui démarre /simulator/worker.js (gcsim.wasm.gz) exactement comme le navigateur. Rien n'est embarqué dans l'app.

/// web/public/simulator/data.json : clés gcsim des personnages, armes et sets, valeurs principales des artéfacts.
struct SimMetadata: Decodable {
    var characters: [String: String] = [:]
    var weapons: [String: String] = [:]
    var artifacts: [String: String] = [:]
    /// mainStats[rareté][clé][niveau]
    var mainStats: [String: [String: [Double]]] = [:]
    var version: String?
}

private let statKeys = ["hp": "hp", "hp_": "hp%", "atk": "atk", "atk_": "atk%", "def": "def", "def_": "def%", "eleMas": "em", "enerRech_": "er", "critRate_": "cr", "critDMG_": "cd",
                        "heal_": "heal", "physical_dmg_": "phys%", "pyro_dmg_": "pyro%", "hydro_dmg_": "hydro%", "cryo_dmg_": "cryo%", "electro_dmg_": "electro%",
                        "anemo_dmg_": "anemo%", "geo_dmg_": "geo%", "dendro_dmg_": "dendro%"]

func defaultRotation(_ keys: [String], _ metadata: SimMetadata) -> String {
    "for let i=0; i<100; i=i+1 {\n" + keys.map { "  \(metadata.characters[$0] ?? $0.lowercased()) skill, burst, attack:3;" }.joined(separator: "\n") + "\n}"
}

/// Nombre comme Number(value.toFixed(6)) en JavaScript.
private func sixDigits(_ x: Double) -> String { jsNumber((x * 1_000_000).rounded(.toNearestOrAwayFromZero) / 1_000_000) }

/// Statistiques apportées par les artéfacts d'un personnage (statistique principale et sous-statistiques), comme le moteur les reçoit.
func artifactTotals(_ pieces: [Artifact], _ metadata: SimMetadata) -> [(key: String, value: Double)] {
    var order: [String] = [], totals: [String: Double] = [:]
    func add(_ key: String, _ v: Double) { if totals[key] == nil { order.append(key) }; totals[key, default: 0] += v }
    for a in pieces {
        guard let main = a.mainStatKey, let rarity = a.rarity, let level = a.level,
              let values = metadata.mainStats[String(rarity)]?[main], level < values.count else { continue }
        add(main, values[level])
        for s in a.substats ?? [] { add(s.key, (s.value ?? 0) / (s.key.hasSuffix("_") ? 100 : 1)) }
    }
    return order.map { ($0, totals[$0]!) }
}

struct SimulationConfig: Equatable { var config: String; var issues: [String]; var names: [String] }

func buildSimulation(_ team: Team, _ data: GameData, _ catalogue: Catalogue, _ metadata: SimMetadata) -> SimulationConfig {
    var issues: [String] = [], lines: [String] = [], names: [(key: String, simKey: String)] = []
    if team.duration < 5 || team.duration > 120 || team.enemyLevel < 1 || team.enemyLevel > 200 || !team.resistance.isFinite || team.resistance < -100 || team.resistance > 200 || ![20, 100, 500].contains(team.iterations) {
        issues.append("Vérifiez la durée, le niveau, les résistances et le nombre de simulations.")
    }
    if team.characters.isEmpty { issues.append("Choisissez au moins un personnage.") }
    for key in team.characters where !key.isEmpty {
        let name = catalogue.characters[key]?.name ?? key
        guard let char = data.characters.first(where: { $0.key == key }), let simKey = metadata.characters[key] else {
            issues.append("\(name) : personnage non pris en charge par ce moteur."); continue
        }
        let equipment = characterEquipment(data, catalogue, key), weapon = equipment.weapon?.weapon
        if equipment.weapons.count != 1 { issues.append("\(name) : identifiez une seule arme.") }
        if equipment.identifiedSlots != 5 || equipment.ambiguous { issues.append("\(name) : complétez les cinq artéfacts et résolvez les associations multiples.") }
        guard let weapon, let weaponSim = metadata.weapons[weapon.key] else { issues.append("\(name) : arme absente ou non prise en charge."); continue }
        let cap = (char.ascension).flatMap { $0 >= 0 && $0 < 7 ? levelCaps[$0] : nil }, weaponCap = (weapon.ascension).flatMap { $0 >= 0 && $0 < 7 ? levelCaps[$0] : nil }
        guard let cap, let weaponCap, (char.level ?? 0) <= cap, (weapon.level ?? 0) <= weaponCap else { issues.append("\(name) : niveau ou ascension non pris en charge."); continue }
        names.append((key, simKey))
        lines.append("\(simKey) char lvl=\(char.level ?? 1)/\(cap) cons=\(char.constellation ?? 0) talent=\(char.talent?.auto ?? 1),\(char.talent?.skill ?? 1),\(char.talent?.burst ?? 1);")
        lines.append("\(simKey) add weapon=\"\(weaponSim)\" refine=\(weapon.refinement ?? 1) lvl=\(weapon.level ?? 1)/\(weaponCap);")
        var totalsOrder: [String] = [], totals: [String: Double] = [:], setOrder: [String] = [], sets: [String: Int] = [:]
        for slot in slotOrder {
            guard let items = equipment.slots[slot], items.count == 1, let artifact = items[0].artifact else { continue }
            let rarity = artifact.rarity ?? 0, level = artifact.level ?? 0, subs = artifact.substats ?? []
            if subs.count < minimumSubstats(rarity, level) { issues.append("\(name) : des sous-statistiques d’artéfact manquent.") }
            if !(mainStats[artifact.slotKey]?.contains(artifact.mainStatKey ?? "") ?? false) || level > maxArtifactLevel(rarity)
                || subs.contains(where: { $0.key == artifact.mainStatKey || ($0.value ?? 0) > (substatLimits[$0.key] ?? .infinity) }) {
                issues.append("\(name) : vérifiez les statistiques d’artéfact incohérentes avant de simuler.")
            }
            guard let main = artifact.mainStatKey, let values = metadata.mainStats[String(rarity)]?[main], level >= 0, level < values.count else {
                issues.append("\(name) : valeur principale d’artéfact inconnue."); continue
            }
            func add(_ k: String, _ v: Double) { if totals[k] == nil { totalsOrder.append(k) }; totals[k, default: 0] += v }
            add(main, values[level])
            for s in subs { add(s.key, (s.value ?? 0) / (s.key.hasSuffix("_") ? 100 : 1)) }
            if sets[artifact.setKey] == nil { setOrder.append(artifact.setKey) }
            sets[artifact.setKey, default: 0] += 1
        }
        for set in setOrder where sets[set]! >= 2 {
            if let simSet = metadata.artifacts[set] { lines.append("\(simKey) add set=\"\(simSet)\" count=\(sets[set]! >= 4 ? 4 : 2);") }
            else { issues.append("\(name) : bonus du set \(catalogue.artifacts[set]?.name ?? set) non pris en charge.") }
        }
        lines.append("\(simKey) add stats \(totalsOrder.map { "\(statKeys[$0] ?? $0)=\(sixDigits(totals[$0]!))" }.joined(separator: " "));")
    }
    let stripped = team.rotation.replacingOccurrences(of: "#.*", with: "", options: .regularExpression)
    if stripped.range(of: #"\b(?:options|target|energy|char|add)\b"#, options: .regularExpression) != nil {
        issues.append("La rotation doit contenir les actions uniquement ; utilisez les champs d’hypothèses pour la configuration.")
    }
    let trimmed = team.rotation.trimmingCharacters(in: .whitespacesAndNewlines)
    let rotation = trimmed.isEmpty ? defaultRotation(team.characters.filter { !$0.isEmpty }, metadata) : trimmed
    let config = (["options iteration=\(team.iterations) duration=\(team.duration) swap_delay=12;"] + lines
        + ["target lvl=\(team.enemyLevel) resist=\(jsNumber(team.resistance / 100)) radius=2 pos=0,2.4;"]
        + (team.energy == "unlimited" ? ["energy every interval=60 amount=100;"] : [])
        + [names.first.map { "active \($0.simKey);" } ?? "", rotation]).joined(separator: "\n")
    var unique: [String] = []
    for i in issues where !unique.contains(i) { unique.append(i) }
    return SimulationConfig(config: config, issues: unique, names: names.map(\.key))
}

// MARK: - Moteur gcsim dans une WKWebView

struct SimulationStats: Decodable, Equatable {
    struct Mean: Decodable, Equatable { var mean: Double? }
    var dps: Mean?
    var total_damage: Mean?
}

/// Lance gcsim (le worker du site) dans une vue web invisible. Une simulation à la fois.
@MainActor
final class SimulationEngine: NSObject, WKScriptMessageHandler {
    static let shared = SimulationEngine()
    private var webView: WKWebView?
    private var ready: CheckedContinuation<Void, Error>?
    private var loaded = false
    var onProgress: ((Int) -> Void)?

    private func prepare() async throws -> WKWebView {
        if let webView, loaded { return webView }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController.add(self, name: "progress")
        let view = WKWebView(frame: CGRect(x: 0, y: 0, width: 1, height: 1), configuration: config)
        view.isHidden = true
        // Une vue hors fenêtre peut voir ses tâches suspendues : on la garde dans la fenêtre, invisible.
        (UIApplication.shared.connectedScenes.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first)?.addSubview(view)
        webView = view
        view.navigationDelegate = self
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            ready = c
            // Une page légère du même site : le worker doit être de la même origine.
            view.load(URLRequest(url: API.page("/simulator/SOURCES.md")))
        }
        loaded = true
        return view
    }

    /// Lance `iterations` simulations ; renvoie les statistiques agrégées (dps, total_damage).
    func run(config: String, iterations: Int) async throws -> SimulationStats {
        let view = try await prepare()
        let script = """
        return await new Promise((resolve, reject) => {
          const w = new Worker('/simulator/worker.js');
          const timer = setTimeout(() => { w.terminate(); reject(new Error('timeout')); }, 60000);
          window.__gtStop = () => { clearTimeout(timer); w.terminate(); reject(new Error('stopped')); };
          w.onerror = e => { clearTimeout(timer); w.terminate(); reject(new Error('start:' + (e.message || ''))); };
          w.onmessage = ({ data: m }) => {
            if (m.error) { clearTimeout(timer); w.terminate(); reject(new Error(m.error)); }
            else if (m.done) { clearTimeout(timer); w.terminate(); resolve(JSON.stringify(m.stats)); }
            else if (m.progress) window.webkit.messageHandlers.progress.postMessage(m.progress);
          };
          w.postMessage({ config, iterations });
        });
        """
        do {
            let result = try await view.callAsyncJavaScript(script, arguments: ["config": config, "iterations": iterations], contentWorld: .page)
            guard let text = result as? String, let stats = try? JSONDecoder().decode(SimulationStats.self, from: Data(text.utf8)) else {
                throw APIError(message: t("Le moteur n’a pas pu démarrer : {reason}", ["reason": t("navigateur incompatible")]), status: 0)
            }
            return stats
        } catch let error as APIError {
            throw error
        } catch {
            let message = ((error as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String) ?? error.localizedDescription
            if message.contains("timeout") { throw APIError(message: t("Simulation interrompue après 60 secondes."), status: 0) }
            if message.contains("stopped") { throw APIError(message: t("Simulation arrêtée."), status: 0) }
            if message.contains("start:") { throw APIError(message: t("Le moteur n’a pas pu démarrer : {reason}", ["reason": t("navigateur incompatible")]), status: 0) }
            throw APIError(message: t(message.replacingOccurrences(of: "Error: ", with: "")), status: 0)
        }
    }

    func stop() { webView?.evaluateJavaScript("window.__gtStop && window.__gtStop()") }

    nonisolated func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated { if let value = (message.body as? NSNumber)?.intValue { onProgress?(value) } }
    }
}

extension SimulationEngine: WKNavigationDelegate {
    nonisolated func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        MainActor.assumeIsolated { ready?.resume(); ready = nil }
    }
    nonisolated func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        MainActor.assumeIsolated { ready?.resume(throwing: error); ready = nil; loaded = false; self.webView = nil }
    }
    nonisolated func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        MainActor.assumeIsolated { ready?.resume(throwing: error); ready = nil; loaded = false; self.webView = nil }
    }
}
