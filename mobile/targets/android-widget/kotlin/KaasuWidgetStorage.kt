package __KOTLIN_PACKAGE__.widget

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.security.KeyStore
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import kotlin.math.abs

data class KaasuSnapshot(
    val balanceText: String,
    val tier: String,
    val incomeText: String,
    val spentText: String,
    val cardDueText: String,
    val hasCardDue: Boolean,
    val updatedAt: String,
    val isSignedIn: Boolean,
    val updatedAtEpochMs: Long = 0L
) {
    fun toJson(): String {
        val obj = JSONObject()
        obj.put("balanceText", balanceText)
        obj.put("tier", tier)
        obj.put("incomeText", incomeText)
        obj.put("spentText", spentText)
        obj.put("cardDueText", cardDueText)
        obj.put("hasCardDue", hasCardDue)
        obj.put("updatedAt", updatedAt)
        obj.put("isSignedIn", isSignedIn)
        obj.put("updatedAtEpochMs", updatedAtEpochMs)
        return obj.toString()
    }

    companion object {
        val EMPTY = KaasuSnapshot(
            balanceText = "—",
            tier = "KAASU VAULT",
            incomeText = "₹0",
            spentText = "₹0",
            cardDueText = "ALL CLEAR",
            hasCardDue = false,
            updatedAt = "OPEN APP",
            isSignedIn = false,
            updatedAtEpochMs = 0L
        )

        fun fromJson(raw: String?): KaasuSnapshot? {
            if (raw.isNullOrBlank()) return null
            return try {
                val obj = JSONObject(raw)
                KaasuSnapshot(
                    balanceText = obj.optString("balanceText", "—"),
                    tier = obj.optString("tier", "KAASU VAULT"),
                    incomeText = obj.optString("incomeText", "₹0"),
                    spentText = obj.optString("spentText", "₹0"),
                    cardDueText = obj.optString("cardDueText", "ALL CLEAR"),
                    hasCardDue = obj.optBoolean("hasCardDue", false),
                    updatedAt = obj.optString("updatedAt", "OPEN APP"),
                    isSignedIn = obj.optBoolean("isSignedIn", false),
                    updatedAtEpochMs = obj.optLong("updatedAtEpochMs", 0L)
                )
            } catch (_: Exception) {
                null
            }
        }
    }
}

data class KaasuQuickCategory(
    val id: String,
    val name: String
)

data class KaasuQuickConfig(
    val apiBaseUrl: String,
    val defaultAccountId: String,
    val defaultAccountName: String,
    val categories: List<KaasuQuickCategory>,
    val isSignedIn: Boolean,
    val updatedAtEpochMs: Long = 0L
) {
    companion object {
        val EMPTY = KaasuQuickConfig(
            apiBaseUrl = "https://kaasu-one-beta.vercel.app",
            defaultAccountId = "",
            defaultAccountName = "",
            categories = emptyList(),
            isSignedIn = false,
            updatedAtEpochMs = 0L
        )

        fun fromJson(raw: String?): KaasuQuickConfig? {
            if (raw.isNullOrBlank()) return null
            return try {
                val obj = JSONObject(raw)
                val cats = mutableListOf<KaasuQuickCategory>()
                val arr: JSONArray? = obj.optJSONArray("categories")
                if (arr != null) {
                    for (i in 0 until arr.length()) {
                        val item = arr.optJSONObject(i) ?: continue
                        val id = item.optString("id", "").trim()
                        val name = item.optString("name", "").trim()
                        if (id.isNotEmpty() && name.isNotEmpty()) {
                            cats.add(KaasuQuickCategory(id, name))
                        }
                    }
                }
                KaasuQuickConfig(
                    apiBaseUrl = obj.optString("apiBaseUrl", "https://kaasu-one-beta.vercel.app"),
                    defaultAccountId = obj.optString("defaultAccountId", ""),
                    defaultAccountName = obj.optString("defaultAccountName", ""),
                    categories = cats,
                    isSignedIn = obj.optBoolean("isSignedIn", false),
                    updatedAtEpochMs = obj.optLong("updatedAtEpochMs", 0L)
                )
            } catch (_: Exception) {
                null
            }
        }
    }
}

data class KaasuQuickDraft(
    val amountRupees: Int = 0,
    val categoryIndex: Int = 0,
    val statusMessage: String? = null,
    val statusIsError: Boolean = false,
    val statusEpochSeconds: Long = 0L,
    val draftUpdatedEpochMs: Long = 0L
)

object KaasuFormatter {
    fun formatINR(rupees: Long): String {
        val negative = rupees < 0
        val digits = abs(rupees).toString()
        val grouped = if (digits.length <= 3) {
            digits
        } else {
            val last3 = digits.takeLast(3)
            val rest = digits.dropLast(3)
            val parts = mutableListOf<String>()
            var end = rest.length
            while (end > 0) {
                val start = maxOf(0, end - 2)
                parts.add(0, rest.substring(start, end))
                end = start
            }
            parts.add(last3)
            parts.joinToString(",")
        }
        return "${if (negative) "-" else ""}₹$grouped"
    }

