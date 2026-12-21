package __KOTLIN_PACKAGE__.widget

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

data class ParsedSmsTx(
    val type: String, // "expense" or "income"
    val amountRupees: String,
    val bankName: String?,
    val last4: String?,
    val merchant: String?,
    val description: String,
    val notes: String,
    val rawText: String
)

data class SyncedSmsAccount(
    val id: String,
    val name: String,
    val institution: String?,
    val last4: String?,
    val type: String
)

data class PendingSmsAlert(
    val id: String,
    val type: String,
    val amountRupees: String,
    val description: String,
    val notes: String,
    val bankName: String?,
    val last4: String?,
    val matchedAccountId: String?,
    val matchedAccountName: String?,
    val sender: String,
    val receivedAtMs: Long
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("id", id)
        put("type", type)
        put("amountRupees", amountRupees)
        put("description", description)
        put("notes", notes)
        if (bankName != null) put("bankName", bankName)
        if (last4 != null) put("last4", last4)
        if (matchedAccountId != null) put("matchedAccountId", matchedAccountId)
        if (matchedAccountName != null) put("matchedAccountName", matchedAccountName)
        put("sender", sender)
        put("receivedAtMs", receivedAtMs)
    }

    companion object {
        fun fromJson(obj: JSONObject): PendingSmsAlert? {
            val id = obj.optString("id", "").trim()
            val amount = obj.optString("amountRupees", "").trim()
            if (id.isEmpty() || amount.isEmpty()) return null
            return PendingSmsAlert(
                id = id,
                type = obj.optString("type", "expense"),
                amountRupees = amount,
                description = obj.optString("description", "SMS Entry"),
                notes = obj.optString("notes", ""),
                bankName = obj.optString("bankName", "").ifBlank { null },
                last4 = obj.optString("last4", "").ifBlank { null },
                matchedAccountId = obj.optString("matchedAccountId", "").ifBlank { null },
                matchedAccountName = obj.optString("matchedAccountName", "").ifBlank { null },
                sender = obj.optString("sender", ""),
                receivedAtMs = obj.optLong("receivedAtMs", 0L)
            )
        }
    }
}

object KaasuSmsParser {
    private val IGNORE_PATTERNS = listOf(
        Regex("\\botp\\b", RegexOption.IGNORE_CASE),
        Regex("one[\\s-]?time[\\s-]?password", RegexOption.IGNORE_CASE),
        Regex("verification\\s*code", RegexOption.IGNORE_CASE),
        Regex("\\bcvv\\b", RegexOption.IGNORE_CASE),
        Regex("do\\s+not\\s+share", RegexOption.IGNORE_CASE),
        Regex("\\bdeclined\\b", RegexOption.IGNORE_CASE),
        Regex("\\bfailed\\b", RegexOption.IGNORE_CASE),
        Regex("unsuccessful", RegexOption.IGNORE_CASE),
        Regex("insufficient\\s+(?:funds|balance)", RegexOption.IGNORE_CASE),
        Regex("collect\\s+request", RegexOption.IGNORE_CASE),
        Regex("has\\s+requested\\s+(?:money|rs|₹|inr)", RegexOption.IGNORE_CASE),
        Regex("will\\s+be\\s+debited", RegexOption.IGNORE_CASE),
        Regex("auto[\\s-]?debit\\s+reminder", RegexOption.IGNORE_CASE),
        Regex("statement\\s+(?:is\\s+)?generated", RegexOption.IGNORE_CASE),
        Regex("pre[\\s-]?approved", RegexOption.IGNORE_CASE),
        Regex("minimum\\s+(?:amount\\s+)?due", RegexOption.IGNORE_CASE)
    )

    private val BANK_PATTERNS = listOf(
        Regex("\\bhdfc\\b", RegexOption.IGNORE_CASE) to "HDFC",
        Regex("\\bsbi\\b|state\\s+bank", RegexOption.IGNORE_CASE) to "SBI",
        Regex("\\bicici\\b", RegexOption.IGNORE_CASE) to "ICICI",
        Regex("\\baxis\\b", RegexOption.IGNORE_CASE) to "Axis",
        Regex("\\bkotak\\b", RegexOption.IGNORE_CASE) to "Kotak",
        Regex("\\bidfc\\b", RegexOption.IGNORE_CASE) to "IDFC First",
        Regex("\\bindusind\\b", RegexOption.IGNORE_CASE) to "IndusInd",
        Regex("\\bfederal\\b", RegexOption.IGNORE_CASE) to "Federal",
        Regex("\\byes\\s*bank\\b|\\byesbnk\\b", RegexOption.IGNORE_CASE) to "Yes Bank",
        Regex("\\bcanara\\b", RegexOption.IGNORE_CASE) to "Canara",
        Regex("\\bpnb\\b|punjab\\s+national", RegexOption.IGNORE_CASE) to "PNB",
        Regex("\\bbob\\b|bank\\s+of\\s+baroda", RegexOption.IGNORE_CASE) to "Bank of Baroda",
        Regex("union\\s+bank", RegexOption.IGNORE_CASE) to "Union Bank",
        Regex("\\brbl\\b", RegexOption.IGNORE_CASE) to "RBL",
        Regex("\\bhsbc\\b", RegexOption.IGNORE_CASE) to "HSBC",
        Regex("\\bamex\\b|american\\s+express", RegexOption.IGNORE_CASE) to "Amex",
        Regex("one\\s*card", RegexOption.IGNORE_CASE) to "OneCard",
        Regex("\\bjupiter\\b", RegexOption.IGNORE_CASE) to "Jupiter",
        Regex("\\bpaytm\\b", RegexOption.IGNORE_CASE) to "Paytm",
        Regex("\\bphonepe\\b", RegexOption.IGNORE_CASE) to "PhonePe",
        Regex("\\bgpay\\b|google\\s*pay", RegexOption.IGNORE_CASE) to "GPay",
        Regex("amazon\\s*pay", RegexOption.IGNORE_CASE) to "Amazon Pay"
    )

