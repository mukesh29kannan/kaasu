package __KOTLIN_PACKAGE__.widget

import android.net.Uri
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import org.json.JSONArray
import java.util.UUID

class KaasuSmsModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "KaasuSmsBridge"

    @ReactMethod
    fun setEnabled(enabled: Boolean) {
        KaasuSmsStore.setEnabled(reactApplicationContext, enabled)
    }

    @ReactMethod
    fun isEnabled(promise: Promise) {
        promise.resolve(KaasuSmsStore.isEnabled(reactApplicationContext))
    }

    @ReactMethod
    fun setAccounts(json: String) {
        KaasuSmsStore.saveAccounts(reactApplicationContext, json)
    }

    @ReactMethod
    fun getPendingAlerts(promise: Promise) {
        val alerts = KaasuSmsStore.loadPendingAlerts(reactApplicationContext)
        val arr = JSONArray()
        for (a in alerts) arr.put(a.toJson())
        promise.resolve(arr.toString())
    }

    @ReactMethod
    fun dismissAlert(id: String) {
        KaasuSmsStore.dismissAlert(reactApplicationContext, id)
    }

    @ReactMethod
    fun clearPendingAlerts() {
        KaasuSmsStore.clearAlerts(reactApplicationContext)
    }

    @ReactMethod
    fun syncLendingReminders(json: String) {
        KaasuReminderScheduler.syncAndSchedule(reactApplicationContext, json)
    }

    @ReactMethod
    fun scanRecentSms(limit: Int, promise: Promise) {
        val ctx = reactApplicationContext
        val maxRead = limit.coerceIn(10, 120)
        try {
            val uri = Uri.parse("content://sms/inbox")
            val projection = arrayOf("address", "body", "date")
            val arr = JSONArray()
            var count = 0

            ctx.contentResolver.query(uri, projection, null, null, "date DESC")?.use { cursor ->
                val addrIdx = cursor.getColumnIndex("address")
                val bodyIdx = cursor.getColumnIndex("body")
                val dateIdx = cursor.getColumnIndex("date")

                while (cursor.moveToNext() && count < maxRead) {
                    count++
                    val sender = if (addrIdx >= 0) cursor.getString(addrIdx) ?: "SMS" else "SMS"
                    val body = if (bodyIdx >= 0) cursor.getString(bodyIdx) ?: "" else ""
                    val dateMs = if (dateIdx >= 0) cursor.getLong(dateIdx) else System.currentTimeMillis()
                    val parsed = KaasuSmsParser.parse(body, sender) ?: continue
                    val matched = KaasuSmsStore.matchAccount(ctx, parsed)
                    val alert = PendingSmsAlert(
                        id = "scan-${dateMs}-${UUID.randomUUID().toString().take(8)}",
                        type = parsed.type,
                        amountRupees = parsed.amountRupees,
                        description = parsed.description,
                        notes = parsed.notes,
                        bankName = parsed.bankName,
                        last4 = parsed.last4,
                        matchedAccountId = matched?.id,
                        matchedAccountName = matched?.name,
                        sender = sender,
                        receivedAtMs = dateMs
                    )
                    arr.put(alert.toJson())
                }
            }
            promise.resolve(arr.toString())
        } catch (err: Exception) {
            promise.reject("SMS_SCAN_ERROR", err.message ?: "Unable to read SMS inbox", err)
        }
    }
}
