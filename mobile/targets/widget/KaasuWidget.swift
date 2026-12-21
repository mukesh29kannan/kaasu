import WidgetKit
import SwiftUI
import Security
import AppIntents

// MARK: - Shared Snapshot & Quick Config Models

struct KaasuSnapshot: Codable {
    let balanceText: String
    let tier: String
    let incomeText: String
    let spentText: String
    let cardDueText: String
    let hasCardDue: Bool
    let updatedAt: String
    let isSignedIn: Bool
    let updatedAtEpochMs: Double?

    init(
        balanceText: String,
        tier: String,
        incomeText: String,
        spentText: String,
        cardDueText: String,
        hasCardDue: Bool,
        updatedAt: String,
        isSignedIn: Bool,
        updatedAtEpochMs: Double? = nil
    ) {
        self.balanceText = balanceText
        self.tier = tier
        self.incomeText = incomeText
        self.spentText = spentText
        self.cardDueText = cardDueText
        self.hasCardDue = hasCardDue
        self.updatedAt = updatedAt
        self.isSignedIn = isSignedIn
        self.updatedAtEpochMs = updatedAtEpochMs
    }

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

struct KaasuQuickCategory: Codable, Equatable {
    let id: String
    let name: String
}

struct KaasuQuickConfig: Codable {
    let apiBaseUrl: String
    let defaultAccountId: String
    let defaultAccountName: String
    let categories: [KaasuQuickCategory]
    let isSignedIn: Bool
    let updatedAtEpochMs: Double?

    static let placeholder = KaasuQuickConfig(
        apiBaseUrl: "https://kaasu-one-beta.vercel.app",
        defaultAccountId: "placeholder",
        defaultAccountName: "Primary Bank",
        categories: [
            KaasuQuickCategory(id: "food", name: "Food"),
            KaasuQuickCategory(id: "travel", name: "Transport"),
            KaasuQuickCategory(id: "groceries", name: "Groceries")
        ],
        isSignedIn: true,
        updatedAtEpochMs: nil
    )

    static let empty = KaasuQuickConfig(
        apiBaseUrl: "https://kaasu-one-beta.vercel.app",
        defaultAccountId: "",
        defaultAccountName: "",
        categories: [],
        isSignedIn: false,
        updatedAtEpochMs: nil
    )
}

struct KaasuQuickDraft: Codable {
    var amountRupees: Int
    var categoryIndex: Int
    var statusMessage: String?
    var statusIsError: Bool
    var statusEpochSeconds: Double?
    var draftUpdatedEpochMs: Double?

    static let empty = KaasuQuickDraft(
        amountRupees: 0,
        categoryIndex: 0,
        statusMessage: nil,
        statusIsError: false,
        statusEpochSeconds: nil,
        draftUpdatedEpochMs: nil
    )
}

// MARK: - Indian Rupee & IST Formatting Helpers

private enum KaasuFormatter {
    static func formatINR(rupees: Int) -> String {
        let negative = rupees < 0
        let digits = String(abs(rupees))
        let grouped: String
        if digits.count <= 3 {
            grouped = digits
        } else {
            let last3 = String(digits.suffix(3))
            let rest = String(digits.dropLast(3))
            var parts: [String] = []
            var idx = rest.endIndex
            while idx > rest.startIndex {
                let start = rest.index(idx, offsetBy: -2, limitedBy: rest.startIndex) ?? rest.startIndex
                parts.insert(String(rest[start..<idx]), at: 0)
                idx = start
            }
            grouped = (parts + [last3]).joined(separator: ",")
        }
        return "\(negative ? "-" : "")₹\(grouped)"
    }

    static func formatINR(paise: Int, showDecimals: Bool) -> String {
        let negative = paise < 0
        let absPaise = abs(paise)
        let whole = absPaise / 100
        let frac = absPaise % 100
        let base = formatINR(rupees: negative ? -whole : whole)
        if !showDecimals {
            return base
        }
        let fracText = frac < 10 ? "0\(frac)" : "\(frac)"
        return "\(base).\(fracText)"
    }

    static func istTodayISO() -> String {
        let fmt = DateFormatter()
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.timeZone = TimeZone(identifier: "Asia/Kolkata")
        fmt.dateFormat = "yyyy-MM-dd"
        return fmt.string(from: Date())
    }

    static func istTimeHHMM() -> String {
        let fmt = DateFormatter()
        fmt.calendar = Calendar(identifier: .gregorian)
        fmt.locale = Locale(identifier: "en_US_POSIX")
        fmt.timeZone = TimeZone(identifier: "Asia/Kolkata")
        fmt.dateFormat = "HH:mm"
        return fmt.string(from: Date())
    }

    static func vaultTier(for balancePaise: Int) -> String {
        let rupees = Double(balancePaise) / 100.0
        if rupees < 0 { return "TIER 00 · OVERDRAWN" }
        if rupees < 10_000 { return "TIER 01 · LEAN" }
        if rupees < 100_000 { return "TIER 02 · BUILDING" }
        if rupees < 500_000 { return "TIER 03 · STEADY" }
        if rupees < 2_500_000 { return "TIER 04 · FORTIFIED" }
        return "TIER 05 · SOVEREIGN"
    }
}

// MARK: - Dual-Channel Shared Storage (App Group + Shared Keychain)

private struct ProvisioningDetails {
    let appGroups: [String]
    let keychainGroups: [String]
    let teamPrefix: String?
}

enum KaasuWidgetStore {
    private static let snapshotKey = "kaasu_widget_snapshot"
    private static let quickConfigKey = "kaasu_widget_quick_config"
    private static let authTokenKey = "kaasu_widget_auth_token"
    private static let liveSnapshotCacheKey = "kaasu_widget_live_snapshot_cache"
    private static let keychainServices = ["in.kaasu.widget:no-auth", "in.kaasu.widget"]

