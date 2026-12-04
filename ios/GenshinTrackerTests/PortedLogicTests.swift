import XCTest
@testable import GenshinTracker

/// Calculs portés de web/lib/*.mjs, comparés aux valeurs que le code du site donne sur le compte de démonstration.
/// Fixtures et valeurs attendues : générées avec node depuis web/ (planner.mjs, advice.mjs, team.mjs, recommend.mjs,
/// simulation.mjs, collection.mjs, customization.mjs, primos.mjs, i18n.mjs) dans GenshinTrackerTests/Fixtures.
final class PortedLogicTests: XCTestCase {
    private var data = GameData()
    private var catalogue = Catalogue()
    private var planner = PlannerData()
    private var metadata = SimMetadata()
    private var expected: [String: Any] = [:]
    private var savedLanguage: Language?

    private func fixture(_ name: String) throws -> Data {
        let url = try XCTUnwrap(Bundle(for: Self.self).url(forResource: name, withExtension: "json"), "Fixture \(name).json absente")
        return try Data(contentsOf: url)
    }

    override func setUpWithError() throws {
        savedLanguage = Language.stored
        setLanguage(.fr)
        data = try JSONDecoder().decode(GameData.self, from: fixture("demo"))
        catalogue = try JSONDecoder().decode(Catalogue.self, from: fixture("catalogue"))
        planner = try JSONDecoder().decode(PlannerData.self, from: fixture("planner"))
        metadata = try JSONDecoder().decode(SimMetadata.self, from: fixture("simulator"))
        expected = try XCTUnwrap(JSONSerialization.jsonObject(with: fixture("expected")) as? [String: Any])
    }

    override func tearDown() { setLanguage(savedLanguage) }

    private func e<T>(_ key: String, as: T.Type = T.self) throws -> T { try XCTUnwrap(expected[key] as? T, key) }
    private var team: [String] { (expected["team"] as? [String]) ?? [] }
    private func opt(_ x: Any?) -> String? { x as? String }

    func testUpgradeGuideAndNeeds() throws {
        let guides: [String: [String: Any]] = try e("guides"), needs: [String: [String: Int]] = try e("needs")
        for c in data.characters {
            let g = upgradeGuide(c, data, catalogue, planner, day: 3), want = try XCTUnwrap(guides[c.key])
            let steps = (want["steps"] as? [[Any]] ?? []).map { "\($0[0])|\($0[1])|\($0[2])|\($0[3])" }
            XCTAssertEqual(g.steps.map { "\($0.priority)|\($0.area)|\($0.title)|\($0.text)" }, steps, c.key)
            let missing = (want["missing"] as? [[Any]] ?? []).map { "\($0[0]):\($0[1]):\($0[2]):\($0[3])" }
            XCTAssertEqual(g.missing.map { "\($0.key):\($0.count):\($0.owned):\($0.missing)" }, missing, c.key)
            XCTAssertEqual(g.mora, want["mora"] as? Int, c.key)
            XCTAssertEqual(g.needs, want["needs"] as? Int, c.key)
            XCTAssertEqual(g.book?.today, want["book"] as? Bool, c.key)
            XCTAssertEqual(characterNeeds(c, planner.characters[c.key]), needs[c.key], c.key)
        }
        let mora: [String: Int] = try e("mora"), m = moraNeeds(data, planner)
        XCTAssertEqual([m.needed, m.owned, m.missing], [mora["needed"], mora["owned"], mora["missing"]])
    }

    func testGoalPlan() throws {
        let want: [String: Any] = try e("plan"), plan = goalPlan(data, catalogue, planner, keys: nil, target: .all, day: 3)
        XCTAssertEqual(plan.rank, want["rank"] as? Int)
        XCTAssertEqual(plan.count, want["count"] as? Int)
        func rows(_ groups: [FarmGroup]) -> [String] {
            groups.map { "\($0.key)|\($0.who.joined(separator: ","))|\($0.missing)|\($0.short.map { "\($0.key):\($0.missing)" } ?? "-")|\($0.tier?.name ?? "-")" }
        }
        func wanted(_ key: String) -> [String] {
            (want[key] as? [[String: Any]] ?? []).map { g in
                let short = (g["short"] as? [Any]).map { "\($0[0]):\($0[1])" } ?? "-"
                return "\(g["key"]!)|\((g["who"] as? [String] ?? []).joined(separator: ","))|\(g["missing"] as? Int ?? 0)|\(short)|\(opt(g["tier"]) ?? "-")"
            }
        }
        XCTAssertEqual(rows(plan.today), wanted("today"))
        XCTAssertEqual(rows(plan.later), wanted("later"))
        XCTAssertEqual(rows(plan.other), wanted("other"))
        XCTAssertEqual(rows(plan.artifacts), wanted("artifacts"))
        XCTAssertEqual(plan.artifacts.map(\.sets), (want["artifacts"] as? [[String: Any]] ?? []).map { $0["sets"] as? [String] ?? [] })
    }

