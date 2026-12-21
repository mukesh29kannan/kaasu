package __KOTLIN_PACKAGE__.widget

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import __KOTLIN_PACKAGE__.R

class KaasuReminderReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_CHECK_TEN_DAY_REMINDERS && intent.action != Intent.ACTION_BOOT_COMPLETED) {
            return
        }
        KaasuReminderScheduler.checkAndNotifyDue(context)
    }

    companion object {
        const val ACTION_CHECK_TEN_DAY_REMINDERS = "__RAW_PACKAGE__.widget.ACTION_CHECK_TEN_DAY_REMINDERS"
        const val CHANNEL_ID = "kaasu_ten_day_reminders"
    }
}

object KaasuReminderScheduler {
    private const val PREFS_NAME = "kaasu_lending_reminders_prefs"
    private const val KEY_ITEMS = "unpaid_lending_items_json"
    private const val TEN_DAYS_MS = 10L * 24L * 60L * 60L * 1000L
    private const val ALARM_REQ_CODE = 4201

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun syncAndSchedule(context: Context, json: String) {
        prefs(context).edit().putString(KEY_ITEMS, json).apply()
        scheduleNextAlarm(context, json)
    }

    fun checkAndNotifyDue(context: Context) {
        val raw = prefs(context).getString(KEY_ITEMS, null) ?: return
        val nowMs = System.currentTimeMillis()
        try {
            val arr = JSONArray(raw)
            val updated = JSONArray()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val personId = obj.optString("personId", "").trim()
                val personName = obj.optString("personName", "Person").trim()
                val totalPaise = obj.optLong("totalRemainingPaise", 0L)
                val oldestDateMs = obj.optLong("oldestDateMs", 0L)
                val lastRemindedMs = obj.optLong("lastRemindedMs", 0L)

                if (personId.isEmpty() || totalPaise <= 0L || oldestDateMs <= 0L) continue

                val anchorMs = maxOf(oldestDateMs, lastRemindedMs)
                if (nowMs - anchorMs >= TEN_DAYS_MS) {
                    val daysUnpaid = ((nowMs - oldestDateMs) / (24L * 60L * 60L * 1000L)).toInt()
                    postTenDayNotification(context, personId, personName, totalPaise, daysUnpaid)
                    obj.put("lastRemindedMs", nowMs)
                }
                updated.put(obj)
            }
            val nextJson = updated.toString()
            prefs(context).edit().putString(KEY_ITEMS, nextJson).apply()
            scheduleNextAlarm(context, nextJson)
        } catch (_: Exception) {
            // Non-blocking
        }
    }

    private fun scheduleNextAlarm(context: Context, json: String) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val intent = Intent(context, KaasuReminderReceiver::class.java).apply {
            action = KaasuReminderReceiver.ACTION_CHECK_TEN_DAY_REMINDERS
        }
        val pi = PendingIntent.getBroadcast(
            context,
            ALARM_REQ_CODE,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        var earliestDueMs = Long.MAX_VALUE
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val totalPaise = obj.optLong("totalRemainingPaise", 0L)
                val oldestDateMs = obj.optLong("oldestDateMs", 0L)
                val lastRemindedMs = obj.optLong("lastRemindedMs", 0L)
                if (totalPaise <= 0L || oldestDateMs <= 0L) continue
                val nextTrigger = maxOf(oldestDateMs, lastRemindedMs) + TEN_DAYS_MS
                if (nextTrigger < earliestDueMs) {
                    earliestDueMs = nextTrigger
                }
            }
        } catch (_: Exception) {
            return
        }

        if (earliestDueMs == Long.MAX_VALUE) {
            alarmManager.cancel(pi)
            return
        }

        val triggerAt = maxOf(System.currentTimeMillis() + 60_000L, earliestDueMs)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        } else {
            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pi)
        }
    }

    private fun postTenDayNotification(
        context: Context,
        personId: String,
        personName: String,
        totalPaise: Long,
        daysUnpaid: Int
    ) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                KaasuReminderReceiver.CHANNEL_ID,
                "10-Day Payment Follow-Ups",
                NotificationManager.IMPORTANCE_DEFAULT
            ).apply {
                description = "Reminds you every 10 days to follow up on unpaid receivables."
            }
            manager.createNotificationChannel(channel)
        }

        val deepLink = Uri.Builder()
            .scheme("kaasu")
            .authority("remind-person")
            .appendQueryParameter("personId", personId)
            .build()

        val openIntent = Intent(Intent.ACTION_VIEW, deepLink).apply {
            setPackage(context.packageName)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }

        val notifId = ("ten-day-$personId").hashCode()
        val pendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val amountStr = KaasuFormatter.formatINRPaise(totalPaise, showDecimals = false)
        val title = "Follow-up: $personName · $amountStr"
        val body = "Unpaid for $daysUnpaid days — tap to send a friendly reminder."

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, KaasuReminderReceiver.CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }

        val notification = builder
            .setSmallIcon(R.drawable.ic_kaasu_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        try {
            manager.notify(notifId, notification)
        } catch (_: SecurityException) {
            // Notification permission not granted
        }
    }
}
