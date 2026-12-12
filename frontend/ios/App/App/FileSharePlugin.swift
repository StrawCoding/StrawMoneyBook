import Foundation
import UIKit
import Capacitor

/// iOS 版 `FileShare`：與 Android 同契約 shareFile({ uri, mimeType, title })，使用系統分享面板。
@objc(FileSharePlugin)
public class FileSharePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "FileSharePlugin"
    public let jsName = "FileShare"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
    ]

    @objc func shareFile(_ call: CAPPluginCall) {
        guard let raw = call.getString("uri"), !raw.isEmpty else { return call.reject("uri is required") }
        let url: URL = raw.hasPrefix("/") ? URL(fileURLWithPath: raw) : (URL(string: raw) ?? URL(fileURLWithPath: raw))
        guard url.isFileURL, FileManager.default.fileExists(atPath: url.path) else { return call.reject("file not found") }
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else { return call.reject("no view controller") }
            let vc = UIActivityViewController(activityItems: [url], applicationActivities: nil)
            vc.completionWithItemsHandler = { _, completed, _, error in
                if let error { call.reject(error.localizedDescription) }
                else if completed { call.resolve(["shared": true]) }
                else { call.reject("share cancelled", "AbortError") }
            }
            // iPad 需要 popover 錨點
            if let pop = vc.popoverPresentationController {
                pop.sourceView = presenter.view
                pop.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 0, height: 0)
                pop.permittedArrowDirections = []
            }
            presenter.present(vc, animated: true)
        }
    }
}
