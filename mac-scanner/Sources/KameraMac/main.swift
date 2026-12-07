import AppKit
import ApplicationServices
import Foundation

// Kamera Mac: scans the artifact inventory of Genshin Impact streamed by GeForce NOW, exports GOOD.
// Geometry ported from InventoryKamera's ArtifactScraper/InventoryScraper (16:9, French or English game).

func option(_ name: String, _ fallback: String) -> String {
    let args = CommandLine.arguments
    if let i = args.firstIndex(of: name), i + 1 < args.count { return args[i + 1] }
    return fallback
}

let repoRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent()
let dataDir = URL(fileURLWithPath: option("--data", repoRoot.appendingPathComponent("InventoryKamera-FR/InventoryKamera/inventorylists").path))
let delay = Double(option("--delay", "0.45"))!
let ticksPerRow = Int(option("--ticks-per-row", "10"))!
let minRarity = Int(option("--min-rarity", "1"))!
let outPath = option("--out", "kamera-mac-artefacts.json")

let rec = try Recognition(dataDir: dataDir)

func readArtifact(_ f: Frame, id: Int, normal: Bool) -> (artifact: [String: Any]?, rarity: Int, problem: String?) {
    // normal = 16:9; otherwise 16:10 (fractions from InventoryKamera's IsNormal branches).
    func v(_ a: Double, _ b: Double) -> Double { normal ? a : b }
    let card = f.rect(0.6807, v(0.1102, 0.0989), 0.2573, v(0.7787, 0.8022))
    func sub(_ x: Double, _ y: Double, _ w: Double, _ h: Double) -> CGRect {
        CGRect(x: card.minX + x * card.width, y: card.minY + y * card.height, width: w * card.width, height: h * card.height).integral
    }
    let nameRect = sub(0, 0, 1, v(0.07, 0.06))
    let palette = [(0, 0, 0), (114, 119, 138), (42, 143, 114), (81, 127, 203), (161, 86, 224), (188, 105, 50)]
    let avg = f.averageColor(nameRect)
    let rarity = palette.indices.min { a, b in
        func d(_ c: (Int, Int, Int)) -> Int { abs(c.0 - avg.0) + abs(c.1 - avg.1) + abs(c.2 - avg.2) }
        return d(palette[a]) < d(palette[b])
    }!
    if rarity < minRarity { return (nil, rarity, nil) }

    let name = Screen.ocr(f.crop(nameRect))
    let slotText = Screen.ocr(f.crop(sub(0.0405, v(0.0772, 0.0663), 0.4757, v(0.0475, 0.0809))))
    let mainText = Screen.ocr(f.crop(sub(0.0405, v(0.1722, 0.1477), 0.56, 0.0416)))
    let levelText = Screen.ocr(f.crop(sub(0.0506, v(0.3634, 0.3197), 0.1417, v(0.0416, 0.0347))))
    let subsText = Screen.ocr(f.crop(sub(0.0911, v(0.4216, 0.3682), 0.8097, v(0.1841, 0.1573))))
    let equipText = Screen.ocr(f.crop(sub(0.15, v(0.938, 0.943), 0.85, v(0.062, 0.057))))
    let lockRect = sub(0.75, v(0.353, 0.309), 0.0955, v(0.055, 0.0495))
    let lockColor = f.averageColor(CGRect(x: lockRect.minX + lockRect.width * 0.18, y: lockRect.minY + lockRect.height * 0.18,
                                          width: lockRect.width * 0.08, height: lockRect.height * 0.08))
    // Dark area around the red lock; wider tolerance than Windows (25 vs 10) for stream compression.
    let locked = abs(lockColor.0 - 70) < 25 && abs(lockColor.1 - 80) < 25 && abs(lockColor.2 - 100) < 25

    guard let set = rec.set(fromName: name) else { return (nil, rarity, "set illisible : « \(name) »") }
    guard let slot = rec.slot(slotText) else { return (nil, rarity, "emplacement illisible : « \(slotText) »") }
    guard let main = rec.mainStat(mainText, slot: slot) else { return (nil, rarity, "stat principale illisible : « \(mainText) »") }
    guard let level = Recognition.level(levelText) else { return (nil, rarity, "niveau illisible : « \(levelText) »") }
    let subs = rec.substats(subsText)
    if subs.contains(where: { $0.key == nil }) { return (nil, rarity, "sous-statistique illisible : « \(subsText) »") }

    return ([
        "setKey": set, "slotKey": slot, "rarity": rarity, "mainStatKey": main, "level": level,
        "substats": subs.map { ["key": $0.key!, "value": $0.value] },
        "location": rec.character(equipText) ?? "", "lock": locked, "id": id,
    ], rarity, nil)
}

