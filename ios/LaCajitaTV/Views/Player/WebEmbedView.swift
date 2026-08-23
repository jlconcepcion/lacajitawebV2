import SwiftUI
import WebKit

struct WebEmbedView: UIViewRepresentable {
    let embedContent: String

    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.isOpaque = false
        webView.backgroundColor = .black
        webView.scrollView.isScrollEnabled = false
        webView.navigationDelegate = context.coordinator
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        let trimmed = embedContent.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.starts(with: "<iframe") || trimmed.starts(with: "<div") || trimmed.starts(with: "<video") {
            let styledHtml = """
            <!DOCTYPE html>
            <html>
            <head>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
                <style>
                    * { margin: 0; padding: 0; box-sizing: border-box; }
                    html, body { width: 100%; height: 100%; background: #000; overflow: hidden; display: flex; align-items: center; justify-content: center; }
                    iframe, video { width: 100% !important; height: 100% !important; border: 0; }
                </style>
            </head>
            <body>
                \(trimmed)
            </body>
            </html>
            """
            uiView.loadHTMLString(styledHtml, baseURL: URL(string: "https://tvappbuilder.com"))
        } else if let url = URL(string: trimmed), Self.isSafeScheme(url) {
            let request = URLRequest(url: url)
            uiView.load(request)
        }
    }

    static func isSafeScheme(_ url: URL) -> Bool {
        guard let scheme = url.scheme?.lowercased() else { return false }
        return scheme == "http" || scheme == "https"
    }

    /// Blocks navigation to non-http(s) schemes (javascript:, file:, custom app schemes)
    /// so a compromised or unexpected embed_url cannot escape the WebView sandbox.
    final class Coordinator: NSObject, WKNavigationDelegate {
        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url, WebEmbedView.isSafeScheme(url) else {
                decisionHandler(.cancel)
                return
            }
            decisionHandler(.allow)
        }
    }
}
