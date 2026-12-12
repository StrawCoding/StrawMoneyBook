import UIKit
import Capacitor

struct NativeTabItem {
    let key: String
    let label: String
    let symbol: String
}

/// Capacitor 8：本地（非 npm）外掛需在此手動註冊；同時承載原生 UITabBar（取代 Vue BottomNav）。
class MainViewController: CAPBridgeViewController, UITabBarDelegate {
    private let tabBar = UITabBar()
    private var tabItems: [NativeTabItem] = []
    private var onSelect: ((String) -> Void)?
    private var wantsVisible = false
    private var lastReportedHeight: CGFloat = -1

    /// tab bar 目前佔用的高度（含 home indicator 區）；隱藏時為 0。變動時通知 JS 更新 CSS 保留空間。
    var onHeightChange: ((CGFloat) -> Void)?
    var tabBarHeight: CGFloat { tabBar.isHidden ? 0 : tabBar.frame.height }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HomeWidgetPlugin())
        bridge?.registerPluginInstance(NativeUIPlugin())
        bridge?.registerPluginInstance(FileSharePlugin())
        bridge?.registerPluginInstance(NativeNavPlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        tabBar.delegate = self
        tabBar.isHidden = true
        tabBar.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(tabBar)
        NSLayoutConstraint.activate([
            tabBar.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            tabBar.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            tabBar.bottomAnchor.constraint(equalTo: view.bottomAnchor),
        ])
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        view.bringSubviewToFront(tabBar) // 確保在 WKWebView 內容之上
        reportHeightIfNeeded()
    }

    private func reportHeightIfNeeded() {
        let h = tabBarHeight.rounded()
        guard h != lastReportedHeight else { return }
        lastReportedHeight = h
        onHeightChange?(h)
    }

    func configureTabBar(items: [NativeTabItem], activeKey: String?, tintHex: String?, onSelect: @escaping (String) -> Void) {
        self.tabItems = items
        self.onSelect = onSelect
        tabBar.items = items.enumerated().map { index, item in
            UITabBarItem(title: item.label, image: UIImage(systemName: item.symbol), tag: index)
        }
        if let tintHex, let color = UIColor(hex: tintHex) { tabBar.tintColor = color }
        setActiveTab(key: activeKey)
        applyVisibility() // 先前要求的顯示狀態在設定完成後重新套用
    }

    func setActiveTab(key: String?) {
        guard let index = tabItems.firstIndex(where: { $0.key == key }) else {
            tabBar.selectedItem = nil // 非主頁籤的內頁
            return
        }
        tabBar.selectedItem = tabBar.items?[index]
    }

    func setTabBarVisible(_ visible: Bool) {
        wantsVisible = visible
        applyVisibility()
    }

    private func applyVisibility() {
        tabBar.isHidden = !(wantsVisible && !tabItems.isEmpty)
        view.setNeedsLayout()
        view.layoutIfNeeded()
        reportHeightIfNeeded()
    }

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard item.tag >= 0, item.tag < tabItems.count else { return }
        UISelectionFeedbackGenerator().selectionChanged()
        onSelect?(tabItems[item.tag].key)
    }
}

private extension UIColor {
    convenience init?(hex: String) {
        var s = hex.trimmingCharacters(in: .whitespaces)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        guard s.count == 6, let v = UInt32(s, radix: 16) else { return nil }
        self.init(red: CGFloat((v >> 16) & 0xFF) / 255, green: CGFloat((v >> 8) & 0xFF) / 255, blue: CGFloat(v & 0xFF) / 255, alpha: 1)
    }
}
