import XCTest
@testable import GenshinTracker

/// Décodage tolérant du compte et règles portées du site (valeurs de référence calculées avec web/lib/primos.mjs).
final class LogicTests: XCTestCase {
    private let calendar: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "Europe/Paris")!
        return c
    }()
    private func day(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 0) -> Date {
        calendar.date(from: DateComponents(year: y, month: m, day: d, hour: h))!
    }

    func testAccountDecodingSkipsBrokenEntries() throws {
        let json = """
        {"user":{"name":"Lucas","emailVerified":true},"billing":{"active":true,"trial":true,"trialEnds":"2026-12-20T00:00:00.000Z"},
         "data":{"characters":[{"key":"Furina","level":90,"ascension":6,"constellation":2,"talent":{"auto":1,"skill":9,"burst":10}},{"key":"Broken","level":"x"},42],
                 "weapons":[{"key":"FavoniusSword","level":80,"refinement":5,"location":"Bennett"}],
                 "artifacts":[{"setKey":"GoldenTroupe","slotKey":"flower","level":20,"rarity":5,"mainStatKey":"hp","location":"Furina",
                               "substats":[{"key":"critRate_","value":10.5},{"key":"critDMG_","value":14}]}],
                 "materials":{"Mora":300000,"MasterlessStardust":400,"Weird":null},"updatedAt":"2026-12-01T10:00:00.123Z"},
         "customizations":{"artifacts":[],"teams":[],"prefs":{"pity":10,"shopDone":"2026-11","sources":{"welkin":{"on":true}}}},
         "devices":[{"id":"d1","name":"PC","last_seen":"2026-12-03T10:00:00Z"},{"name":"sans id"}]}
        """
        let account = try JSONDecoder().decode(Account.self, from: Data(json.utf8))
        XCTAssertEqual(account.user?.name, "Lucas")
        XCTAssertFalse(account.locked)
        XCTAssertEqual(account.data?.characters.map(\.key), ["Furina"])
        XCTAssertEqual(account.data?.materials, ["Mora": 300000, "MasterlessStardust": 400])
        XCTAssertEqual(account.prefs.pity, 10)
        XCTAssertEqual(account.prefs.sources?["welkin"]?.on, true)
        XCTAssertEqual(account.devices.map(\.id), ["d1"])
        XCTAssertNotNil(parseDate(account.data?.updatedAt))
        XCTAssertEqual(critValue(account.data!.artifacts[0]), 35)

        let locked = try JSONDecoder().decode(Account.self, from: Data(#"{"user":{"name":"X"},"billing":{"active":false},"locked":true}"#.utf8))
        XCTAssertTrue(locked.locked)
        XCTAssertNil(locked.data)
    }

    func testForecastMatchesSite() {
        let now = day(2026, 12, 4, 12)
        let banners = nextBanners(now: now, calendar: calendar)
        XCTAssertEqual(banners.map { calendar.dateComponents([.month, .day], from: $0.date).day! }, [16, 5, 27, 16])
        XCTAssertEqual(banners.map(\.label), ["Nouvelle version", "Phase 2", "Nouvelle version", "Phase 2"])
        let settings = ["welkin": SourcePref(on: true), "abyss": SourcePref(on: true), "pass": SourcePref(on: true)]
        let f = forecast(primos: 5000, fates: 3, target: day(2027, 1, 20), settings: settings, now: now, calendar: calendar)
        XCTAssertEqual(f.days, 47)
        XCTAssertEqual(f.totalPrimos, 14330)
        XCTAssertEqual(f.totalFates, 7)
        XCTAssertEqual(f.wishes, 96)
        XCTAssertEqual(targetDate("2027-01-20", banners: banners, calendar: calendar), day(2027, 1, 20))
        XCTAssertEqual(targetDate("b1", banners: banners, calendar: calendar), banners[1].date)
        XCTAssertEqual(wishesToGuarantee(pity: 10, guaranteed: false), 170)
    }

    func testDailyTasks() {
        var data = GameData()
        data.materials = ["Mora": 300000, "MasterlessStardust": 400]
        let tasks = dailyTasks(data: data, shopDone: "2026-11", now: day(2026, 12, 4), calendar: calendar)
        XCTAssertEqual(tasks.map(\.id), ["mora", "shop"])
        XCTAssertEqual(tasks.first?.level, .urgent)
        XCTAssertTrue(tasks[1].text.hasPrefix("400 Astrions libres → 5 Pierres"))
        XCTAssertEqual(dailyTasks(data: data, shopDone: "2026-12", now: day(2026, 12, 4), calendar: calendar).map(\.id), ["mora"])
    }
}
