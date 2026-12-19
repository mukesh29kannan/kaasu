import WidgetKit
import SwiftUI

struct KaasuSnapshot: Codable {
    let balanceText: String
    let tier: String
    let incomeText: String
    let spentText: String
    let cardDueText: String
    let hasCardDue: Bool
    let updatedAt: String
    let isSignedIn: Bool

    static let placeholder = KaasuSnapshot(
        balanceText: "₹1,42,500",
        tier: "TIER 03 · STEADY",
        incomeText: "₹85,000",
        spentText: "₹31,200",
        cardDueText: "₹8,450",
        hasCardDue: true,
        updatedAt: "SYNCED",
        isSignedIn: true
    )

    static let empty = KaasuSnapshot(
        balanceText: "—",
        tier: "KAASU VAULT",
        incomeText: "₹0",
        spentText: "₹0",
        cardDueText: "ALL CLEAR",
        hasCardDue: false,
        updatedAt: "OPEN APP",
        isSignedIn: false
    )
}

enum KaasuWidgetStore {
    private static let snapshotKey = "kaasu_widget_snapshot"

    private static func provisionedAppGroups() -> [String] {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let fileData = try? Data(contentsOf: url) else {
            return []
        }

        let startMarker = Data("<plist".utf8)
        let endMarker = Data("</plist>".utf8)
        guard let startRange = fileData.range(of: startMarker),
              let endRange = fileData.range(of: endMarker),
              endRange.upperBound > startRange.lowerBound else {
            return []
        }

        let plistData = fileData.subdata(in: startRange.lowerBound..<endRange.upperBound)
        guard let plist = try? PropertyListSerialization.propertyList(
            from: plistData,
            options: [],
            format: nil
        ) as? [String: Any],
              let entitlements = plist["Entitlements"] as? [String: Any] else {
            return []
        }

        if let groups = entitlements["com.apple.security.application-groups"] as? [String] {
            return groups
        }
        if let single = entitlements["com.apple.security.application-groups"] as? String {
            return [single]
        }
        return []
    }

    private static func infoPlistAppGroups() -> [String] {
        if let groups = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? [String] {
            return groups
        }
        if let single = Bundle.main.object(forInfoDictionaryKey: "ALTAppGroups") as? String {
            return [single]
        }
        return []
    }

    private static var candidateSuites: [String] {
        var ordered: [String] = []
        func appendUnique(_ suite: String) {
            let trimmed = suite.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty && !ordered.contains(trimmed) {
                ordered.append(trimmed)
            }
        }

        // 1. Exact runtime App Groups from embedded.mobileprovision
        for group in provisionedAppGroups() {
            appendUnique(group)
        }

        // 2. AltStore / SideStore remapped App Groups from Info.plist
        for group in infoPlistAppGroups() {
            appendUnique(group)
        }

        // 3. Derived from widget bundle ID (handles both ".KaasuWidget" suffix and ".KaasuWidget.<TEAMID>")
        if let widgetBundleId = Bundle.main.bundleIdentifier {
            if widgetBundleId.contains(".KaasuWidget") {
                let hostId = widgetBundleId.replacingOccurrences(of: ".KaasuWidget", with: "")
                appendUnique("group.\(hostId)")
            }
            let parts = widgetBundleId.split(separator: ".")
            if parts.count > 2 {
                let parentId = parts.dropLast().joined(separator: ".")
                appendUnique("group.\(parentId)")
            }
            appendUnique("group.\(widgetBundleId)")
        }

        // 4. Default App Group fallback
        appendUnique("group.in.kaasu.native")

        // Prioritize suites whose shared container actually exists on this device
        let accessible = ordered.filter {
            FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) != nil
        }
        let remaining = ordered.filter { !accessible.contains($0) }
        return accessible + remaining
    }

    private static func decodeSnapshot(from defaults: UserDefaults) -> KaasuSnapshot? {
        if let rawString = defaults.string(forKey: snapshotKey),
           let data = rawString.data(using: .utf8),
           let decoded = try? JSONDecoder().decode(KaasuSnapshot.self, from: data) {
            return decoded
        }
        if let rawData = defaults.data(forKey: snapshotKey),
           let decoded = try? JSONDecoder().decode(KaasuSnapshot.self, from: rawData) {
            return decoded
        }
        if let rawObject = defaults.object(forKey: snapshotKey),
           JSONSerialization.isValidJSONObject(rawObject),
           let jsonData = try? JSONSerialization.data(withJSONObject: rawObject),
           let decoded = try? JSONDecoder().decode(KaasuSnapshot.self, from: jsonData) {
            return decoded
        }
        return nil
    }

    static func loadSnapshot() -> KaasuSnapshot {
        var fallback: KaasuSnapshot?
        for suite in candidateSuites {
            guard let defaults = UserDefaults(suiteName: suite) else { continue }
            if let decoded = decodeSnapshot(from: defaults) {
                if decoded.isSignedIn {
                    return decoded
                }
                if fallback == nil {
                    fallback = decoded
                }
            }
        }
        return fallback ?? .empty
    }
}