    func testCurrencyAdviceAndChances() throws {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        let now = calendar.date(from: DateComponents(year: 2026, month: 12, day: 4, hour: 12))!
        let rows = { (tips: [CurrencyTip]) in tips.map { "\($0.title)|\($0.text)|\($0.badge ?? "-")" } }
        let want = { (key: String) in (self.expected[key] as? [[Any]] ?? []).map { "\($0[0])|\($0[1])|\(self.opt($0[2]) ?? "-")" } }
        XCTAssertEqual(rows(currencyAdvice(data, pity: 10, guaranteed: false, shopDone: "2026-11", now: now, calendar: calendar)), want("currency"))
        var poor = data
        poor.profile = Profile(adventureRank: 50)
        poor.materials = ["Mora": 300_000, "MasterlessStardust": 400, "MasterlessStarglitter": 12, "Primogem": 4800, "IntertwinedFate": 3, "AcquaintFate": 20]
        XCTAssertEqual(rows(currencyAdvice(poor, pity: 10, guaranteed: false, shopDone: "2026-11", now: now, calendar: calendar)), want("currency2"))

        let chances: [[String: Double]] = try e("chances")
        let a = fiveStarChances(80, pity: 10, guaranteed: false), b = fiveStarChances(40, pity: 70, guaranteed: true)
        XCTAssertEqual(a.any, chances[0]["any"]!, accuracy: 1e-9)
        XCTAssertEqual(a.featured, chances[0]["featured"]!, accuracy: 1e-9)
        XCTAssertEqual(b.any, chances[1]["any"]!, accuracy: 1e-9)
        XCTAssertEqual(b.featured, chances[1]["featured"]!, accuracy: 1e-9)
    }

    func testTeamAnalysisAndRecommendations() throws {
        let analysis: [String: [String]] = try e("analysis"), a = analyzeTeam(team, data, catalogue)
        XCTAssertEqual(a.good, analysis["good"])
        XCTAssertEqual(a.bad, analysis["bad"])
        XCTAssertEqual(a.info, analysis["info"])
        XCTAssertEqual(teamSummary(team, catalogue), try e("summary", as: String.self))

        let scores: [String: Int] = try e("scores")
        for c in data.characters { XCTAssertEqual(buildScore(c.key, data, catalogue), scores[c.key], c.key) }
        let recos: [[Any]] = try e("recos")
        XCTAssertEqual(recommendTeams(data, catalogue, limit: 12).map { "\($0.id)|\($0.picked.joined(separator: ","))|\($0.score)|\($0.build)" },
                       recos.map { "\($0[0])|\(($0[1] as? [String] ?? []).joined(separator: ","))|\($0[2])|\($0[3])" })

        let advice: [String: Any] = try e("advice"), got = adviseTeam(team, data, catalogue)
        XCTAssertEqual(got.archetype?.id, opt(advice["archetype"]))
        XCTAssertEqual(got.swaps.map { "\($0.add)|\($0.remove ?? "-")|\($0.text)" },
                       (advice["swaps"] as? [[Any]] ?? []).map { "\($0[0])|\(opt($0[1]) ?? "-")|\($0[2])" })
        XCTAssertEqual(got.invest.map { "\($0.key):\($0.score)" }, (advice["invest"] as? [[Any]] ?? []).map { "\($0[0]):\($0[1])" })
    }

    func testSimulationConfig() throws {
        let want: [String: Any] = try e("simulation")
        let sim = buildSimulation(Team(name: "T", characters: team), data, catalogue, metadata)
        XCTAssertEqual(sim.config, want["config"] as? String)
        XCTAssertEqual(sim.issues, want["issues"] as? [String])
    }

    func testInventoryFilters() throws {
        let want: [String: [Any]] = try e("inventory")
        let arts = inventoryItems(data, catalogue, .artifacts)
        XCTAssertEqual(filterInventory(arts, InventoryFilters(sort: "cv")).map(\.id), want["cv"] as? [Int])
        XCTAssertEqual(filterInventory(arts, InventoryFilters(slot: "sands", sort: "set")).map(\.id), want["set"] as? [Int])
        XCTAssertEqual(filterInventory(inventoryItems(data, catalogue, .weapons), InventoryFilters(equipped: "any", sort: "levelAsc")).map(\.id), want["weapons"] as? [Int])
        // Les ex æquo gardent l'ordre des clés du JSON côté site ; un dictionnaire Swift n'a pas d'ordre : on compare les quantités et l'ensemble.
        let mats = filterInventory(inventoryItems(data, catalogue, .materials), InventoryFilters(sort: "quantity")), keys = want["materials"] as? [String] ?? []
        XCTAssertEqual(mats.map { $0.count ?? 0 }, keys.map { data.materials[$0] ?? -1 })
        XCTAssertEqual(Set(mats.map(\.key)), Set(keys))
    }

    func testArtifactRollCheck() throws {
        let cases: [[String: Any]] = try e("rolls")
        for c in cases {
            let subs = (c["subs"] as? [[Any]] ?? []).map { SubDraft(key: $0[0] as! String, value: $0[1] as! String, rolls: $0[2] as! Int) }
            let r = rollCheck(subs, rarity: c["rarity"] as! Int, level: c["level"] as! Int, start: c["start"] as! Int)
            XCTAssertEqual(r.ok, c["ok"] as? Bool, "\(c)")
            XCTAssertEqual(r.cap, c["cap"] as? Int, "\(c)")
            XCTAssertEqual(r.over, opt(c["over"]), "\(c)")
            XCTAssertEqual(r.lines, c["lines"] as? Int, "\(c)")
            XCTAssertEqual(r.bad, opt(c["bad"]), "\(c)")
        }
    }

    func testTranslationMatchesSite() throws {
        let pairs: [[String]] = try e("translations")
        XCTAssertFalse(pairs.isEmpty)
        for p in pairs { XCTAssertEqual(translate(.en, p[0]), p[1]) }
    }
}
