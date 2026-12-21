package __KOTLIN_PACKAGE__.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.widget.RemoteViews
import __KOTLIN_PACKAGE__.R

class KaasuVaultWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    companion object {
        private val COLOR_INCOME = Color.parseColor("#66BF94")
        private val COLOR_EXPENSE = Color.parseColor("#E86E78")
        private val COLOR_WARNING = Color.parseColor("#E3AF54")

        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, KaasuVaultWidgetProvider::class.java)
            )
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val snapshot = KaasuWidgetStorage.loadSnapshot(context)
            val views = RemoteViews(context.packageName, R.layout.widget_kaasu_vault)

            if (snapshot.isSignedIn) {
                views.setTextViewText(R.id.vault_balance, snapshot.balanceText)
                views.setTextViewText(R.id.vault_tier, snapshot.tier)
            } else {
                views.setTextViewText(R.id.vault_balance, "Sign in")
                views.setTextViewText(R.id.vault_tier, "OPEN APP TO SYNC")
            }

            views.setTextViewText(R.id.vault_updated_at, snapshot.updatedAt)
            views.setTextViewText(R.id.vault_inflow_value, snapshot.incomeText)
            views.setTextColor(R.id.vault_inflow_value, COLOR_INCOME)
            views.setTextViewText(R.id.vault_spent_value, snapshot.spentText)
            views.setTextColor(R.id.vault_spent_value, COLOR_EXPENSE)
            views.setTextViewText(R.id.vault_card_due_value, snapshot.cardDueText)
            views.setTextColor(
                R.id.vault_card_due_value,
                if (snapshot.hasCardDue) COLOR_WARNING else COLOR_INCOME
            )

            val openIntent = Intent(Intent.ACTION_VIEW, Uri.parse("kaasu://")).apply {
                setPackage(context.packageName)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                context,
                2001,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            views.setOnClickPendingIntent(R.id.vault_root, pendingIntent)

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
