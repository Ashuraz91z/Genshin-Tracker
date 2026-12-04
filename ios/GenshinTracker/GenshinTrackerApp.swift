import SwiftUI
import WebKit

let home = URL(string: "https://genshin-tracker.com/app")!
let night = Color(red: 0x15 / 255, green: 0x22 / 255, blue: 0x38 / 255) // #152238, fond du site

@main
struct GenshinTrackerApp: App {
    var body: some Scene {
        WindowGroup { ContentView().preferredColorScheme(.dark) }
    }
}

struct ContentView: View {
    @State private var loading = true
    @State private var offline = false
    @State private var reload = 0

    var body: some View {
        ZStack {
            night.ignoresSafeArea()
            WebView(loading: $loading, offline: $offline, reload: reload)
                .ignoresSafeArea(edges: .bottom)
                .opacity(offline ? 0 : 1)
            if offline {
                VStack(spacing: 16) {
                    Image(systemName: "wifi.slash").font(.largeTitle).accessibilityHidden(true)
                    Text("Pas de connexion").font(.headline)
                    Text("Genshin Tracker a besoin d’Internet pour charger votre carnet.")
                        .multilineTextAlignment(.center).foregroundStyle(.secondary)
                    Button("Réessayer") { offline = false; reload += 1 }
                        .buttonStyle(.borderedProminent).tint(Color(red: 0.91, green: 0.75, blue: 0.49))
                        .foregroundStyle(night)
                }
                .padding(32)
            } else if loading {
                ProgressView().tint(.white).controlSize(.large).accessibilityLabel("Chargement")
            }
        }
    }
}

struct WebView: UIViewRepresentable {
    @Binding var loading: Bool
    @Binding var offline: Bool
    var reload: Int

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "GenshinTrackerApp/1.0"
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = UIColor(night)
        web.scrollView.backgroundColor = UIColor(night)
        web.allowsBackForwardNavigationGestures = true
        web.navigationDelegate = context.coordinator
        context.coordinator.web = web
        web.uiDelegate = context.coordinator
        let refresh = UIRefreshControl()
        refresh.tintColor = .white
        refresh.addTarget(context.coordinator, action: #selector(Coordinator.pull(_:)), for: .valueChanged)
        web.scrollView.refreshControl = refresh
        web.load(URLRequest(url: home))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        guard context.coordinator.reload != reload else { return }
        context.coordinator.reload = reload
        if web.url == nil { web.load(URLRequest(url: home)) } else { web.reload() }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        let parent: WebView
        var reload = 0
        weak var web: WKWebView?
        init(_ parent: WebView) { self.parent = parent }

        @objc func pull(_: UIRefreshControl) { web?.reload() }

        // Le site reste dans l'app ; tout autre domaine (guides, YouTube, paiement) s'ouvre dans Safari.
        static func isOwn(_ url: URL) -> Bool {
            guard let host = url.host?.lowercased() else { return url.scheme == "about" }
            return host == "genshin-tracker.com" || host.hasSuffix(".genshin-tracker.com")
        }

        func webView(_ web: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url, action.targetFrame?.isMainFrame != false, !Self.isOwn(url) else {
                return decisionHandler(.allow) // le site, ou une iframe (vidéo, paiement intégré)
            }
            if ["http", "https", "mailto"].contains(url.scheme ?? "") { UIApplication.shared.open(url) }
            decisionHandler(.cancel)
        }

        // target="_blank" vers le site : on l'ouvre dans la même vue.
        func webView(_ web: WKWebView, createWebViewWith _: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures _: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url {
                if Self.isOwn(url) { web.load(action.request) } else { UIApplication.shared.open(url) }
            }
            return nil
        }

        func webView(_ web: WKWebView, didStartProvisionalNavigation _: WKNavigation!) { parent.loading = true }
        func webView(_ web: WKWebView, didFinish _: WKNavigation!) { done(web) }
        func webView(_ web: WKWebView, didFail _: WKNavigation!, withError error: Error) { failed(web, error) }
        func webView(_ web: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) { failed(web, error) }

        private func done(_ web: WKWebView) {
            parent.loading = false
            web.scrollView.refreshControl?.endRefreshing()
        }

        private func failed(_ web: WKWebView, _ error: Error) {
            done(web)
            let code = (error as NSError).code
            if code == NSURLErrorCancelled || code == 102 { return } // 102 : navigation annulée par nous (lien externe)
            parent.offline = true
        }
    }
}