struct KaasuEntry: TimelineEntry {
    let date: Date
    let snapshot: KaasuSnapshot
}

struct KaasuProvider: TimelineProvider {
    func placeholder(in context: Context) -> KaasuEntry {
        KaasuEntry(date: Date(), snapshot: .placeholder)
    }

    func getSnapshot(in context: Context, completion: @escaping (KaasuEntry) -> Void) {
        let snap = context.isPreview ? .placeholder : KaasuWidgetStore.loadSnapshot()
        completion(KaasuEntry(date: Date(), snapshot: snap))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<KaasuEntry>) -> Void) {
        let now = Date()
        let entry = KaasuEntry(date: now, snapshot: KaasuWidgetStore.loadSnapshot())
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 30, to: now) ?? now.addingTimeInterval(1800)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }
}

private extension Color {
    static let kaasuBg = Color(red: 0.039, green: 0.039, blue: 0.039)       // #0A0A0A
    static let kaasuSurface = Color(red: 0.071, green: 0.071, blue: 0.071)  // #121212
    static let kaasuBorder = Color(red: 0.157, green: 0.157, blue: 0.157)   // #282828
    static let kaasuInk = Color.white
    static let kaasuMuted = Color(red: 0.60, green: 0.60, blue: 0.60)       // #999999
    static let kaasuIncome = Color(red: 0.400, green: 0.749, blue: 0.580)   // #66BF94
    static let kaasuExpense = Color(red: 0.910, green: 0.431, blue: 0.471)  // #E86E78
    static let kaasuWarning = Color(red: 0.890, green: 0.686, blue: 0.329)  // #E3AF54
}