    fun formatINRPaise(paise: Long, showDecimals: Boolean): String {
        val negative = paise < 0
        val absPaise = abs(paise)
        val whole = absPaise / 100L
        val frac = absPaise % 100L
        val base = formatINR(if (negative) -whole else whole)
        if (!showDecimals) return base
        val fracStr = if (frac < 10) "0$frac" else "$frac"
        return "$base.$fracStr"
    }

    fun istTodayISO(): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("Asia/Kolkata")
        return fmt.format(Date())
    }

    fun istTimeHHMM(): String {
        val fmt = SimpleDateFormat("HH:mm", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("Asia/Kolkata")
        return fmt.format(Date())
    }

    fun vaultTier(balancePaise: Long): String {
        val rupees = balancePaise / 100.0
        return when {
            rupees < 0 -> "TIER 00 · OVERDRAWN"
            rupees < 10_000 -> "TIER 01 · LEAN"
            rupees < 100_000 -> "TIER 02 · BUILDING"
            rupees < 500_000 -> "TIER 03 · STEADY"
            rupees < 2_500_000 -> "TIER 04 · FORTIFIED"
            else -> "TIER 05 · SOVEREIGN"
        }
    }
}

object KaasuWidgetStorage {
    private const val PREFS_NAME = "kaasu_widget_prefs"
    private const val KEY_SNAPSHOT = "kaasu_widget_snapshot"
    private const val KEY_LIVE_SNAPSHOT = "kaasu_widget_live_snapshot"
    private const val KEY_QUICK_CONFIG = "kaasu_widget_quick_config"
    private const val KEY_TOKEN_CIPHERTEXT = "kaasu_widget_token_ct"
    private const val KEY_TOKEN_IV = "kaasu_widget_token_iv"

    private const val KEY_DRAFT_AMOUNT = "kaasu_draft_amount"
    private const val KEY_DRAFT_CAT_INDEX = "kaasu_draft_cat_index"
    private const val KEY_DRAFT_STATUS_MSG = "kaasu_draft_status_msg"
    private const val KEY_DRAFT_STATUS_ERR = "kaasu_draft_status_err"
    private const val KEY_DRAFT_STATUS_TS = "kaasu_draft_status_ts"
    private const val KEY_DRAFT_UPDATED_MS = "kaasu_draft_updated_ms"

    private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
    private const val KEY_ALIAS = "kaasu_widget_token_aes_key"
    private const val MAX_DRAFT_RUPEES = 9_999_999

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveAppSnapshot(context: Context, json: String) {
        val parsed = KaasuSnapshot.fromJson(json)
        val editor = prefs(context).edit().putString(KEY_SNAPSHOT, json)
        if (parsed != null && !parsed.isSignedIn) {
            editor.remove(KEY_LIVE_SNAPSHOT)
        }
        editor.apply()
    }

    fun saveLiveSnapshotOverride(context: Context, snapshot: KaasuSnapshot) {
        prefs(context).edit().putString(KEY_LIVE_SNAPSHOT, snapshot.toJson()).apply()
    }

    fun loadSnapshot(context: Context): KaasuSnapshot {
        val p = prefs(context)
        val appSnap = KaasuSnapshot.fromJson(p.getString(KEY_SNAPSHOT, null)) ?: KaasuSnapshot.EMPTY
        if (!appSnap.isSignedIn) {
            return appSnap
        }
        val liveSnap = KaasuSnapshot.fromJson(p.getString(KEY_LIVE_SNAPSHOT, null))
        if (liveSnap != null && liveSnap.isSignedIn && liveSnap.updatedAtEpochMs > appSnap.updatedAtEpochMs) {
            return liveSnap
        }
        return appSnap
    }

    fun saveQuickConfig(context: Context, json: String) {
        val parsed = KaasuQuickConfig.fromJson(json)
        val p = prefs(context)
        val editor = p.edit().putString(KEY_QUICK_CONFIG, json)
        // Clear any stale draft if main app synced newer data after draft was started
        if (parsed != null) {
            val draftMs = p.getLong(KEY_DRAFT_UPDATED_MS, 0L)
            if (!parsed.isSignedIn || (draftMs > 0L && parsed.updatedAtEpochMs > draftMs)) {
                editor.putInt(KEY_DRAFT_AMOUNT, 0)
                editor.putLong(KEY_DRAFT_UPDATED_MS, 0L)
            }
        }
        editor.apply()
    }

    fun loadQuickConfig(context: Context): KaasuQuickConfig {
        return KaasuQuickConfig.fromJson(prefs(context).getString(KEY_QUICK_CONFIG, null))
            ?: KaasuQuickConfig.EMPTY
    }

    // --- Android Keystore AES-256-GCM Encrypted Token Storage ---

