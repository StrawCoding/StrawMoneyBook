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
    private var tabBarVisible = false
    private var appliedInset: CGFloat = 0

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
        applyTabBarInset()
    }

    /// 以 additionalSafeAreaInsets 把 tab bar 高度併入 WebView 的 safe-area，
    /// 讓既有 CSS（env(safe-area-inset-bottom) → --navigation-bar-height）自動避開 tab bar。
    private func applyTabBarInset() {
        let base = view.window?.safeAreaInsets.bottom ?? 0
        let total = tabBar.sizeThatFits(CGSize(width: view.bounds.width, height: 0)).height
        let target: CGFloat = tabBarVisible ? max(49, total - base) : 0
        if abs(target - appliedInset) > 0.5 {
            appliedInset = target
            additionalSafeAreaInsets.bottom = target
        }
    }

    func configureTabBar(items: [NativeTabItem], activeKey: String?, tintHex: String?, onSelect: @escaping (String) -> Void) {
        self.tabItems = items
        self.onSelect = onSelect
        tabBar.items = items.enumerated().map { index, item in
            UITabBarItem(title: item.label, image: UIImage(systemName: item.symbol), tag: index)
        }
        if let tintHex, let color = UIColor(hex: tintHex) { tabBar.tintColor = color }
        setActiveTab(key: activeKey)
    }

    func setActiveTab(key: String?) {
        guard let index = tabItems.firstIndex(where: { $0.key == key }) else {
            tabBar.selectedItem = nil // 非主頁籤的內頁
            return
        }
        tabBar.selectedItem = tabBar.items?[index]
    }

    func setTabBarVisible(_ visible: Bool) {
        tabBarVisible = visible && !tabItems.isEmpty
        tabBar.isHidden = !tabBarVisible
        view.setNeedsLayout()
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
