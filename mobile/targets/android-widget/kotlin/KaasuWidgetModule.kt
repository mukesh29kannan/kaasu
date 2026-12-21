package __KOTLIN_PACKAGE__.widget

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class KaasuWidgetModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "KaasuWidgetBridge"

    @ReactMethod
    fun setSnapshot(json: String) {
        val ctx = reactApplicationContext
        KaasuWidgetStorage.saveAppSnapshot(ctx, json)
        KaasuVaultWidgetProvider.updateAll(ctx)
        KaasuQuickExpenseWidgetProvider.updateAll(ctx)
    }

    @ReactMethod
    fun setQuickConfig(json: String) {
        val ctx = reactApplicationContext
        KaasuWidgetStorage.saveQuickConfig(ctx, json)
        KaasuQuickExpenseWidgetProvider.updateAll(ctx)
    }

    @ReactMethod
    fun setAuthToken(token: String?) {
        KaasuWidgetStorage.saveAuthToken(reactApplicationContext, token)
    }

    @ReactMethod
    fun reloadAllWidgets() {
        val ctx = reactApplicationContext
        KaasuVaultWidgetProvider.updateAll(ctx)
        KaasuQuickExpenseWidgetProvider.updateAll(ctx)
    }
}

class KaasuWidgetPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(KaasuWidgetModule(reactContext), KaasuSmsModule(reactContext))

    override fun createViewManagers(
        reactContext: ReactApplicationContext
    ): List<ViewManager<*, *>> = emptyList()
}