func save(_ artifacts: [[String: Any]]) throws {
    let good: [String: Any] = ["format": "GOOD", "version": 2, "source": "Kamera_Mac", "artifacts": artifacts]
    try JSONSerialization.data(withJSONObject: good, options: [.prettyPrinted, .sortedKeys]).write(to: URL(fileURLWithPath: outPath))
}

func beep(_ times: Int) {
    for _ in 0..<times { NSSound.beep(); usleep(250_000) }
}

/// The terminal is in front while the user answers: bring GeForce NOW back, or every click lands in the terminal.
func activateGeForceNow() throws {
    guard let app = NSWorkspace.shared.runningApplications.first(where: { ($0.localizedName ?? "").lowercased().contains("geforce") })
    else { throw ScanError("GeForce NOW n'est pas ouvert.") }
    app.activate()
}

func saveDebug(_ image: CGImage) {
    let url = URL(fileURLWithPath: "kamera-mac-capture.png")
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else { return }
    CGImageDestinationAddImage(dest, image, nil); CGImageDestinationFinalize(dest)
    print("Capture enregistrée pour diagnostic : \(url.path)")
}

func pause(_ seconds: Double) { usleep(useconds_t(seconds * 1_000_000)) }

func scan() async throws {
    if !CGPreflightScreenCaptureAccess() {
        CGRequestScreenCaptureAccess()
        throw ScanError("Autorisez « Enregistrement de l'écran » pour ce terminal (Réglages Système › Confidentialité), puis relancez.")
    }
    if !AXIsProcessTrustedWithOptions([kAXTrustedCheckOptionPrompt.takeUnretainedValue(): true] as CFDictionary) {
        throw ScanError("Autorisez « Accessibilité » pour ce terminal (Réglages Système › Confidentialité), puis relancez.")
    }
    print("""
    GeForce NOW en plein écran, jeu en 16:9 ou 16:10, inventaire ouvert sur l'onglet Artéfacts,
    filtres vidés, tri par qualité.

    Après Entrée, GeForce NOW passe au premier plan :
      1. dans les 6 s, posez la souris au centre du 1er artéfact (en haut à gauche) : 1 bip = enregistré ;
      2. dans les 6 s suivantes, posez-la au centre du 32e (8e colonne, 4e ligne) : 2 bips = enregistré ;
      3. ensuite ne touchez plus à rien. Pour arrêter : revenez au terminal (Cmd+Tab) et Ctrl+C.
    """)
    print("Entrée pour commencer :", terminator: " ")
    _ = readLine()
    try activateGeForceNow()
    // shortcut: fixed 8×4 grid from two calibration points instead of InventoryKamera's blob detection;
    // add detection if scroll drift shows up on long inventories.
    pause(6); let first = Screen.cursor; beep(1)
    pause(6); let last = Screen.cursor; beep(2)
    let cols = 8, rows = 4
    let dx = (last.x - first.x) / Double(cols - 1), dy = (last.y - first.y) / Double(rows - 1)
    guard dx > 10, dy > 10 else { throw ScanError("Calibrage incohérent : refaites-le en visant bien les deux artéfacts.") }
    func cell(_ i: Int) -> CGPoint { CGPoint(x: first.x + Double(i % cols) * dx, y: first.y + Double(i / cols) * dy) }

    try activateGeForceNow()
    pause(1.5)
    Screen.click(cell(0))
    pause(1)
    let start = try await Screen.capture()
    let ratio = start.game.width / start.game.height
    let normal = abs(ratio - 16.0 / 9.0) < 0.03
    guard normal || abs(ratio - 1.6) < 0.03 else {
        throw ScanError("Zone de jeu en \(Int(start.game.width))×\(Int(start.game.height)) : seuls le 16:9 et le 16:10 sont pris en charge.")
    }
    print("Zone de jeu : \(Int(start.game.width))×\(Int(start.game.height)) (\(normal ? "16:9" : "16:10")).")
    let countText = Screen.ocr(start.crop(start.rect(1030 / 1280, 20 / 720, 175 / 1280, 25 / 720)))
    guard let total = Recognition.count(countText) else { saveDebug(start.image); throw ScanError("Compteur d'artéfacts illisible : « \(countText) ». Aucun total n'est inventé.") }
    print("\(total) artéfacts à lire.")

    let fullPage = cols * rows
    let totalRows = (total + cols - 1) / cols
    var queued = 0, rowsQueued = 0, page = 1
    var artifacts: [[String: Any]] = [], problems = 0

    pageLoop: while queued < total {
        let firstIndex = total - queued < fullPage ? (rows - (totalRows - rowsQueued)) * cols : 0
        for i in firstIndex..<fullPage {
            Screen.click(cell(i))
            pause(delay)
            let frame = try await Screen.capture()
            let r = readArtifact(frame, id: queued, normal: normal)
            queued += 1
            if r.rarity < minRarity { print("Rareté \(r.rarity) sous le minimum : arrêt (tri par qualité supposé)."); break pageLoop }
            if let a = r.artifact { artifacts.append(a) } else if let p = r.problem { problems += 1; print("#\(queued) exclu : \(p)") }
            if queued >= total { break pageLoop }
        }
        rowsQueued += rows
        try save(artifacts)
        print("Page \(page) : \(queued)/\(total) lus, \(artifacts.count) valides.")
        let remainingRows = totalRows - rowsQueued
        Screen.scrollDown(ticks: ticksPerRow * min(remainingRows, rows) - 1, at: cell(fullPage / 2))
        if remainingRows > rows && page % 12 == 0 {
            CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: 1, wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap)
        }
        pause(delay * 2)
        page += 1
    }
    try save(artifacts)
    print("Terminé : \(artifacts.count) artéfacts valides, \(problems) exclus. Fichier GOOD : \(outPath)")
}