    private val AMOUNT_REGEX = Regex("(?:₹|rs\\.?|inr)\\s*([0-9][0-9,]*(?:\\.[0-9]{1,2})?)", RegexOption.IGNORE_CASE)
    private val DEBIT_REGEX = Regex("\\b(debited|spent|paid|withdrawn|sent|deducted|purchase|purchased|charged|dr\\.?)\\b", RegexOption.IGNORE_CASE)
    private val CREDIT_REGEX = Regex("\\b(credited|received|deposited|refund|refunded|cashback|cr\\.?)\\b", RegexOption.IGNORE_CASE)
    private val LAST4_EXPLICIT = Regex("(?:a/c|acct?|account|card|ending|no\\.?)\\s*(?:no\\.?\\s*)?(?:ending\\s*(?:with|in)?\\s*)?(?:[xX*•-]{1,8})?(\\d{4})\\b", RegexOption.IGNORE_CASE)
    private val LAST4_MASKED = Regex("(?:[xX*•]{2,})(\\d{4})\\b")
    private val STOP_TAIL = Regex("\\s+(?:on|at|ref|utr|upi|bal|avl|avbl|avail|if\\s+not|not\\s+you|call|sms|via|from|to)\\b.*$", RegexOption.IGNORE_CASE)
    private val GENERIC_MERCHANT = Regex("^(?:a/c|acct|account|your|bank|card|upi|inr|rs)$", RegexOption.IGNORE_CASE)

    private val EXPENSE_MERCHANT_REGEXES = listOf(
        Regex("\\bat\\s+([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})", RegexOption.IGNORE_CASE),
        Regex("\\b(?:to|towards)\\s+(?:vpa\\s+)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})", RegexOption.IGNORE_CASE),
        Regex("\\binfo[:\\s]+(?:upi/[^/]*/)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})", RegexOption.IGNORE_CASE)
    )

    private val INCOME_MERCHANT_REGEXES = listOf(
        Regex("\\bfrom\\s+(?:vpa\\s+)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})", RegexOption.IGNORE_CASE),
        Regex("\\bby\\s+(?:vpa\\s+)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})", RegexOption.IGNORE_CASE),
        Regex("\\binfo[:\\s]+(?:upi/[^/]*/)?([A-Za-z0-9][A-Za-z0-9 &._@/-]{1,50})", RegexOption.IGNORE_CASE)
    )

    fun parse(rawText: String, sender: String? = null): ParsedSmsTx? {
        val normalized = rawText.replace(Regex("\\s+"), " ").trim()
        if (normalized.length < 10) return null

        for (ignore in IGNORE_PATTERNS) {
            if (ignore.containsMatchIn(normalized)) return null
        }

        val amountMatch = AMOUNT_REGEX.find(normalized) ?: return null
        val numericStr = amountMatch.groupValues[1].replace(",", "")
        val numericVal = numericStr.toDoubleOrNull() ?: return null
        if (numericVal <= 0.0 || numericVal > 100_000_000.0) return null

        val debitMatch = DEBIT_REGEX.find(normalized)
        val creditMatch = CREDIT_REGEX.find(normalized)
        if (debitMatch == null && creditMatch == null) return null

        val type = when {
            debitMatch != null && creditMatch == null -> "expense"
            creditMatch != null && debitMatch == null -> "income"
            else -> if ((debitMatch?.range?.first ?: Int.MAX_VALUE) <= (creditMatch?.range?.first ?: Int.MAX_VALUE)) "expense" else "income"
        }

        val combined = "${sender.orEmpty()} $normalized"
        val bankName = BANK_PATTERNS.firstOrNull { it.first.containsMatchIn(combined) }?.second
        val last4 = LAST4_EXPLICIT.find(normalized)?.groupValues?.getOrNull(1)
            ?: LAST4_MASKED.find(normalized)?.groupValues?.getOrNull(1)

        val merchant = detectMerchant(normalized, type)
        val amountRupees = if (numericStr.contains(".")) {
            String.format(Locale.US, "%.2f", numericVal).removeSuffix(".00")
        } else {
            numericVal.toLong().toString()
        }

        val description = merchant ?: if (type == "expense") {
            if (bankName != null) "$bankName Debit" else "SMS Expense"
        } else {
            if (bankName != null) "$bankName Credit" else "SMS Income"
        }

        val snippet = if (normalized.length > 160) "${normalized.take(157)}..." else normalized
        val senderTag = if (!sender.isNullOrBlank()) " ($sender)" else ""
        val notes = "SMS$senderTag: $snippet"

        return ParsedSmsTx(
            type = type,
            amountRupees = amountRupees,
            bankName = bankName,
            last4 = last4,
            merchant = merchant,
            description = description,
            notes = notes,
            rawText = normalized
        )
    }

