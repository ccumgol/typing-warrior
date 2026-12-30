// Answers the renderer's window.desktop calls (bridge.js): Keychain secrets, the share sheet for
// badge cards and record files, and whether a hardware keyboard is connected.
import GameController
import UIKit
import WebKit

final class NativeBridge: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "tw"
    weak var webView: WKWebView?

    override init() {
        super.init()
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(keyboardChanged), name: .GCKeyboardDidConnect, object: nil)
        center.addObserver(self, selector: #selector(keyboardChanged), name: .GCKeyboardDidDisconnect, object: nil)
    }

    static var hasKeyboard: Bool { GCKeyboard.coalesced != nil }

    @objc private func keyboardChanged() {
        webView?.evaluateJavaScript("window.__twKeyboardChanged?.(\(NativeBridge.hasKeyboard))")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let body = message.body as? [String: Any], let type = body["type"] as? String else {
            return replyHandler(nil, "Bad message")
        }
        switch type {
        case "secret-get":
            guard let name = body["name"] as? String, Keychain.isValidName(name) else { return replyHandler(nil, nil) }
            replyHandler(Keychain.get(name), nil)
        case "secret-set":
            guard let name = body["name"] as? String, Keychain.isValidName(name),
                  let value = body["value"] as? String, value.count <= Keychain.maxLength else { return replyHandler(false, nil) }
            replyHandler(Keychain.set(name, value), nil)
        case "share-image":
            guard let dataUrl = body["dataUrl"] as? String, let image = Self.image(fromDataURL: dataUrl) else {
                return replyHandler(false, nil)
            }
            share(image)
            replyHandler(true, nil)
        case "share-file":
            guard let text = body["text"] as? String, let name = body["name"] as? String,
                  Self.isSafeFileName(name), text.count <= Self.maxFileLength else {
                return replyHandler(false, nil)
            }
            replyHandler(share(text: text, named: name), nil)
        case "keyboard":
            replyHandler(NativeBridge.hasKeyboard, nil)
        default:
            replyHandler(nil, "Unknown message")
        }
    }

    /// A file name the renderer may use: one plain name, no path of its own.
    static func isSafeFileName(_ name: String) -> Bool {
        !name.isEmpty && name.count <= 120 && !name.hasPrefix(".")
            && name.rangeOfCharacter(from: CharacterSet(charactersIn: "/:\\")) == nil
    }

    static let maxFileLength = 20_000_000

    private static func image(fromDataURL dataUrl: String) -> UIImage? {
        guard let comma = dataUrl.firstIndex(of: ","), dataUrl.hasPrefix("data:image/png;base64") else { return nil }
        guard let data = Data(base64Encoded: String(dataUrl[dataUrl.index(after: comma)...])) else { return nil }
        return UIImage(data: data)
    }

    private func share(_ image: UIImage) {
        present([image])
    }

    /// Writes the text to a temporary file so the share sheet can offer Save to Files, AirDrop and Mail.
    private func share(text: String, named name: String) -> Bool {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do {
            try text.write(to: url, atomically: true, encoding: .utf8)
        } catch {
            return false
        }
        present([url])
        return true
    }

    /// Share sheet (Save Image, Files, Messages…); on iPad it must hang off a point on screen.
    private func present(_ items: [Any]) {
        guard let webView, let presenter = webView.window?.rootViewController else { return }
        let sheet = UIActivityViewController(activityItems: items, applicationActivities: nil)
        sheet.popoverPresentationController?.sourceView = webView
        sheet.popoverPresentationController?.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
        sheet.popoverPresentationController?.permittedArrowDirections = []
        (presenter.presentedViewController ?? presenter).present(sheet, animated: true)
    }
}
