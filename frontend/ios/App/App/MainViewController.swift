import UIKit
import Capacitor

/// Capacitor 8：本地（非 npm）外掛需在此手動註冊。
class MainViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HomeWidgetPlugin())
        bridge?.registerPluginInstance(NativeUIPlugin())
        bridge?.registerPluginInstance(FileSharePlugin())
    }
}
