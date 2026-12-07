import AppKit
import CoreGraphics
import ScreenCaptureKit
import Vision

/// A screenshot of the main display, in pixels, with helpers in game-relative coordinates.
struct Frame {
    let image: CGImage
    let pixels: [UInt8]      // RGBA
    let game: CGRect         // game area in pixels (black bars of GeForce NOW trimmed)

    init(_ image: CGImage) {
        self.image = image
        let w = image.width, h = image.height
        var buf = [UInt8](repeating: 0, count: w * h * 4)
        let ctx = CGContext(data: &buf, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: w, height: h))
        pixels = buf
        // Trim the letterbox: first/last non-black pixel on the middle row and the middle column.
        func bright(_ x: Int, _ y: Int) -> Bool {
            let i = (y * w + x) * 4
            return Int(buf[i]) + Int(buf[i + 1]) + Int(buf[i + 2]) > 45
        }
        let midY = h / 2, midX = w / 2
        let left = (0..<w).first { bright($0, midY) } ?? 0
        let right = (0..<w).last { bright($0, midY) } ?? w - 1
        let top = (0..<h).first { bright(midX, $0) } ?? 0
        let bottom = (0..<h).last { bright(midX, $0) } ?? h - 1
        game = CGRect(x: left, y: top, width: right - left + 1, height: bottom - top + 1)
    }

    /// Rectangle given in fractions of the game area.
    func rect(_ x: Double, _ y: Double, _ w: Double, _ h: Double) -> CGRect {
        CGRect(x: game.minX + x * game.width, y: game.minY + y * game.height, width: w * game.width, height: h * game.height).integral
    }

    func crop(_ r: CGRect) -> CGImage? { image.cropping(to: r) }

    func color(at x: Int, _ y: Int) -> (Int, Int, Int) {
        let i = (y * image.width + x) * 4
        return (Int(pixels[i]), Int(pixels[i + 1]), Int(pixels[i + 2]))
    }

    func averageColor(_ r: CGRect) -> (Int, Int, Int) {
        var s = (0, 0, 0), n = 0
        for y in stride(from: Int(r.minY), to: Int(r.maxY), by: 2) {
            for x in stride(from: Int(r.minX), to: Int(r.maxX), by: 2) {
                let c = color(at: x, y); s.0 += c.0; s.1 += c.1; s.2 += c.2; n += 1
            }
        }
        return n == 0 ? (0, 0, 0) : (s.0 / n, s.1 / n, s.2 / n)
    }
}

enum Screen {
    static let display = CGMainDisplayID()

    /// Pixels per point of the main display (2 on Retina).
    static var scale: Double {
        Double(CGDisplayCopyDisplayMode(display)!.pixelWidth) / Double(CGDisplayBounds(display).width)
    }

    static func capture() async throws -> Frame {
        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: true)
        guard let d = content.displays.first(where: { $0.displayID == display }) else { throw ScanError("Écran principal introuvable.") }
        let config = SCStreamConfiguration()
        config.width = Int(Double(d.width) * scale)
        config.height = Int(Double(d.height) * scale)
        config.showsCursor = false
        let image = try await SCScreenshotManager.captureImage(
            contentFilter: SCContentFilter(display: d, excludingWindows: []), configuration: config)
        return Frame(image)
    }

    static func ocr(_ image: CGImage?) -> String {
        guard let image else { return "" }
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["fr-FR", "en-US"]
        request.usesLanguageCorrection = false
        try? VNImageRequestHandler(cgImage: image).perform([request])
        return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    }

    // Input: CGEvent works in points, captures are in pixels.
    static func point(_ pixel: CGPoint) -> CGPoint { CGPoint(x: pixel.x / scale, y: pixel.y / scale) }

    static func click(_ p: CGPoint) {
        for type in [CGEventType.mouseMoved, .leftMouseDown, .leftMouseUp] {
            CGEvent(mouseEventSource: nil, mouseType: type, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
            usleep(40_000)
        }
    }

    static func scrollDown(ticks: Int, at p: CGPoint) {
        CGEvent(mouseEventSource: nil, mouseType: .mouseMoved, mouseCursorPosition: p, mouseButton: .left)?.post(tap: .cghidEventTap)
        for _ in 0..<ticks {
            CGEvent(scrollWheelEvent2Source: nil, units: .line, wheelCount: 1, wheel1: -1, wheel2: 0, wheel3: 0)?.post(tap: .cghidEventTap)
            usleep(15_000)
        }
    }

    static var cursor: CGPoint { CGEvent(source: nil)?.location ?? .zero }
}

struct ScanError: Error, CustomStringConvertible {
    let description: String
    init(_ d: String) { description = d }
}