    private fun detectMerchant(text: String, type: String): String? {
        val list = if (type == "expense") EXPENSE_MERCHANT_REGEXES else INCOME_MERCHANT_REGEXES
        for (regex in list) {
            val raw = regex.find(text)?.groupValues?.getOrNull(1) ?: continue
            val cleaned = raw
                .replace(STOP_TAIL, "")
                .trimEnd('.', ',', ';', ':', '-')
                .replace(Regex("\\s+"), " ")
                .trim()
            if (cleaned.length >= 2 && !cleaned.all { it.isDigit() } && !GENERIC_MERCHANT.matches(cleaned)) {
                return cleaned.take(60)
            }
        }
        return null
    }
}

object KaasuSmsStore {
    private const val PREFS_NAME = "kaasu_sms_prefs"
    private const val KEY_ENABLED = "sms_auto_detect_enabled"
    private const val KEY_ACCOUNTS = "sms_synced_accounts"
    private const val KEY_ALERTS = "sms_pending_alerts"
    private const val MAX_ALERTS = 20

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun setEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)

    fun saveAccounts(context: Context, json: String) {
        prefs(context).edit().putString(KEY_ACCOUNTS, json).apply()
    }

    fun loadAccounts(context: Context): List<SyncedSmsAccount> {
        val raw = prefs(context).getString(KEY_ACCOUNTS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            val result = mutableListOf<SyncedSmsAccount>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val id = obj.optString("id", "").trim()
                val name = obj.optString("name", "").trim()
                if (id.isNotEmpty() && name.isNotEmpty()) {
                    result.add(
                        SyncedSmsAccount(
                            id = id,
                            name = name,
                            institution = obj.optString("institution", "").ifBlank { null },
                            last4 = obj.optString("last4", "").ifBlank { null },
                            type = obj.optString("type", "bank")
                        )
                    )
                }
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun matchAccount(context: Context, parsed: ParsedSmsTx): SyncedSmsAccount? {
        val accounts = loadAccounts(context)
        if (accounts.isEmpty()) return null
        if (!parsed.last4.isNullOrBlank()) {
            val byLast4 = accounts.firstOrNull { it.last4?.trim() == parsed.last4 }
            if (byLast4 != null) return byLast4
        }
        if (!parsed.bankName.isNullOrBlank()) {
            val needle = parsed.bankName.lowercase(Locale.US)
            val byBank = accounts.firstOrNull {
                it.institution?.lowercase(Locale.US)?.contains(needle) == true ||
                    it.name.lowercase(Locale.US).contains(needle)
            }
            if (byBank != null) return byBank
        }
        return null
    }

    fun loadPendingAlerts(context: Context): List<PendingSmsAlert> {
        val raw = prefs(context).getString(KEY_ALERTS, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            val result = mutableListOf<PendingSmsAlert>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                PendingSmsAlert.fromJson(obj)?.let { result.add(it) }
            }
            result
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun savePendingAlerts(context: Context, alerts: List<PendingSmsAlert>) {
        val arr = JSONArray()
        for (a in alerts.take(MAX_ALERTS)) {
            arr.put(a.toJson())
        }
        prefs(context).edit().putString(KEY_ALERTS, arr.toString()).apply()
    }

    fun addPendingAlert(
        context: Context,
        parsed: ParsedSmsTx,
        matched: SyncedSmsAccount?,
        sender: String,
        receivedAtMs: Long = System.currentTimeMillis()
    ): PendingSmsAlert {
        val current = loadPendingAlerts(context)
        // Deduplicate rapid duplicates within 60 seconds
        val dup = current.firstOrNull {
            it.amountRupees == parsed.amountRupees &&
                it.type == parsed.type &&
                it.sender == sender &&
                kotlin.math.abs(receivedAtMs - it.receivedAtMs) < 60_000L
        }
        if (dup != null) return dup

        val created = PendingSmsAlert(
            id = UUID.randomUUID().toString(),
            type = parsed.type,
            amountRupees = parsed.amountRupees,
            description = parsed.description,
            notes = parsed.notes,
            bankName = parsed.bankName,
            last4 = parsed.last4,
            matchedAccountId = matched?.id,
            matchedAccountName = matched?.name,
            sender = sender,
            receivedAtMs = receivedAtMs
        )
        savePendingAlerts(context, listOf(created) + current)
        return created
    }

    fun dismissAlert(context: Context, id: String) {
        val next = loadPendingAlerts(context).filterNot { it.id == id }
        savePendingAlerts(context, next)
    }

    fun clearAlerts(context: Context) {
        prefs(context).edit().remove(KEY_ALERTS).apply()
    }
}
