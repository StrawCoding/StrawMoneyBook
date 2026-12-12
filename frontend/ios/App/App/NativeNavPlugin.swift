import Foundation
import UIKit
import Capacitor

/// 以 UITabBar 取代 Vue 的 BottomNav。JS 傳入項目與目前頁籤，點選時送出 `tabSelected` 事件。
@objc(NativeNavPlugin)
public class NativeNavPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeNavPlugin"
    public let jsName = "NativeNav"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "configure", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setActive", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVisible", returnType: CAPPluginReturnPromise),
    ]

    private var host: MainViewController? { bridge?.viewController as? MainViewController }

    @objc func configure(_ call: CAPPluginCall) {
        let raw = call.getArray("items", JSObject.self) ?? []
        let items: [NativeTabItem] = raw.compactMap { o in
            guard let key = o["key"] as? String, let label = o["label"] as? String else { return nil }
            return NativeTabItem(key: key, label: label, symbol: (o["symbol"] as? String) ?? "circle")
        }
        let active = call.getString("activeKey")
        let tint = call.getString("tint")
        DispatchQueue.main.async {
            guard let host = self.host else { return call.reject("host unavailable") }
            host.onHeightChange = { [weak self] h in
                self?.notifyListeners("tabBarHeight", data: ["height": Double(h)])
            }
            host.configureTabBar(items: items, activeKey: active, tintHex: tint) { [weak self] key in
                self?.notifyListeners("tabSelected", data: ["key": key])
            }
            call.resolve(["height": Double(host.tabBarHeight)])
        }
    }

    @objc func setActive(_ call: CAPPluginCall) {
        let key = call.getString("key")
        DispatchQueue.main.async {
            self.host?.setActiveTab(key: key)
            call.resolve()
        }
    }

    @objc func setVisible(_ call: CAPPluginCall) {
        let visible = call.getBool("visible") ?? true
        DispatchQueue.main.async {
            self.host?.setTabBarVisible(visible)
            call.resolve(["height": Double(self.host?.tabBarHeight ?? 0)])
        }
    }
}