struct KaasuWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: KaasuEntry

    var body: some View {
        Group {
            switch family {
            case .systemMedium:
                mediumView
            case .accessoryRectangular:
                lockScreenView
            default:
                smallView
            }
        }
        .widgetURL(URL(string: "kaasu://"))
    }

    private var smallView: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center) {
                Text("K.")
                    .font(.system(size: 15, weight: .bold, design: .serif))
                    .foregroundColor(.kaasuInk)
                Spacer()
                Text("VAULT")
                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                    .tracking(1.6)
                    .foregroundColor(.kaasuMuted)
            }

            Spacer(minLength: 6)

            if entry.snapshot.isSignedIn {
                Text(entry.snapshot.balanceText)
                    .font(.system(size: 22, weight: .bold, design: .serif))
                    .foregroundColor(.kaasuInk)
                    .lineLimit(1)
                    .minimumScaleFactor(0.55)
                    .monospacedDigit()

                Text(entry.snapshot.tier)
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .tracking(1.0)
                    .foregroundColor(.kaasuMuted)
                    .lineLimit(1)
                    .padding(.top, 3)
            } else {
                Text("Sign in")
                    .font(.system(size: 18, weight: .bold, design: .serif))
                    .foregroundColor(.kaasuInk)
                Text("OPEN KAASU TO SYNC")
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .tracking(0.8)
                    .foregroundColor(.kaasuMuted)
                    .padding(.top, 2)
            }

            Spacer(minLength: 8)

            Rectangle()
                .fill(Color.kaasuBorder)
                .frame(height: 1)

            HStack {
                Text("SPENT")
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .tracking(1.0)
                    .foregroundColor(.kaasuMuted)
                Spacer()
                Text(entry.snapshot.spentText)
                    .font(.system(size: 10.5, weight: .bold, design: .monospaced))
                    .foregroundColor(.kaasuExpense)
                    .lineLimit(1)
                    .minimumScaleFactor(0.75)
                    .monospacedDigit()
            }
            .padding(.top, 7)
        }
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .kaasuWidgetBackground()
    }

    private var mediumView: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 6) {
                    Text("K.")
                        .font(.system(size: 15, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                    Text("KAASU VAULT")
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .tracking(1.5)
                        .foregroundColor(.kaasuMuted)
                }

                Spacer(minLength: 6)

                if entry.snapshot.isSignedIn {
                    Text(entry.snapshot.balanceText)
                        .font(.system(size: 26, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                        .lineLimit(1)
                        .minimumScaleFactor(0.55)
                        .monospacedDigit()

                    Text(entry.snapshot.tier)
                        .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                        .tracking(1.0)
                        .foregroundColor(.kaasuMuted)
                        .lineLimit(1)
                        .padding(.top, 4)
                } else {
                    Text("Sign in")
                        .font(.system(size: 20, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                    Text("OPEN APP TO SYNC")
                        .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                        .foregroundColor(.kaasuMuted)
                        .padding(.top, 3)
                }

                Spacer(minLength: 6)

                Text(entry.snapshot.updatedAt)
                    .font(.system(size: 8, weight: .bold, design: .monospaced))
                    .tracking(1.2)
                    .foregroundColor(.kaasuMuted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            Rectangle()
                .fill(Color.kaasuBorder)
                .frame(width: 1)
                .padding(.vertical, 4)

            VStack(alignment: .leading, spacing: 10) {
                metricRow(label: "INFLOW", value: entry.snapshot.incomeText, color: .kaasuIncome)
                metricRow(label: "SPENT", value: entry.snapshot.spentText, color: .kaasuExpense)
                metricRow(
                    label: "CARD DUE",
                    value: entry.snapshot.cardDueText,
                    color: entry.snapshot.hasCardDue ? .kaasuWarning : .kaasuIncome
                )
            }
            .frame(width: 122, alignment: .leading)
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .kaasuWidgetBackground()
    }

    private var lockScreenView: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("KAASU VAULT")
                .font(.system(size: 9, weight: .bold, design: .monospaced))
                .tracking(1.0)
            Text(entry.snapshot.isSignedIn ? entry.snapshot.balanceText : "Open Kaasu")
                .font(.system(size: 17, weight: .bold, design: .rounded))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .monospacedDigit()
            Text("SPENT \(entry.snapshot.spentText)")
                .font(.system(size: 10, weight: .semibold, design: .monospaced))
                .lineLimit(1)
                .minimumScaleFactor(0.75)
                .opacity(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kaasuLockScreenBackground()
    }

    private func metricRow(label: String, value: String, color: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label)
                .font(.system(size: 8, weight: .bold, design: .monospaced))
                .tracking(1.2)
                .foregroundColor(.kaasuMuted)
            Text(value)
                .font(.system(size: 13, weight: .bold, design: .monospaced))
                .foregroundColor(color)
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .monospacedDigit()
        }
    }
}

private extension View {
    @ViewBuilder
    func kaasuWidgetBackground() -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(Color.kaasuBg, for: .widget)
        } else {
            self.background(Color.kaasuBg)
        }
    }

    @ViewBuilder
    func kaasuLockScreenBackground() -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(.clear, for: .widget)
        } else {
            self
        }
    }
}

struct KaasuVaultWidget: Widget {
    let kind: String = "KaasuVaultWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: KaasuProvider()) { entry in
            KaasuWidgetView(entry: entry)
        }
        .configurationDisplayName("Kaasu Vault")
        .description("Live liquid balance, monthly cashflow, and credit card bill due.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryRectangular])
    }
}

@main
struct KaasuWidgetBundle: WidgetBundle {
    var body: some Widget {
        KaasuVaultWidget()
    }
}
