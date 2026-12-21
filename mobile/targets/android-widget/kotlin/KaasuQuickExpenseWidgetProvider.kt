package __PACKAGE_NAME__.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import __PACKAGE_NAME__.R

class KaasuQuickExpenseWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_ADD_AMOUNT -> {
                val delta = intent.getIntExtra(EXTRA_AMOUNT, 0)
                if (delta > 0) {
                    KaasuWidgetStorage.addDraftAmount(context, delta)
                    updateAll(context)
                }
            }
            ACTION_CLEAR_DRAFT -> {
                KaasuWidgetStorage.clearDraftAmount(context)
                updateAll(context)
            }
            ACTION_CYCLE_CATEGORY -> {
                val config = KaasuWidgetStorage.loadQuickConfig(context)
                KaasuWidgetStorage.cycleCategory(context, config.categories.size)
                updateAll(context)
            }
            ACTION_LOG_EXPENSE -> {
                handleLogExpense(context)
            }
        }
    }

    private fun handleLogExpense(context: Context) {
        val draft = KaasuWidgetStorage.loadDraft(context)
        if (draft.amountRupees <= 0) return

        val config = KaasuWidgetStorage.loadQuickConfig(context)
        if (!config.isSignedIn || config.defaultAccountId.isEmpty()) {
            KaasuWidgetStorage.setDraftStatus(context, "OPEN APP TO SYNC", isError = true)
            updateAll(context)
            return
        }

        val token = KaasuWidgetStorage.loadAuthToken(context)
        if (token.isNullOrBlank()) {
            KaasuWidgetStorage.setDraftStatus(context, "SIGN IN IN APP", isError = true)
            updateAll(context)
            return
        }

        val appContext = context.applicationContext
        val category = KaasuWidgetStorage.selectedCategory(draft, config)
        KaasuWidgetStorage.setDraftStatus(appContext, "SAVING...", isError = false)
        updateAll(appContext)

        val pendingResult = goAsync()
        Thread {
            try {
                val result = KaasuQuickExpenseApi.insertExpense(
                    context = appContext,
                    amountRupees = draft.amountRupees,
                    category = category,
                    config = config,
                    token = token
                )
                KaasuWidgetStorage.setDraftStatus(
                    context = appContext,
                    message = result.message,
                    isError = !result.ok,
                    resetAmount = result.ok
                )
                updateAll(appContext)
                KaasuVaultWidgetProvider.updateAll(appContext)
            } finally {
                pendingResult.finish()
            }
        }.start()
    }

    companion object {
        const val ACTION_ADD_AMOUNT = "__PACKAGE_NAME__.widget.ACTION_ADD_AMOUNT"
        const val ACTION_CLEAR_DRAFT = "__PACKAGE_NAME__.widget.ACTION_CLEAR_DRAFT"
        const val ACTION_CYCLE_CATEGORY = "__PACKAGE_NAME__.widget.ACTION_CYCLE_CATEGORY"
        const val ACTION_LOG_EXPENSE = "__PACKAGE_NAME__.widget.ACTION_LOG_EXPENSE"
        const val EXTRA_AMOUNT = "extra_amount_rupees"

        private val COLOR_INK = Color.parseColor("#FFFFFF")
        private val COLOR_MUTED = Color.parseColor("#999999")
        private val COLOR_INCOME = Color.parseColor("#66BF94")
        private val COLOR_EXPENSE = Color.parseColor("#E86E78")

        fun updateAll(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, KaasuQuickExpenseWidgetProvider::class.java)
            )
            for (id in ids) {
                updateWidget(context, manager, id)
            }
        }

        private fun buildCustomExpenseUri(
            draft: KaasuQuickDraft,
            config: KaasuQuickConfig,
            category: KaasuQuickCategory?
        ): Uri {
            val builder = Uri.Builder()
                .scheme("kaasu")
                .authority("new-transaction")
                .appendQueryParameter("type", "expense")
            if (draft.amountRupees > 0) {
                builder.appendQueryParameter("amount", draft.amountRupees.toString())
            }
            if (category != null) {
                builder.appendQueryParameter("categoryId", category.id)
                builder.appendQueryParameter("description", category.name)
            }
            if (config.defaultAccountId.isNotEmpty()) {
                builder.appendQueryParameter("accountId", config.defaultAccountId)
            }
            return builder.build()
        }

        private fun broadcastIntent(
            context: Context,
            action: String,
            requestCode: Int,
            amountDelta: Int? = null
        ): PendingIntent {
            val intent = Intent(context, KaasuQuickExpenseWidgetProvider::class.java).apply {
                this.action = action
                if (amountDelta != null) {
                    putExtra(EXTRA_AMOUNT, amountDelta)
                }
            }
            return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun activityIntent(context: Context, uri: Uri, requestCode: Int): PendingIntent {
            val intent = Intent(Intent.ACTION_VIEW, uri).apply {
                setPackage(context.packageName)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val snapshot = KaasuWidgetStorage.loadSnapshot(context)
            val config = KaasuWidgetStorage.loadQuickConfig(context)
            val draft = KaasuWidgetStorage.loadDraft(context)
            val isSignedIn = snapshot.isSignedIn || config.isSignedIn
            val category = KaasuWidgetStorage.selectedCategory(draft, config)
            val categoryLabel = category?.name?.uppercase() ?: "GENERAL"
            val customUri = buildCustomExpenseUri(draft, config, category)

            val views = RemoteViews(context.packageName, R.layout.widget_kaasu_quick_expense)

            if (!isSignedIn) {
                views.setTextViewText(R.id.quick_amount, "Sign in")
                views.setTextColor(R.id.quick_amount, COLOR_INK)
                views.setViewVisibility(R.id.quick_category_btn, View.GONE)
                views.setTextViewText(R.id.quick_status, "OPEN APP TO LOG EXPENSES")
                views.setTextColor(R.id.quick_status, COLOR_MUTED)
                views.setTextViewText(R.id.quick_primary_btn, "OPEN KAASU")
                views.setViewVisibility(R.id.quick_clear_btn, View.GONE)
                views.setTextViewText(R.id.quick_custom_btn, "SIGN IN ↗")

                val openApp = activityIntent(context, Uri.parse("kaasu://"), 3000)
                views.setOnClickPendingIntent(R.id.quick_root, openApp)
                views.setOnClickPendingIntent(R.id.quick_primary_btn, openApp)
                views.setOnClickPendingIntent(R.id.quick_custom_btn, openApp)
                views.setOnClickPendingIntent(R.id.quick_btn_50, openApp)
                views.setOnClickPendingIntent(R.id.quick_btn_100, openApp)
                views.setOnClickPendingIntent(R.id.quick_btn_200, openApp)
                views.setOnClickPendingIntent(R.id.quick_btn_500, openApp)
            } else {
                val formattedDraft = KaasuFormatter.formatINR(draft.amountRupees.toLong())
                views.setTextViewText(R.id.quick_amount, formattedDraft)
                views.setTextColor(
                    R.id.quick_amount,
                    if (draft.amountRupees > 0) COLOR_INK else COLOR_MUTED
                )

                views.setViewVisibility(R.id.quick_category_btn, View.VISIBLE)
                views.setTextViewText(R.id.quick_category_btn, "$categoryLabel ↻")
                views.setOnClickPendingIntent(
                    R.id.quick_category_btn,
                    broadcastIntent(context, ACTION_CYCLE_CATEGORY, 3001)
                )

                if (!draft.statusMessage.isNullOrBlank()) {
                    views.setTextViewText(R.id.quick_status, draft.statusMessage)
                    views.setTextColor(
                        R.id.quick_status,
                        if (draft.statusIsError) COLOR_EXPENSE else COLOR_INCOME
                    )
                } else {
                    val sub = config.defaultAccountName.ifBlank { "SPENT ${snapshot.spentText}" }.uppercase()
                    views.setTextViewText(R.id.quick_status, sub)
                    views.setTextColor(R.id.quick_status, COLOR_MUTED)
                }

                val openCustom = activityIntent(context, customUri, 3002)
                views.setOnClickPendingIntent(R.id.quick_root, openCustom)
                views.setOnClickPendingIntent(R.id.quick_custom_btn, openCustom)
                views.setTextViewText(
                    R.id.quick_custom_btn,
                    if (draft.amountRupees > 0) "EDIT DETAILS ↗" else "CUSTOM FORM ↗"
                )

                if (draft.amountRupees > 0) {
                    views.setTextViewText(R.id.quick_primary_btn, "LOG $formattedDraft")
                    views.setOnClickPendingIntent(
                        R.id.quick_primary_btn,
                        broadcastIntent(context, ACTION_LOG_EXPENSE, 3003)
                    )
                    views.setViewVisibility(R.id.quick_clear_btn, View.VISIBLE)
                    views.setOnClickPendingIntent(
                        R.id.quick_clear_btn,
                        broadcastIntent(context, ACTION_CLEAR_DRAFT, 3004)
                    )
                } else {
                    views.setTextViewText(R.id.quick_primary_btn, "+ NEW EXPENSE")
                    views.setOnClickPendingIntent(R.id.quick_primary_btn, openCustom)
                    views.setViewVisibility(R.id.quick_clear_btn, View.GONE)
                }

                views.setOnClickPendingIntent(
                    R.id.quick_btn_50,
                    broadcastIntent(context, ACTION_ADD_AMOUNT, 3010, 50)
                )
                views.setOnClickPendingIntent(
                    R.id.quick_btn_100,
                    broadcastIntent(context, ACTION_ADD_AMOUNT, 3011, 100)
                )
                views.setOnClickPendingIntent(
                    R.id.quick_btn_200,
                    broadcastIntent(context, ACTION_ADD_AMOUNT, 3012, 200)
                )
                views.setOnClickPendingIntent(
                    R.id.quick_btn_500,
                    broadcastIntent(context, ACTION_ADD_AMOUNT, 3013, 500)
                )
            }

            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }
}