    private static func readProvisioningDetails() -> ProvisioningDetails {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let fileData = try? Data(contentsOf: url) else {
            return ProvisioningDetails(appGroups: [], keychainGroups: [], teamPrefix: nil)
        }

        let startMarker = Data("<plist".utf8)
        let endMarker = Data("</plist>".utf8)
        guard let startRange = fileData.range(of: startMarker),
              let endRange = fileData.range(of: endMarker),
              endRange.upperBound > startRange.lowerBound else {
            return ProvisioningDetails(appGroups: [], keychainGroups: [], teamPrefix: nil)
        }

        let plistData = fileData.subdata(in: startRange.lowerBound..<endRange.upperBound)
        guard let plist = try? PropertyListSerialization.propertyList(
            from: plistData,
            options: [],
            format: nil
        ) as? [String: Any] else {
            return ProvisioningDetails(appGroups: [], keychainGroups: [], teamPrefix: nil)
        }

        let entitlements = plist["Entitlements"] as? [String: Any] ?? [:]

        var appGroups: [String] = []
        if let groups = entitlements["com.apple.security.application-groups"] as? [String] {
            appGroups = groups
        } else if let single = entitlements["com.apple.security.application-groups"] as? String {
            appGroups = [single]
        }

        var teamPrefix: String?
        if let prefixes = plist["ApplicationIdentifierPrefix"] as? [String], let first = prefixes.first {
            teamPrefix = first.trimmingCharacters(in: CharacterSet(charactersIn: "."))
        } else if let teams = plist["TeamIdentifier"] as? [String], let first = teams.first {
            teamPrefix = first.trimmingCharacters(in: CharacterSet(charactersIn: "."))
        } else if let appId = entitlements["application-identifier"] as? String,
                  let dot = appId.firstIndex(of: ".") {
            teamPrefix = String(appId[..<dot])
        }

        var keychainGroups: [String] = []
        if let rawGroups = entitlements["keychain-access-groups"] as? [String] {
            for grp in rawGroups {
                if grp.hasSuffix(".*") || grp == "*" { continue }
                if let prefix = teamPrefix {
                    let expanded = grp.replacingOccurrences(of: "$(AppIdentifierPrefix)", with: "\(prefix).")
                    if !expanded.contains("$(") {
                        keychainGroups.append(expanded)
                    }
                } else if !grp.contains("$(") {
                    keychainGroups.append(grp)
                }
            }
        }

        return ProvisioningDetails(
            appGroups: appGroups,
            keychainGroups: keychainGroups,
            teamPrefix: teamPrefix
        )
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

    private static func derivedHostBundleId() -> String? {
        guard let widgetBundleId = Bundle.main.bundleIdentifier else { return nil }
        if widgetBundleId.contains(".KaasuWidget") {
            return widgetBundleId.replacingOccurrences(of: ".KaasuWidget", with: "")
        }
        let parts = widgetBundleId.split(separator: ".")
        if parts.count > 2 {
            return parts.dropLast().joined(separator: ".")
        }
        return nil
    }

    private static func candidateSuites(from prov: ProvisioningDetails) -> [String] {
        var ordered: [String] = []
        func appendUnique(_ suite: String) {
            let trimmed = suite.trimmingCharacters(in: .whitespacesAndNewlines)
            if !trimmed.isEmpty && !ordered.contains(trimmed) {
                ordered.append(trimmed)
            }
        }

        for group in prov.appGroups {
            appendUnique(group)
        }
        for group in infoPlistAppGroups() {
            appendUnique(group)
        }
        if let hostId = derivedHostBundleId() {
            appendUnique("group.\(hostId)")
        }
        if let widgetBundleId = Bundle.main.bundleIdentifier {
            appendUnique("group.\(widgetBundleId)")
        }
        appendUnique("group.in.kaasu.native")

        let accessible = ordered.filter {
            FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: $0) != nil
        }
        let remaining = ordered.filter { !accessible.contains($0) }
        return accessible + remaining
    }

    private static func candidateKeychainGroups(from prov: ProvisioningDetails) -> [String?] {
        var groups: [String?] = [nil] // nil searches all keychain access groups entitled to the widget
        func appendUnique(_ group: String) {
            if !group.isEmpty && !groups.contains(where: { $0 == group }) {
                groups.append(group)
            }
        }
        for grp in prov.keychainGroups {
            appendUnique(grp)
        }
        if let prefix = prov.teamPrefix {
            appendUnique("\(prefix).in.kaasu.shared")
            if let hostId = derivedHostBundleId() {
                appendUnique("\(prefix).\(hostId)")
            }
            appendUnique("\(prefix).in.kaasu.native")
        }
        return groups
    }

    private static func decodeJSON<T: Decodable>(_ type: T.Type, key: String, from defaults: UserDefaults) -> T? {
        if let rawString = defaults.string(forKey: key),
           let data = rawString.data(using: .utf8),
           let decoded = try? JSONDecoder().decode(T.self, from: data) {
            return decoded
        }
        if let rawData = defaults.data(forKey: key),
           let decoded = try? JSONDecoder().decode(T.self, from: rawData) {
            return decoded
        }
        if let rawObject = defaults.object(forKey: key),
           JSONSerialization.isValidJSONObject(rawObject),
           let jsonData = try? JSONSerialization.data(withJSONObject: rawObject),
           let decoded = try? JSONDecoder().decode(T.self, from: jsonData) {
            return decoded
        }
        return nil
    }

