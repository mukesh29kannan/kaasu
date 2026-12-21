package __KOTLIN_PACKAGE__.widget

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Telephony
import __KOTLIN_PACKAGE__.R

class KaasuSmsReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!KaasuSmsStore.isEnabled(context)) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        // Reassemble multi-part SMS from the same sender
        val grouped = LinkedHashMap<String, StringBuilder>()
        for (msg in messages) {
            val sender = msg.displayOriginatingAddress ?: msg.originatingAddress ?: "SMS"
            val body = msg.messageBody ?: continue
            grouped.getOrPut(sender) { StringBuilder() }.append(body)
        }

        for ((sender, bodyBuilder) in grouped) {
            val fullBody = bodyBuilder.toString().trim()
            if (fullBody.isEmpty()) continue

            val parsed = KaasuSmsParser.parse(fullBody, sender) ?: continue
            val matched = KaasuSmsStore.matchAccount(context, parsed)
            val alert = KaasuSmsStore.addPendingAlert(
                context = context,
                parsed = parsed,
                matched = matched,
                sender = sender
            )
            postTransactionNotification(context, alert)
        }
    }

    private fun postTransactionNotification(context: Context, alert: PendingSmsAlert) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "SMS Transaction Alerts",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Instant prompts when a bank debit or credit SMS is detected."
            }
            manager.createNotificationChannel(channel)
        }

        val deepLinkBuilder = Uri.Builder()
            .scheme("kaasu")
            .authority("new-transaction")
            .appendQueryParameter("type", alert.type)
            .appendQueryParameter("amount", alert.amountRupees)
            .appendQueryParameter("description", alert.description)
            .appendQueryParameter("notes", alert.notes)
            .appendQueryParameter("smsAlertId", alert.id)

        if (!alert.matchedAccountId.isNullOrBlank()) {
            deepLinkBuilder.appendQueryParameter("accountId", alert.matchedAccountId)
        }

        val openIntent = Intent(Intent.ACTION_VIEW, deepLinkBuilder.build()).apply {
            setPackage(context.packageName)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }

        val notifId = alert.id.hashCode()
        val pendingIntent = PendingIntent.getActivity(
            context,
            notifId,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val verb = if (alert.type == "income") "Credited" else "Debited"
        val title = "$verb ₹${alert.amountRupees} · ${alert.description}"
        val bankLine = when {
            !alert.matchedAccountName.isNullOrBlank() ->
                "${alert.matchedAccountName} — Tap to pick category & save"
            !alert.bankName.isNullOrBlank() ->
                "${alert.bankName}${if (!alert.last4.isNullOrBlank()) " ••${alert.last4}" else ""} — Tap to pick account & save"
            else ->
                "Tap to pick bank, category & save in Kaasu"
        }

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(context, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(context)
        }

        val notification = builder
            .setSmallIcon(R.drawable.ic_kaasu_notification)
            .setContentTitle(title)
            .setContentText(bankLine)
            .setStyle(Notification.BigTextStyle().bigText(bankLine))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()

        try {
            manager.notify(notifId, notification)
        } catch (_: SecurityException) {
            // POST_NOTIFICATIONS not granted yet; alert is still stored in pending list
        }
    }

    companion object {
        const val CHANNEL_ID = "kaasu_sms_tx_alerts"
    }
}
