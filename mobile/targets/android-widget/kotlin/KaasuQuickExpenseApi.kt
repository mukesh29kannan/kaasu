package __KOTLIN_PACKAGE__.widget

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import kotlin.math.abs

object KaasuQuickExpenseApi {
    data class InsertResult(val ok: Boolean, val message: String)

    fun insertExpense(
        context: Context,
        amountRupees: Int,
        category: KaasuQuickCategory?,
        config: KaasuQuickConfig,
        token: String
    ): InsertResult {
        val base = config.apiBaseUrl.trim().trimEnd('/')
        if (base.isEmpty() || config.defaultAccountId.isEmpty()) {
            return InsertResult(false, "SYNC IN APP")
        }

        val categoryLabel = category?.name?.trim().orEmpty()
        val descriptionText = if (categoryLabel.isEmpty()) "Quick Expense" else "$categoryLabel expense"

        val bodyJson = JSONObject().apply {
            put("type", "expense")
            put("amountRupees", amountRupees.toString())
            put("date", KaasuFormatter.istTodayISO())
            put("accountId", config.defaultAccountId)
            put("toAccountId", JSONObject.NULL)
            if (category != null) {
                put("categoryId", category.id)
            } else {
                put("categoryId", JSONObject.NULL)
            }
            put("description", descriptionText)
            put("notes", "Logged from Android Quick Expense widget")
        }.toString()

        var conn: HttpURLConnection? = null
        return try {
            val url = URL("$base/api/transactions")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12_000
                readTimeout = 15_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Idempotency-Key", "android-widget-${UUID.randomUUID()}")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(bodyJson)
                writer.flush()
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val responseText = stream?.use { input ->
                BufferedReader(InputStreamReader(input, Charsets.UTF_8)).readText()
            }.orEmpty()

            if (code == 401) {
                return InsertResult(false, "SIGN IN IN APP")
            }

            if (code !in 200..299) {
                val serverMsg = try {
                    JSONObject(responseText).optJSONObject("error")?.optString("message", "")
                } catch (_: Exception) {
                    null
                }
                val label = if (!serverMsg.isNullOrBlank()) {
                    serverMsg.take(24).uppercase()
                } else {
                    "ERROR $code"
                }
                return InsertResult(false, label)
            }

            refreshVaultSnapshot(context, base, token)

            val amountLabel = KaasuFormatter.formatINR(amountRupees.toLong())
            val suffix = if (categoryLabel.isEmpty()) "" else " · ${categoryLabel.uppercase()}"
            InsertResult(true, "SAVED $amountLabel$suffix")
        } catch (_: Exception) {
            InsertResult(false, "OFFLINE · RETRY")
        } finally {
            conn?.disconnect()
        }
    }

    private fun refreshVaultSnapshot(context: Context, base: String, token: String) {
        var conn: HttpURLConnection? = null
        try {
            val url = URL("$base/api/dashboard")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10_000
                readTimeout = 10_000
                setRequestProperty("Accept", "application/json")
                setRequestProperty("Authorization", "Bearer $token")
            }
            val code = conn.responseCode
            if (code !in 200..299) return
            val responseText = conn.inputStream.use { input ->
                BufferedReader(InputStreamReader(input, Charsets.UTF_8)).readText()
            }
            val root = JSONObject(responseText)
            val dash = root.optJSONObject("data") ?: return

            val totalAvailablePaise = dash.optLong("totalAvailableBalancePaise", 0L)
            val incomePaise = dash.optLong("currentMonthIncomePaise", 0L)
            val expensePaise = dash.optLong("currentMonthExpensePaise", 0L)
            val accountsArr = dash.optJSONArray("accounts")
            var cardDuePaise = 0L
            if (accountsArr != null) {
                for (i in 0 until accountsArr.length()) {
                    val acc = accountsArr.optJSONObject(i) ?: continue
                    val isArchived = acc.optBoolean("isArchived", false)
                    val type = acc.optString("type", "")
                    val bal = acc.optLong("currentBalancePaise", 0L)
                    if (!isArchived && type == "credit_card" && bal < 0L) {
                        cardDuePaise += abs(bal)
                    }
                }
            }

            val previous = KaasuWidgetStorage.loadSnapshot(context)
            val isMasked = previous.balanceText.contains("•")
            val showDecimals = previous.balanceText.contains(".")
            val stamp = "SYNCED ${KaasuFormatter.istTimeHHMM()}"
            val nowMs = System.currentTimeMillis()

            val updated = if (isMasked) {
                KaasuSnapshot(
                    balanceText = "₹••••••",
                    tier = "PRIVACY MODE",
                    incomeText = "₹••••",
                    spentText = "₹••••",
                    cardDueText = if (cardDuePaise > 0L) "BILL DUE" else "ALL CLEAR",
                    hasCardDue = cardDuePaise > 0L,
                    updatedAt = stamp,
                    isSignedIn = true,
                    updatedAtEpochMs = nowMs
                )
            } else {
                KaasuSnapshot(
                    balanceText = KaasuFormatter.formatINRPaise(totalAvailablePaise, showDecimals),
                    tier = KaasuFormatter.vaultTier(totalAvailablePaise),
                    incomeText = KaasuFormatter.formatINRPaise(incomePaise, false),
                    spentText = KaasuFormatter.formatINRPaise(expensePaise, false),
                    cardDueText = if (cardDuePaise > 0L) {
                        KaasuFormatter.formatINRPaise(cardDuePaise, false)
                    } else {
                        "ALL CLEAR"
                    },
                    hasCardDue = cardDuePaise > 0L,
                    updatedAt = stamp,
                    isSignedIn = true,
                    updatedAtEpochMs = nowMs
                )
            }
            KaasuWidgetStorage.saveLiveSnapshotOverride(context, updated)
        } catch (_: Exception) {
            // Non-blocking: expense is already saved on server
        } finally {
            conn?.disconnect()
        }
    }
}