func selfTest() {
    func check(_ ok: Bool, _ what: String) { if !ok { print("ÉCHEC : \(what)"); exit(1) } }
    check(rec.set(fromName: "Tsuba magnifique") == "EmblemOfSeveredFate", "set FR")
    check(rec.set(fromName: "Tsuba magnifiqe") == "EmblemOfSeveredFate", "set FR avec faute d'OCR")
    check(rec.set(fromName: "Magnificent Tsuba") == "EmblemOfSeveredFate", "set EN")
    check(rec.slot("Fleur de la vie") == "flower", "emplacement")
    check(rec.slot("Coupe d'éonothème") == "goblet", "coupe")
    check(rec.mainStat("Bonus de DGT Hydro", slot: "goblet") == "hydro_dmg_", "stat principale élémentaire")
    check(rec.mainStat("ATQ", slot: "sands") == "atk_", "stat principale ATQ%")
    check(rec.mainStat("Recharge d'énergie", slot: "sands") == "enerRech_", "recharge")
    check(Recognition.level("+20") == 20, "niveau")
    check(Recognition.count("1234/2400") == 1234 && Recognition.count("12/") == nil, "compteur")
    let subs = rec.substats("• Taux CRIT+3,9%\n• DGT CRIT+14,8%\n• ATQ+19\n• DÉF+5,8%\nTenue d'Emblème du destin séparé :")
    check(subs.count == 4, "4 sous-stats")
    check(subs[0].key == "critRate_" && subs[0].value == 3.9, "taux CRIT")
    check(subs[1].key == "critDMG_" && subs[2].key == "atk" && subs[3].key == "def_", "clés des sous-stats")
    check(rec.substats("• PV+299\n• Taux CRIT+3,1% (à activer)").count == 1, "ligne à activer ignorée")
    check(rec.substats("• ???+12").first?.key == nil, "ligne illisible signalée")
    check(rec.character("Équipé par Neuvillette") == "Neuvillette", "personnage équipé")
    check(rec.character("Équipé par Shogun Raiden") == "RaidenShogun", "personnage FR")
    check(rec.character("Tenue d'Emblème") == nil, "pas équipé")
    // Vision OCR on rendered text, as on a captured card.
    let ctx = CGContext(data: nil, width: 600, height: 80, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
    ctx.setFillColor(.white); ctx.fill(CGRect(x: 0, y: 0, width: 600, height: 80))
    NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
    NSAttributedString(string: "• Taux CRIT+3,9%", attributes: [.font: NSFont.systemFont(ofSize: 36)]).draw(at: CGPoint(x: 10, y: 18))
    let read = Screen.ocr(ctx.makeImage())
    check(rec.substats(read).first?.key == "critRate_", "OCR Vision : « \(read) »")
    print("Auto-test OK")
}

if CommandLine.arguments.dropFirst().first == "selftest" {
    selfTest()
} else if CommandLine.arguments.dropFirst().first == "scan" {
    do { try await scan() } catch { print("Erreur : \(error)"); exit(1) }
} else {
    print("""
    Usage : swift run KameraMac scan [--out fichier.json] [--delay 0.45] [--ticks-per-row 10] [--min-rarity 1]
            swift run KameraMac selftest
    """)
}
