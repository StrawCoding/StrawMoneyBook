import WidgetKit
import SwiftUI
import Charts

// MARK: - 資料（與 App 共用 App Group）

struct SummaryEntry: TimelineEntry {
    let date: Date
    let incomeMinor: Int64
    let expenseMinor: Int64
    let currencyCode: String
    let ledgerName: String

    var netMinor: Int64 { incomeMinor - expenseMinor }

    static let placeholder = SummaryEntry(
        date: .now, incomeMinor: 6_000_000, expenseMinor: 2_450_000,
        currencyCode: "TWD", ledgerName: "StrawMoneyBook")

    static func load() -> SummaryEntry {
        let d = UserDefaults(suiteName: "group.com.strawcoding.strawmoneybook")?
            .dictionary(forKey: "summary_v1") ?? [:]
        func int(_ k: String) -> Int64 { (d[k] as? NSNumber)?.int64Value ?? 0 }
        return SummaryEntry(
            date: .now,
            incomeMinor: max(0, int("incomeMinor")),
            expenseMinor: max(0, int("expenseMinor")),
            currencyCode: (d["currencyCode"] as? String) ?? "TWD",
            ledgerName: (d["ledgerName"] as? String) ?? "")
    }
}

struct SummaryProvider: TimelineProvider {
    func placeholder(in context: Context) -> SummaryEntry { .placeholder }
    func getSnapshot(in context: Context, completion: @escaping (SummaryEntry) -> Void) {
        completion(context.isPreview ? .placeholder : .load())
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<SummaryEntry>) -> Void) {
        // App 寫入資料時會主動 reloadAllTimelines；此處僅作 30 分鐘保底刷新。
        let next = Calendar.current.date(byAdding: .minute, value: 30, to: .now) ?? .now.addingTimeInterval(1800)
        completion(Timeline(entries: [.load()], policy: .after(next)))
    }
}

// MARK: - 相容：containerBackground 為 iOS 17+，iOS 16 退回一般背景

extension View {
    @ViewBuilder
    func widgetBackground() -> some View {
        if #available(iOS 17.0, *) {
            containerBackground(.fill.tertiary, for: .widget)
        } else {
            padding().background(Color(.secondarySystemBackground))
        }
    }
}

// MARK: - 格式化

private func money(_ minor: Int64, _ code: String) -> String {
    let f = NumberFormatter()
    f.numberStyle = .currency
    f.currencyCode = code
    f.maximumFractionDigits = 0
    return f.string(from: NSNumber(value: Double(minor) / 100)) ?? "\(minor / 100)"
}

private let deepLink = URL(string: "com.strawcoding.strawmoneybook://open")

// MARK: - 本月摘要

struct SummaryWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SummaryEntry

    var body: some View {
        switch family {
        case .accessoryRectangular: rectangular
        case .accessoryInline: Text("支出 \(money(entry.expenseMinor, entry.currencyCode))")
        case .systemMedium: medium
        default: small
        }
    }

    private var title: String { entry.ledgerName.isEmpty ? "本月" : entry.ledgerName }

    private var small: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.caption).foregroundStyle(.secondary).lineLimit(1)
            Text("結餘").font(.caption2).foregroundStyle(.secondary)
            Text(money(entry.netMinor, entry.currencyCode))
                .font(.title2.bold()).minimumScaleFactor(0.6).lineLimit(1)
                .foregroundStyle(entry.netMinor >= 0 ? Color.green : Color.red)
            Spacer(minLength: 0)
            Label(money(entry.expenseMinor, entry.currencyCode), systemImage: "arrow.up.right")
                .font(.caption).lineLimit(1)
            Label(money(entry.incomeMinor, entry.currencyCode), systemImage: "arrow.down.left")
                .font(.caption).lineLimit(1)
        }
    }

    private var medium: some View {
        HStack(spacing: 12) {
            small
            Chart {
                BarMark(x: .value("類型", "收入"), y: .value("金額", Double(entry.incomeMinor) / 100))
                    .foregroundStyle(Color.green)
                BarMark(x: .value("類型", "支出"), y: .value("金額", Double(entry.expenseMinor) / 100))
                    .foregroundStyle(Color.orange)
            }
            .chartYAxis(.hidden)
        }
    }

    private var rectangular: some View {
        VStack(alignment: .leading) {
            Text(title).font(.caption2).lineLimit(1)
            Text("支出 \(money(entry.expenseMinor, entry.currencyCode))").font(.headline).minimumScaleFactor(0.6)
            Text("收入 \(money(entry.incomeMinor, entry.currencyCode))").font(.caption2)
        }
    }
}

struct StrawMoneySummaryWidget: Widget {
    let kind = "StrawMoneySummaryWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SummaryProvider()) { entry in
            SummaryWidgetView(entry: entry)
                .widgetBackground()
        }
        .configurationDisplayName("本月收支")
        .description("顯示目前帳本本月的結餘、收入與支出。")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular, .accessoryInline])
    }
}

// MARK: - 快速記帳

struct QuickAddWidgetView: View {
    var body: some View {
        VStack(spacing: 6) {
            Image(systemName: "plus.circle.fill").font(.largeTitle).foregroundStyle(.tint)
            Text("快速記帳").font(.caption.bold())
        }
        .widgetURL(deepLink)
    }
}

struct StrawMoneyQuickAddWidget: Widget {
    let kind = "StrawMoneyQuickAddWidget"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SummaryProvider()) { _ in
            QuickAddWidgetView().widgetBackground()
        }
        .configurationDisplayName("快速記帳")
        .description("一鍵開啟 StrawMoneyBook 記一筆。")
        .supportedFamilies([.systemSmall])
    }
}

@main
struct StrawMoneyWidgetBundle: WidgetBundle {
    var body: some Widget {
        StrawMoneySummaryWidget()
        StrawMoneyQuickAddWidget()
    }
}