    private static func readKeychainData(key: String, accessGroup: String?) -> Data? {
        let encodedKey = Data(key.utf8)
        for service in keychainServices {
            var query: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: service,
                kSecAttrAccount as String: encodedKey,
                kSecAttrGeneric as String: encodedKey,
                kSecMatchLimit as String: kSecMatchLimitOne,
                kSecReturnData as String: kCFBooleanTrue as Any
            ]
            if let accessGroup {
                query[kSecAttrAccessGroup as String] = accessGroup
            }
            var item: CFTypeRef?
            let status = SecItemCopyMatching(query as CFDictionary, &item)
            if status == errSecSuccess, let data = item as? Data, !data.isEmpty {
                return data
            }
        }
        return nil
    }

    private static func loadAppSnapshot(prov: ProvisioningDetails) -> KaasuSnapshot {
        var fallback: KaasuSnapshot?

        // Channel 1: App Group UserDefaults
        for suite in candidateSuites(from: prov) {
            guard let defaults = UserDefaults(suiteName: suite) else { continue }
            if let decoded = decodeJSON(KaasuSnapshot.self, key: snapshotKey, from: defaults) {
                if decoded.isSignedIn {
                    return decoded
                }
                if fallback == nil {
                    fallback = decoded
                }
            }
        }

        // Channel 2: Shared iOS Keychain (works on free Apple ID sideloads without App Groups)
        for group in candidateKeychainGroups(from: prov) {
            if let data = readKeychainData(key: snapshotKey, accessGroup: group),
               let decoded = try? JSONDecoder().decode(KaasuSnapshot.self, from: data) {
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

    static func saveLiveSnapshotOverride(_ snapshot: KaasuSnapshot) {
        if let data = try? JSONEncoder().encode(snapshot) {
            UserDefaults.standard.set(data, forKey: liveSnapshotCacheKey)
        }
    }

    static func loadSnapshot() -> KaasuSnapshot {
        let prov = readProvisioningDetails()
        let appSnapshot = loadAppSnapshot(prov: prov)

        guard appSnapshot.isSignedIn else {
            UserDefaults.standard.removeObject(forKey: liveSnapshotCacheKey)
            return appSnapshot
        }

        if let cachedData = UserDefaults.standard.data(forKey: liveSnapshotCacheKey),
           let liveSnapshot = try? JSONDecoder().decode(KaasuSnapshot.self, from: cachedData),
           liveSnapshot.isSignedIn {
            let liveMs = liveSnapshot.updatedAtEpochMs ?? 0
            let appMs = appSnapshot.updatedAtEpochMs ?? 0
            if liveMs > appMs {
                return liveSnapshot
            }
        }

        return appSnapshot
    }

    static func loadQuickConfig() -> KaasuQuickConfig {
        let prov = readProvisioningDetails()
        var fallback: KaasuQuickConfig?

        for suite in candidateSuites(from: prov) {
            guard let defaults = UserDefaults(suiteName: suite) else { continue }
            if let decoded = decodeJSON(KaasuQuickConfig.self, key: quickConfigKey, from: defaults) {
                if decoded.isSignedIn {
                    return decoded
                }
                if fallback == nil {
                    fallback = decoded
                }
            }
        }

        for group in candidateKeychainGroups(from: prov) {
            if let data = readKeychainData(key: quickConfigKey, accessGroup: group),
               let decoded = try? JSONDecoder().decode(KaasuQuickConfig.self, from: data) {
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

    static func loadAuthToken() -> String? {
        let prov = readProvisioningDetails()
        for group in candidateKeychainGroups(from: prov) {
            if let data = readKeychainData(key: authTokenKey, accessGroup: group),
               let token = String(data: data, encoding: .utf8)?.trimmingCharacters(in: .whitespacesAndNewlines),
               !token.isEmpty {
                return token
            }
        }
        return nil
    }
}

// MARK: - Widget-Local Draft Store (Interactive Quick Expense)

enum KaasuQuickDraftStore {
    private static let draftKey = "kaasu_quick_expense_draft_v1"
    private static let maxDraftRupees = 9_999_999

    static func load(appSyncEpochMs: Double? = nil) -> KaasuQuickDraft {
        guard let data = UserDefaults.standard.data(forKey: draftKey),
              var decoded = try? JSONDecoder().decode(KaasuQuickDraft.self, from: data) else {
            return .empty
        }
        // If the main app synced newer data after a draft was started (e.g. saved via EDIT DETAILS),
        // clear the stale draft amount automatically.
        if decoded.amountRupees > 0,
           let syncMs = appSyncEpochMs,
           let draftMs = decoded.draftUpdatedEpochMs,
           syncMs > draftMs {
            decoded.amountRupees = 0
            decoded.draftUpdatedEpochMs = nil
            save(decoded)
        }
        // Expire transient confirmation/error banner after 2 minutes
        if let ts = decoded.statusEpochSeconds, Date().timeIntervalSince1970 - ts > 120 {
            decoded.statusMessage = nil
            decoded.statusIsError = false
            decoded.statusEpochSeconds = nil
        }
        return decoded
    }

    static func save(_ draft: KaasuQuickDraft) {
        if let data = try? JSONEncoder().encode(draft) {
            UserDefaults.standard.set(data, forKey: draftKey)
        }
    }

    static func addAmount(_ delta: Int) {
        var draft = load()
        draft.amountRupees = min(maxDraftRupees, max(0, draft.amountRupees + delta))
        draft.statusMessage = nil
        draft.statusIsError = false
        draft.statusEpochSeconds = nil
        draft.draftUpdatedEpochMs = Date().timeIntervalSince1970 * 1000.0
        save(draft)
    }

    static func clearAmount() {
        var draft = load()
        draft.amountRupees = 0
        draft.statusMessage = nil
        draft.statusIsError = false
        draft.statusEpochSeconds = nil
        draft.draftUpdatedEpochMs = nil
        save(draft)
    }

    static func cycleCategory(totalCount: Int) {
        var draft = load()
        let slots = max(1, totalCount + 1) // categories + "General"
        draft.categoryIndex = (draft.categoryIndex + 1) % slots
        draft.statusMessage = nil
        draft.statusIsError = false
        draft.statusEpochSeconds = nil
        save(draft)
    }

    static func setStatus(_ message: String, isError: Bool, resetAmount: Bool = false) {
        var draft = load()
        if resetAmount {
            draft.amountRupees = 0
            draft.draftUpdatedEpochMs = nil
        }
        draft.statusMessage = message
        draft.statusIsError = isError
        draft.statusEpochSeconds = Date().timeIntervalSince1970
        save(draft)
    }

    static func selectedCategory(draft: KaasuQuickDraft, config: KaasuQuickConfig) -> KaasuQuickCategory? {
        guard !config.categories.isEmpty else { return nil }
        let slots = config.categories.count + 1
        let idx = ((draft.categoryIndex % slots) + slots) % slots
        if idx < config.categories.count {
            return config.categories[idx]
        }
        return nil
    }
}

// MARK: - Direct Backend API Insert from Widget

private enum KaasuQuickExpenseAPI {
    private struct ApiErrorEnvelope: Decodable {
        struct ErrorDetail: Decodable {
            let message: String?
        }
        let error: ErrorDetail?
    }

    private struct DashboardEnvelope: Decodable {
        struct AccountItem: Decodable {
            let type: String
            let currentBalancePaise: Int
            let isArchived: Bool
        }
        struct DashboardData: Decodable {
            let totalAvailableBalancePaise: Int
            let currentMonthIncomePaise: Int
            let currentMonthExpensePaise: Int
            let accounts: [AccountItem]
        }
        let data: DashboardData?
    }

    private struct CreateTransactionBody: Encodable {
        let type: String
        let amountRupees: String
        let date: String
        let accountId: String
        let toAccountId: String?
        let categoryId: String?
        let description: String
        let notes: String
    }

    static func insertExpense(
        amountRupees: Int,
        category: KaasuQuickCategory?,
        config: KaasuQuickConfig,
        token: String
    ) async -> (ok: Bool, message: String) {
        let base = config.apiBaseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        guard !base.isEmpty,
              let url = URL(string: "\(base)/api/transactions"),
              !config.defaultAccountId.isEmpty else {
            return (false, "SYNC IN APP")
        }

        let categoryLabel = category?.name.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let descriptionText = categoryLabel.isEmpty ? "Quick Expense" : "\(categoryLabel) expense"

        let payload = CreateTransactionBody(
            type: "expense",
            amountRupees: String(amountRupees),
            date: KaasuFormatter.istTodayISO(),
            accountId: config.defaultAccountId,
            toAccountId: nil,
            categoryId: category?.id,
            description: descriptionText,
            notes: "Logged from iOS Quick Expense widget"
        )

        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.timeoutInterval = 15
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("ios-widget-\(UUID().uuidString.lowercased())", forHTTPHeaderField: "Idempotency-Key")

        guard let encodedBody = try? JSONEncoder().encode(payload) else {
            return (false, "ENCODE ERROR")
        }
        request.httpBody = encodedBody

        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse else {
                return (false, "NETWORK ERROR")
            }

            if http.statusCode == 401 {
                return (false, "SIGN IN IN APP")
            }

            guard (200...299).contains(http.statusCode) else {
                if let parsed = try? JSONDecoder().decode(ApiErrorEnvelope.self, from: data),
                   let serverMsg = parsed.error?.message,
                   !serverMsg.isEmpty {
                    let shortMsg = String(serverMsg.prefix(24)).uppercased()
                    return (false, shortMsg)
                }
                return (false, "ERROR \(http.statusCode)")
            }

            await refreshVaultSnapshot(base: base, token: token)

            let amountLabel = KaasuFormatter.formatINR(rupees: amountRupees)
            let suffix = categoryLabel.isEmpty ? "" : " · \(categoryLabel.uppercased())"
            return (true, "SAVED \(amountLabel)\(suffix)")
        } catch {
            return (false, "OFFLINE · RETRY")
        }
    }

    private static func refreshVaultSnapshot(base: String, token: String) async {
        guard let url = URL(string: "\(base)/api/dashboard") else { return }
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.timeoutInterval = 10
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")

        do {
            let (data, response) = try await URLSession.shared.data(for: request)
            guard let http = response as? HTTPURLResponse,
                  (200...299).contains(http.statusCode),
                  let envelope = try? JSONDecoder().decode(DashboardEnvelope.self, from: data),
                  let dash = envelope.data else {
                return
            }

            let previous = KaasuWidgetStore.loadSnapshot()
            let isMasked = previous.balanceText.contains("•")
            let showDecimals = previous.balanceText.contains(".")
            let cardDuePaise = dash.accounts
                .filter { !$0.isArchived && $0.type == "credit_card" && $0.currentBalancePaise < 0 }
                .reduce(0) { $0 + abs($1.currentBalancePaise) }
            let stamp = "SYNCED \(KaasuFormatter.istTimeHHMM())"
            let nowMs = Date().timeIntervalSince1970 * 1000.0

            let updated: KaasuSnapshot
            if isMasked {
                updated = KaasuSnapshot(
                    balanceText: "₹••••••",
                    tier: "PRIVACY MODE",
                    incomeText: "₹••••",
                    spentText: "₹••••",
                    cardDueText: cardDuePaise > 0 ? "BILL DUE" : "ALL CLEAR",
                    hasCardDue: cardDuePaise > 0,
                    updatedAt: stamp,
                    isSignedIn: true,
                    updatedAtEpochMs: nowMs
                )
            } else {
                updated = KaasuSnapshot(
                    balanceText: KaasuFormatter.formatINR(paise: dash.totalAvailableBalancePaise, showDecimals: showDecimals),
                    tier: KaasuFormatter.vaultTier(for: dash.totalAvailableBalancePaise),
                    incomeText: KaasuFormatter.formatINR(paise: dash.currentMonthIncomePaise, showDecimals: false),
                    spentText: KaasuFormatter.formatINR(paise: dash.currentMonthExpensePaise, showDecimals: false),
                    cardDueText: cardDuePaise > 0
                        ? KaasuFormatter.formatINR(paise: cardDuePaise, showDecimals: false)
                        : "ALL CLEAR",
                    hasCardDue: cardDuePaise > 0,
                    updatedAt: stamp,
                    isSignedIn: true,
                    updatedAtEpochMs: nowMs
                )
            }
            KaasuWidgetStore.saveLiveSnapshotOverride(updated)
        } catch {
            // Non-blocking: transaction is already saved on server
        }
    }
}

// MARK: - iOS 17+ Interactive Widget AppIntents

@available(iOS 17.0, *)
struct AddDraftExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Add Expense Amount"
    static var openAppWhenRun: Bool = false

    @Parameter(title: "Amount (INR)")
    var amount: Int

    init() {
        self.amount = 100
    }

    init(amount: Int) {
        self.amount = amount
    }

    func perform() async throws -> some IntentResult {
        KaasuQuickDraftStore.addAmount(amount)
        WidgetCenter.shared.reloadTimelines(ofKind: "KaasuQuickExpenseWidget")
        return .result()
    }
}

@available(iOS 17.0, *)
struct ClearDraftExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Clear Expense Draft"
    static var openAppWhenRun: Bool = false

    init() {}

    func perform() async throws -> some IntentResult {
        KaasuQuickDraftStore.clearAmount()
        WidgetCenter.shared.reloadTimelines(ofKind: "KaasuQuickExpenseWidget")
        return .result()
    }
}

@available(iOS 17.0, *)
struct CycleExpenseCategoryIntent: AppIntent {
    static var title: LocalizedStringResource = "Switch Expense Category"
    static var openAppWhenRun: Bool = false

    init() {}

    func perform() async throws -> some IntentResult {
        let config = KaasuWidgetStore.loadQuickConfig()
        KaasuQuickDraftStore.cycleCategory(totalCount: config.categories.count)
        WidgetCenter.shared.reloadTimelines(ofKind: "KaasuQuickExpenseWidget")
        return .result()
    }
}

@available(iOS 17.0, *)
struct LogQuickExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Save Quick Expense"
    static var openAppWhenRun: Bool = false

    init() {}

    func perform() async throws -> some IntentResult {
        let draft = KaasuQuickDraftStore.load()
        guard draft.amountRupees > 0 else {
            return .result()
        }

        let config = KaasuWidgetStore.loadQuickConfig()
        guard config.isSignedIn, !config.defaultAccountId.isEmpty else {
            KaasuQuickDraftStore.setStatus("OPEN APP TO SYNC", isError: true)
            WidgetCenter.shared.reloadTimelines(ofKind: "KaasuQuickExpenseWidget")
            return .result()
        }

        guard let token = KaasuWidgetStore.loadAuthToken() else {
            KaasuQuickDraftStore.setStatus("SIGN IN IN APP", isError: true)
            WidgetCenter.shared.reloadTimelines(ofKind: "KaasuQuickExpenseWidget")
            return .result()
        }

        let category = KaasuQuickDraftStore.selectedCategory(draft: draft, config: config)
        let result = await KaasuQuickExpenseAPI.insertExpense(
            amountRupees: draft.amountRupees,
            category: category,
            config: config,
            token: token
        )

        KaasuQuickDraftStore.setStatus(
            result.message,
            isError: !result.ok,
            resetAmount: result.ok
        )
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

// MARK: - Timeline Entries & Providers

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

struct KaasuQuickEntry: TimelineEntry {
    let date: Date
    let snapshot: KaasuSnapshot
    let config: KaasuQuickConfig
    let draft: KaasuQuickDraft
}

struct KaasuQuickProvider: TimelineProvider {
    func placeholder(in context: Context) -> KaasuQuickEntry {
        KaasuQuickEntry(
            date: Date(),
            snapshot: .placeholder,
            config: .placeholder,
            draft: KaasuQuickDraft(
                amountRupees: 250,
                categoryIndex: 0,
                statusMessage: nil,
                statusIsError: false,
                statusEpochSeconds: nil,
                draftUpdatedEpochMs: nil
            )
        )
    }

    func getSnapshot(in context: Context, completion: @escaping (KaasuQuickEntry) -> Void) {
        if context.isPreview {
            completion(placeholder(in: context))
            return
        }
        let config = KaasuWidgetStore.loadQuickConfig()
        completion(
            KaasuQuickEntry(
                date: Date(),
                snapshot: KaasuWidgetStore.loadSnapshot(),
                config: config,
                draft: KaasuQuickDraftStore.load(appSyncEpochMs: config.updatedAtEpochMs)
            )
        )
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<KaasuQuickEntry>) -> Void) {
        let now = Date()
        let config = KaasuWidgetStore.loadQuickConfig()
        let entry = KaasuQuickEntry(
            date: now,
            snapshot: KaasuWidgetStore.loadSnapshot(),
            config: config,
            draft: KaasuQuickDraftStore.load(appSyncEpochMs: config.updatedAtEpochMs)
        )
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: now) ?? now.addingTimeInterval(900)
        completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
    }
}

// MARK: - CRED Obsidian Monochrome Palette

private extension Color {
    static let kaasuBg = Color(red: 0.039, green: 0.039, blue: 0.039)       // #0A0A0A
    static let kaasuSurface = Color(red: 0.071, green: 0.071, blue: 0.071)  // #121212
    static let kaasuBorder = Color(red: 0.157, green: 0.157, blue: 0.157)   // #282828
    static let kaasuBorderStrong = Color(red: 0.30, green: 0.30, blue: 0.30)
    static let kaasuInk = Color.white
    static let kaasuMuted = Color(red: 0.60, green: 0.60, blue: 0.60)       // #999999
    static let kaasuIncome = Color(red: 0.400, green: 0.749, blue: 0.580)   // #66BF94
    static let kaasuExpense = Color(red: 0.910, green: 0.431, blue: 0.471)  // #E86E78
    static let kaasuWarning = Color(red: 0.890, green: 0.686, blue: 0.329)  // #E3AF54
}

// MARK: - Widget 1: Kaasu Vault (Live Balance & Cashflow)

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

// MARK: - Widget 2: Quick Expense (Interactive Insert + Prefilled Deep Link)

struct KaasuQuickExpenseWidgetView: View {
    @Environment(\.widgetFamily) var family
    let entry: KaasuQuickEntry

    private var isSignedIn: Bool {
        entry.snapshot.isSignedIn || entry.config.isSignedIn
    }

    private var selectedCategory: KaasuQuickCategory? {
        KaasuQuickDraftStore.selectedCategory(draft: entry.draft, config: entry.config)
    }

    private var categoryLabel: String {
        selectedCategory?.name.uppercased() ?? "GENERAL"
    }

    private var customExpenseURL: URL {
        var components = URLComponents()
        components.scheme = "kaasu"
        components.host = "new-transaction"
        var items: [URLQueryItem] = [URLQueryItem(name: "type", value: "expense")]
        if entry.draft.amountRupees > 0 {
            items.append(URLQueryItem(name: "amount", value: String(entry.draft.amountRupees)))
        }
        if let cat = selectedCategory {
            items.append(URLQueryItem(name: "categoryId", value: cat.id))
            items.append(URLQueryItem(name: "description", value: cat.name))
        }
        if !entry.config.defaultAccountId.isEmpty {
            items.append(URLQueryItem(name: "accountId", value: entry.config.defaultAccountId))
        }
        components.queryItems = items
        return components.url ?? URL(string: "kaasu://new-transaction?type=expense")!
    }

    var body: some View {
        Group {
            switch family {
            case .systemMedium:
                mediumQuickView
            case .accessoryCircular:
                lockCircularView
            case .accessoryRectangular:
                lockRectangularView
            default:
                smallQuickView
            }
        }
        .widgetURL(customExpenseURL)
    }

    private var smallQuickView: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .center, spacing: 4) {
                Text("K.")
                    .font(.system(size: 14, weight: .bold, design: .serif))
                    .foregroundColor(.kaasuInk)
                Spacer()
                Text("QUICK ADD")
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .tracking(1.2)
                    .foregroundColor(.kaasuMuted)
            }

            Spacer(minLength: 4)

            if !isSignedIn {
                Text("Sign in")
                    .font(.system(size: 18, weight: .bold, design: .serif))
                    .foregroundColor(.kaasuInk)
                Text("OPEN KAASU TO LOG")
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .tracking(0.8)
                    .foregroundColor(.kaasuMuted)
                    .padding(.top, 2)
                Spacer(minLength: 6)
            } else if #available(iOS 17.0, *) {
                if entry.draft.amountRupees > 0 {
                    Text(KaasuFormatter.formatINR(rupees: entry.draft.amountRupees))
                        .font(.system(size: 22, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                        .monospacedDigit()
                    Button(intent: CycleExpenseCategoryIntent()) {
                        Text("\(categoryLabel) ↻")
                            .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                            .tracking(0.8)
                            .foregroundColor(.kaasuExpense)
                            .lineLimit(1)
                    }
                    .buttonStyle(.plain)
                    .padding(.top, 2)
                } else if let status = entry.draft.statusMessage {
                    Text(entry.draft.statusIsError ? "RETRY" : "LOGGED")
                        .font(.system(size: 16, weight: .bold, design: .serif))
                        .foregroundColor(entry.draft.statusIsError ? .kaasuExpense : .kaasuIncome)
                    Text(status)
                        .font(.system(size: 8, weight: .bold, design: .monospaced))
                        .foregroundColor(entry.draft.statusIsError ? .kaasuExpense : .kaasuIncome)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                        .padding(.top, 2)
                } else {
                    Text("New Expense")
                        .font(.system(size: 16, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                        .lineLimit(1)
                        .minimumScaleFactor(0.8)
                    Text("SPENT \(entry.snapshot.spentText)")
                        .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                        .foregroundColor(.kaasuMuted)
                        .lineLimit(1)
                        .padding(.top, 2)
                }

                Spacer(minLength: 6)

                HStack(spacing: 4) {
                    smallIncrementChip(amount: 50, label: "+50")
                    smallIncrementChip(amount: 100, label: "+100")
                    smallIncrementChip(amount: 500, label: "+500")
                }
                .padding(.bottom, 6)

                if entry.draft.amountRupees > 0 {
                    HStack(spacing: 5) {
                        Button(intent: LogQuickExpenseIntent()) {
                            Text("LOG")
                                .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                                .tracking(1.1)
                                .foregroundColor(.kaasuBg)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 7)
                                .background(Color.kaasuInk)
                        }
                        .buttonStyle(.plain)

                        Button(intent: ClearDraftExpenseIntent()) {
                            Text("×")
                                .font(.system(size: 12, weight: .bold, design: .monospaced))
                                .foregroundColor(.kaasuInk)
                                .frame(width: 26)
                                .padding(.vertical, 5)
                                .background(Color.kaasuSurface)
                                .overlay(
                                    Rectangle().stroke(Color.kaasuBorderStrong, lineWidth: 1)
                                )
                        }
                        .buttonStyle(.plain)
                    }
                } else {
                    Link(destination: customExpenseURL) {
                        Text("+ NEW EXPENSE")
                            .font(.system(size: 9, weight: .bold, design: .monospaced))
                            .tracking(0.9)
                            .foregroundColor(.kaasuBg)
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 7)
                            .background(Color.kaasuInk)
                    }
                }
            } else {
                Text("New Expense")
                    .font(.system(size: 18, weight: .bold, design: .serif))
                    .foregroundColor(.kaasuInk)
                Text("SPENT \(entry.snapshot.spentText)")
                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                    .foregroundColor(.kaasuMuted)
                    .padding(.top, 2)

                Spacer(minLength: 8)

                Link(destination: customExpenseURL) {
                    Text("+ NEW EXPENSE")
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .tracking(1.0)
                        .foregroundColor(.kaasuBg)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(Color.kaasuInk)
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .kaasuWidgetBackground()
    }

    private var mediumQuickView: some View {
        HStack(spacing: 12) {
            // Left Column: Live Amount Draft + Category + Save/Open CTA
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 6) {
                    Text("K.")
                        .font(.system(size: 14, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                    Text("QUICK EXPENSE")
                        .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                        .tracking(1.3)
                        .foregroundColor(.kaasuMuted)
                }

                Spacer(minLength: 4)

                if !isSignedIn {
                    Text("Sign in")
                        .font(.system(size: 20, weight: .bold, design: .serif))
                        .foregroundColor(.kaasuInk)
                    Text("OPEN APP TO LOG EXPENSES")
                        .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                        .foregroundColor(.kaasuMuted)
                        .padding(.top, 3)
                    Spacer(minLength: 6)
                } else {
                    Text(KaasuFormatter.formatINR(rupees: entry.draft.amountRupees))
                        .font(.system(size: 26, weight: .bold, design: .serif))
                        .foregroundColor(entry.draft.amountRupees > 0 ? .kaasuInk : .kaasuMuted)
                        .lineLimit(1)
                        .minimumScaleFactor(0.55)
                        .monospacedDigit()

                    if #available(iOS 17.0, *) {
                        Button(intent: CycleExpenseCategoryIntent()) {
                            HStack(spacing: 4) {
                                Text(categoryLabel)
                                    .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                                    .tracking(0.9)
                                    .foregroundColor(.kaasuInk)
                                    .lineLimit(1)
                                Text("↻")
                                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                                    .foregroundColor(.kaasuMuted)
                            }
                            .padding(.horizontal, 6)
                            .padding(.vertical, 3)
                            .background(Color.kaasuSurface)
                            .overlay(
                                Rectangle().stroke(Color.kaasuBorder, lineWidth: 1)
                            )
                        }
                        .buttonStyle(.plain)
                        .padding(.top, 4)
                    } else {
                        Text(entry.config.defaultAccountName.isEmpty ? "TAP TO ADD" : entry.config.defaultAccountName.uppercased())
                            .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                            .foregroundColor(.kaasuMuted)
                            .padding(.top, 3)
                    }

                    Spacer(minLength: 4)

                    if let status = entry.draft.statusMessage {
                        Text(status)
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .tracking(0.6)
                            .foregroundColor(entry.draft.statusIsError ? .kaasuExpense : .kaasuIncome)
                            .lineLimit(1)
                            .minimumScaleFactor(0.75)
                            .padding(.bottom, 5)
                    } else if !entry.config.defaultAccountName.isEmpty {
                        Text(entry.config.defaultAccountName.uppercased())
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .tracking(0.9)
                            .foregroundColor(.kaasuMuted)
                            .lineLimit(1)
                            .padding(.bottom, 5)
                    }

                    if #available(iOS 17.0, *), entry.draft.amountRupees > 0 {
                        HStack(spacing: 6) {
                            Button(intent: LogQuickExpenseIntent()) {
                                Text("LOG \(KaasuFormatter.formatINR(rupees: entry.draft.amountRupees))")
                                    .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                                    .tracking(0.9)
                                    .foregroundColor(.kaasuBg)
                                    .lineLimit(1)
                                    .minimumScaleFactor(0.75)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 7)
                                    .padding(.horizontal, 6)
                                    .background(Color.kaasuInk)
                            }
                            .buttonStyle(.plain)

                            Button(intent: ClearDraftExpenseIntent()) {
                                Text("×")
                                    .font(.system(size: 13, weight: .bold, design: .monospaced))
                                    .foregroundColor(.kaasuInk)
                                    .frame(width: 28)
                                    .padding(.vertical, 5)
                                    .background(Color.kaasuSurface)
                                    .overlay(
                                        Rectangle().stroke(Color.kaasuBorderStrong, lineWidth: 1)
                                    )
                            }
                            .buttonStyle(.plain)
                        }
                    } else {
                        Link(destination: customExpenseURL) {
                            Text("+ NEW EXPENSE")
                                .font(.system(size: 9.5, weight: .bold, design: .monospaced))
                                .tracking(1.0)
                                .foregroundColor(.kaasuBg)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 7)
                                .background(Color.kaasuInk)
                        }
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)

            Rectangle()
                .fill(Color.kaasuBorder)
                .frame(width: 1)
                .padding(.vertical, 2)

            // Right Column: Quick Rupee Increments + Custom Entry Link
            VStack(spacing: 6) {
                if #available(iOS 17.0, *), isSignedIn {
                    HStack(spacing: 6) {
                        mediumIncrementTile(amount: 50, label: "+₹50")
                        mediumIncrementTile(amount: 100, label: "+₹100")
                    }
                    HStack(spacing: 6) {
                        mediumIncrementTile(amount: 200, label: "+₹200")
                        mediumIncrementTile(amount: 500, label: "+₹500")
                    }
                } else {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("MONTH SPENT")
                            .font(.system(size: 8, weight: .bold, design: .monospaced))
                            .tracking(1.0)
                            .foregroundColor(.kaasuMuted)
                        Text(entry.snapshot.spentText)
                            .font(.system(size: 16, weight: .bold, design: .monospaced))
                            .foregroundColor(.kaasuExpense)
                            .monospacedDigit()
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                }

                Link(destination: customExpenseURL) {
                    Text(entry.draft.amountRupees > 0 ? "EDIT DETAILS ↗" : "CUSTOM FORM ↗")
                        .font(.system(size: 8.5, weight: .bold, design: .monospaced))
                        .tracking(0.9)
                        .foregroundColor(.kaasuInk)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 7)
                        .background(Color.kaasuSurface)
                        .overlay(
                            Rectangle().stroke(Color.kaasuBorderStrong, lineWidth: 1)
                        )
                }
            }
            .frame(width: 132)
        }
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .kaasuWidgetBackground()
    }

    private var lockCircularView: some View {
        ZStack {
            AccessoryWidgetBackground()
            VStack(spacing: 1) {
                Text("+₹")
                    .font(.system(size: 18, weight: .bold, design: .monospaced))
                Text("ADD")
                    .font(.system(size: 8, weight: .bold, design: .monospaced))
                    .tracking(0.8)
            }
        }
        .kaasuLockScreenBackground()
    }

    private var lockRectangularView: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("KAASU · QUICK ADD")
                .font(.system(size: 9, weight: .bold, design: .monospaced))
                .tracking(0.9)
            Text("+ New Expense")
                .font(.system(size: 15, weight: .bold, design: .rounded))
                .lineLimit(1)
            Text("SPENT \(entry.snapshot.spentText)")
                .font(.system(size: 9.5, weight: .semibold, design: .monospaced))
                .lineLimit(1)
                .opacity(0.8)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kaasuLockScreenBackground()
    }

    @available(iOS 17.0, *)
    private func smallIncrementChip(amount: Int, label: String) -> some View {
        Button(intent: AddDraftExpenseIntent(amount: amount)) {
            Text(label)
                .font(.system(size: 9, weight: .bold, design: .monospaced))
                .foregroundColor(.kaasuInk)
                .frame(maxWidth: .infinity)
                .padding(.vertical, 5)
                .background(Color.kaasuSurface)
                .overlay(
                    Rectangle().stroke(Color.kaasuBorder, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
    }

    @available(iOS 17.0, *)
    private func mediumIncrementTile(amount: Int, label: String) -> some View {
        Button(intent: AddDraftExpenseIntent(amount: amount)) {
            Text(label)
                .font(.system(size: 11, weight: .bold, design: .monospaced))
                .foregroundColor(.kaasuInk)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color.kaasuSurface)
                .overlay(
                    Rectangle().stroke(Color.kaasuBorder, lineWidth: 1)
                )
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Container Backgrounds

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

// MARK: - Widget Configurations & Bundle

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

struct KaasuQuickExpenseWidget: Widget {
    let kind: String = "KaasuQuickExpenseWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: KaasuQuickProvider()) { entry in
            KaasuQuickExpenseWidgetView(entry: entry)
        }
        .configurationDisplayName("Quick Expense")
        .description("Log a new expense directly from your Home Screen or open prefilled entry.")
        .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular])
    }
}

@main
struct KaasuWidgetBundle: WidgetBundle {
    var body: some Widget {
        KaasuVaultWidget()
        KaasuQuickExpenseWidget()
    }
}
