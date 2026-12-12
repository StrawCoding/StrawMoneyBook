import Foundation
import Capacitor
import WidgetKit

/// Capacitor 外掛 `HomeWidget`：把本月收支摘要寫入 App Group，並通知 WidgetKit 重繪。
/// JS 端契約與 Android `HomeWidgetPlugin` 相同：updateSummary / clearSummary。
@objc(HomeWidgetPlugin)
public class HomeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HomeWidgetPlugin"
    public let jsName = "HomeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "updateSummary", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearSummary", returnType: CAPPluginReturnPromise),
    ]

    static let appGroup = "group.com.strawcoding.strawmoneybook"
    static let summaryKey = "summary_v1"

    private var defaults: UserDefaults? { UserDefaults(suiteName: Self.appGroup) }

    @objc func updateSummary(_ call: CAPPluginCall) {
        let income = max(0, call.getDouble("incomeMinor") ?? 0)
        let expense = max(0, call.getDouble("expenseMinor") ?? 0)
        let currency = (call.getString("currencyCode") ?? "TWD").trimmingCharacters(in: .whitespaces).uppercased()
        let ledger = (call.getString("ledgerName") ?? "").trimmingCharacters(in: .whitespaces)
        write(income: Int64(income), expense: Int64(expense), currency: currency.isEmpty ? "TWD" : currency, ledger: ledger)
        call.resolve(["updated": true])
    }

    @objc func clearSummary(_ call: CAPPluginCall) {
        write(income: 0, expense: 0, currency: "TWD", ledger: "")
        call.resolve(["cleared": true])
    }

    private func write(income: Int64, expense: Int64, currency: String, ledger: String) {
        let payload: [String: Any] = [
            "incomeMinor": income,
            "expenseMinor": expense,
            "currencyCode": currency,
            "ledgerName": ledger,
        ]
        defaults?.set(payload, forKey: Self.summaryKey)
        WidgetCenter.shared.reloadAllTimelines()
    }
}