    private fun getOrCreateAesKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        val existing = keyStore.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing

        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    fun saveAuthToken(context: Context, token: String?) {
        val p = prefs(context)
        if (token.isNullOrBlank()) {
            p.edit()
                .remove(KEY_TOKEN_CIPHERTEXT)
                .remove(KEY_TOKEN_IV)
                .apply()
            return
        }
        try {
            val secretKey = getOrCreateAesKey()
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, secretKey)
            val iv = cipher.iv
            val encrypted = cipher.doFinal(token.trim().toByteArray(Charsets.UTF_8))
            p.edit()
                .putString(KEY_TOKEN_CIPHERTEXT, Base64.encodeToString(encrypted, Base64.NO_WRAP))
                .putString(KEY_TOKEN_IV, Base64.encodeToString(iv, Base64.NO_WRAP))
                .apply()
        } catch (_: Exception) {
            // Do not persist plaintext token if Keystore fails
        }
    }

    fun loadAuthToken(context: Context): String? {
        val p = prefs(context)
        val ctB64 = p.getString(KEY_TOKEN_CIPHERTEXT, null) ?: return null
        val ivB64 = p.getString(KEY_TOKEN_IV, null) ?: return null
        return try {
            val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
            keyStore.load(null)
            val secretKey = keyStore.getKey(KEY_ALIAS, null) as? SecretKey ?: return null
            val iv = Base64.decode(ivB64, Base64.NO_WRAP)
            val ct = Base64.decode(ctB64, Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(128, iv))
            val plain = String(cipher.doFinal(ct), Charsets.UTF_8).trim()
            plain.ifEmpty { null }
        } catch (_: Exception) {
            null
        }
    }

    // --- Interactive Quick Expense Draft State ---

    fun loadDraft(context: Context): KaasuQuickDraft {
        val p = prefs(context)
        val nowSec = System.currentTimeMillis() / 1000L
        val statusTs = p.getLong(KEY_DRAFT_STATUS_TS, 0L)
        val expired = statusTs > 0L && (nowSec - statusTs) > 120L
        return KaasuQuickDraft(
            amountRupees = p.getInt(KEY_DRAFT_AMOUNT, 0),
            categoryIndex = p.getInt(KEY_DRAFT_CAT_INDEX, 0),
            statusMessage = if (expired) null else p.getString(KEY_DRAFT_STATUS_MSG, null),
            statusIsError = if (expired) false else p.getBoolean(KEY_DRAFT_STATUS_ERR, false),
            statusEpochSeconds = if (expired) 0L else statusTs,
            draftUpdatedEpochMs = p.getLong(KEY_DRAFT_UPDATED_MS, 0L)
        )
    }

    fun addDraftAmount(context: Context, delta: Int) {
        val p = prefs(context)
        val current = p.getInt(KEY_DRAFT_AMOUNT, 0)
        val next = (current + delta).coerceIn(0, MAX_DRAFT_RUPEES)
        p.edit()
            .putInt(KEY_DRAFT_AMOUNT, next)
            .putLong(KEY_DRAFT_UPDATED_MS, System.currentTimeMillis())
            .remove(KEY_DRAFT_STATUS_MSG)
            .putBoolean(KEY_DRAFT_STATUS_ERR, false)
            .putLong(KEY_DRAFT_STATUS_TS, 0L)
            .apply()
    }

    fun clearDraftAmount(context: Context) {
        prefs(context).edit()
            .putInt(KEY_DRAFT_AMOUNT, 0)
            .putLong(KEY_DRAFT_UPDATED_MS, 0L)
            .remove(KEY_DRAFT_STATUS_MSG)
            .putBoolean(KEY_DRAFT_STATUS_ERR, false)
            .putLong(KEY_DRAFT_STATUS_TS, 0L)
            .apply()
    }

    fun cycleCategory(context: Context, totalCategories: Int) {
        val p = prefs(context)
        val slots = maxOf(1, totalCategories + 1)
        val nextIdx = (p.getInt(KEY_DRAFT_CAT_INDEX, 0) + 1) % slots
        p.edit()
            .putInt(KEY_DRAFT_CAT_INDEX, nextIdx)
            .remove(KEY_DRAFT_STATUS_MSG)
            .putBoolean(KEY_DRAFT_STATUS_ERR, false)
            .putLong(KEY_DRAFT_STATUS_TS, 0L)
            .apply()
    }

    fun setDraftStatus(context: Context, message: String, isError: Boolean, resetAmount: Boolean = false) {
        val editor = prefs(context).edit()
            .putString(KEY_DRAFT_STATUS_MSG, message)
            .putBoolean(KEY_DRAFT_STATUS_ERR, isError)
            .putLong(KEY_DRAFT_STATUS_TS, System.currentTimeMillis() / 1000L)
        if (resetAmount) {
            editor.putInt(KEY_DRAFT_AMOUNT, 0)
            editor.putLong(KEY_DRAFT_UPDATED_MS, 0L)
        }
        editor.apply()
    }

    fun selectedCategory(draft: KaasuQuickDraft, config: KaasuQuickConfig): KaasuQuickCategory? {
        if (config.categories.isEmpty()) return null
        val slots = config.categories.size + 1
        val idx = ((draft.categoryIndex % slots) + slots) % slots
        return if (idx < config.categories.size) config.categories[idx] else null
    }
}
