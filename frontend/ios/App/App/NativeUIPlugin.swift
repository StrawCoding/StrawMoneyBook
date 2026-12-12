import Foundation
import UIKit
import Capacitor

/// 以 Apple 原生元件取代 iOS 上的 Vue 互動：確認對話框（UIAlertController）、
/// 日期／時間選擇（UIDatePicker 底部 sheet）、觸覺回饋（UIFeedbackGenerator）。
@objc(NativeUIPlugin)
public class NativeUIPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeUIPlugin"
    public let jsName = "NativeUI"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "confirm", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickDateTime", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "haptic", returnType: CAPPluginReturnPromise),
    ]

    @objc func confirm(_ call: CAPPluginCall) {
        let title = call.getString("title") ?? ""
        let message = call.getString("message") ?? ""
        let okText = call.getString("confirmText") ?? "OK"
        let cancelText = call.getString("cancelText") ?? "Cancel"
        let destructive = call.getBool("destructive") ?? false
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else { return call.reject("no view controller") }
            let alert = UIAlertController(title: title.isEmpty ? nil : title, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: cancelText, style: .cancel) { _ in
                call.resolve(["confirmed": false])
            })
            alert.addAction(UIAlertAction(title: okText, style: destructive ? .destructive : .default) { _ in
                call.resolve(["confirmed": true])
            })
            presenter.present(alert, animated: true)
        }
    }

    @objc func pickDateTime(_ call: CAPPluginCall) {
        let showDate = call.getBool("showDate") ?? true
        let showTime = call.getBool("showTime") ?? true
        let title = call.getString("title") ?? ""
        let doneText = call.getString("doneText") ?? "Done"
        let cancelText = call.getString("cancelText") ?? "Cancel"
        let localeId = call.getString("locale")
        var comps = DateComponents()
        let parts = (call.getString("date") ?? "").split(separator: "-").compactMap { Int($0) }
        let now = Calendar.current.dateComponents([.year, .month, .day], from: Date())
        comps.year = parts.count == 3 ? parts[0] : now.year
        comps.month = parts.count == 3 ? parts[1] : now.month
        comps.day = parts.count == 3 ? parts[2] : now.day
        comps.hour = call.getInt("hour") ?? 0
        comps.minute = call.getInt("minute") ?? 0
        let initial = Calendar.current.date(from: comps) ?? Date()

        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else { return call.reject("no view controller") }
            let picker = UIDatePicker()
            picker.datePickerMode = showDate ? (showTime ? .dateAndTime : .date) : .time
            picker.preferredDatePickerStyle = showDate ? .inline : .wheels
            picker.date = initial
            if let localeId { picker.locale = Locale(identifier: localeId) }
            picker.translatesAutoresizingMaskIntoConstraints = false

            let content = UIViewController()
            content.title = title
            content.view.backgroundColor = .systemBackground
            content.view.addSubview(picker)
            NSLayoutConstraint.activate([
                picker.topAnchor.constraint(equalTo: content.view.safeAreaLayoutGuide.topAnchor, constant: 8),
                picker.leadingAnchor.constraint(equalTo: content.view.leadingAnchor, constant: 8),
                picker.trailingAnchor.constraint(equalTo: content.view.trailingAnchor, constant: -8),
            ])
            let nav = UINavigationController(rootViewController: content)
            var finished = false
            let finish: (Bool) -> Void = { ok in
                guard !finished else { return }
                finished = true
                if ok {
                    let c = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: picker.date)
                    call.resolve([
                        "cancelled": false,
                        "date": String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0),
                        "hour": c.hour ?? 0,
                        "minute": c.minute ?? 0,
                    ])
                } else {
                    call.resolve(["cancelled": true])
                }
                nav.dismiss(animated: true)
            }
            content.navigationItem.leftBarButtonItem = UIBarButtonItem(title: cancelText, primaryAction: UIAction { _ in finish(false) })
            content.navigationItem.rightBarButtonItem = UIBarButtonItem(title: doneText, primaryAction: UIAction { _ in finish(true) })
            content.navigationItem.rightBarButtonItem?.style = .done
            nav.modalPresentationStyle = .pageSheet
            if let sheet = nav.sheetPresentationController {
                sheet.detents = showDate ? [.large()] : [.medium()]
                sheet.prefersGrabberVisible = true
            }
            // 下滑關閉視同取消
            nav.presentationController?.delegate = DismissDelegate.shared
            DismissDelegate.shared.onDismiss = { finish(false) }
            presenter.present(nav, animated: true)
        }
    }

    @objc func haptic(_ call: CAPPluginCall) {
        let style = call.getString("style") ?? "light"
        DispatchQueue.main.async {
            switch style {
            case "success", "warning", "error":
                let type: UINotificationFeedbackGenerator.FeedbackType = style == "success" ? .success : (style == "warning" ? .warning : .error)
                UINotificationFeedbackGenerator().notificationOccurred(type)
            case "selection":
                UISelectionFeedbackGenerator().selectionChanged()
            default:
                let s: UIImpactFeedbackGenerator.FeedbackStyle = style == "heavy" ? .heavy : (style == "medium" ? .medium : .light)
                UIImpactFeedbackGenerator(style: s).impactOccurred()
            }
            call.resolve()
        }
    }
}

private final class DismissDelegate: NSObject, UIAdaptivePresentationControllerDelegate {
    static let shared = DismissDelegate()
    var onDismiss: (() -> Void)?
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { onDismiss?() }
}
