package com.rmautomation.musemobile

import android.content.Intent
import android.webkit.JavascriptInterface
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Safe @JavascriptInterface bridge exposed to the bundled Mobile UI as window.MuseAndroid.
 * Never returns raw secrets (WireGuard keys or SSH passwords) back into JavaScript.
 */
class NativeBridge(
    private val activity: MainActivity,
    private val vault: SecureVault,
    private val tunnelManager: TunnelManager,
    private val updater: AppUpdater
) {
    private val worker = Executors.newSingleThreadExecutor()

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun hasWireGuardConfig(accountId: String): Boolean {
        return vault.hasWireGuardConfig(accountId)
    }

    @JavascriptInterface
    fun saveWireGuardConfig(accountId: String, fileName: String, content: String): String {
        val (ok, error) = vault.saveWireGuardConfig(accountId, content)
        return JSONObject()
            .put("ok", ok)
            .apply { if (error != null) put("error", error) }
            .toString()
    }

    @JavascriptInterface
    fun deleteWireGuardConfig(accountId: String) {
        tunnelManager.stopTunnel(accountId)
        vault.deleteWireGuardConfig(accountId)
    }

    @JavascriptInterface
    fun hasSshPassword(accountId: String): Boolean {
        return vault.hasSshPassword(accountId)
    }

    @JavascriptInterface
    fun saveSshPassword(accountId: String, password: String) {
        vault.saveSshPassword(accountId, password)
    }

    @JavascriptInterface
    fun clearSshPassword(accountId: String) {
        tunnelManager.stopTunnel(accountId)
        vault.clearSshPassword(accountId)
    }

    @JavascriptInterface
    fun openAccountWorkspace(accountJson: String, language: String) {
        val parsed = try {
            JSONObject(accountJson)
        } catch (_: Exception) {
            return
        }
        val accountId = parsed.optString("id", "")
        if (!SecureVault.isSafeAccountId(accountId)) return
        val accountName = parsed.optString("name", "Account").take(60)
        val accountColor = parsed.optString("color", "#0EA5E9")
        val lang = if (language == "en") "en" else "ps"
        val tunnelObj = parsed.optJSONObject("tunnel")
        val tunnelEnabled = tunnelObj?.optBoolean("enabled", false) ?: false

        // Launch the isolated account browser Activity immediately; it enforces the strict
        // fail-closed Kill Switch inside AccountWebActivity before calling loadUrl().
        activity.runOnUiThread {
            if (tunnelEnabled) {
                activity.emitTunnelEvent(
                    JSONObject()
                        .put("accountId", accountId)
                        .put("isOpen", false)
                        .put("status", "connecting")
                        .put("errorCode", JSONObject.NULL)
                )
            }
            val intent = Intent(activity, AccountWebActivity::class.java).apply {
                putExtra(AccountWebActivity.EXTRA_ACCOUNT_JSON, parsed.toString())
                putExtra(AccountWebActivity.EXTRA_ACCOUNT_ID, accountId)
                putExtra(AccountWebActivity.EXTRA_ACCOUNT_NAME, accountName)
                putExtra(AccountWebActivity.EXTRA_ACCOUNT_COLOR, accountColor)
                putExtra(AccountWebActivity.EXTRA_LANGUAGE, lang)
            }
            activity.startActivity(intent)
        }
    }

    @JavascriptInterface
    fun closeAccountWorkspace(accountId: String) {
        tunnelManager.stopTunnel(accountId)
        activity.emitTunnelEvent(
            JSONObject()
                .put("accountId", accountId)
                .put("isOpen", false)
                .put("status", "off")
                .put("errorCode", JSONObject.NULL)
        )
    }

    @JavascriptInterface
    fun stopAllTunnels() {
        worker.execute {
            tunnelManager.stopAll()
        }
    }

    @JavascriptInterface
    fun deleteAccountData(accountId: String) {
        tunnelManager.stopTunnel(accountId)
        val wasLastLegacy = vault.getLastLegacyAccountId() == accountId
        vault.deleteAccountSecrets(accountId)
        if (SecureVault.isSafeAccountId(accountId)) {
            activity.runOnUiThread {
                try {
                    if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                        ProfileStore.getInstance().deleteProfile("muse_account_$accountId")
                    } else if (wasLastLegacy) {
                        android.webkit.CookieManager.getInstance().removeAllCookies(null)
                        android.webkit.CookieManager.getInstance().flush()
                        android.webkit.WebStorage.getInstance().deleteAllData()
                    }
                } catch (_: Exception) {
                    // Ignore if profile doesn't exist yet.
                }
            }
        }
    }

    @JavascriptInterface
    fun checkForUpdates() {
        updater.checkForUpdates()
    }

    @JavascriptInterface
    fun downloadUpdate() {
        updater.downloadUpdate()
    }

    @JavascriptInterface
    fun installDownloadedUpdate() {
        activity.runOnUiThread {
            updater.installDownloadedUpdate()
        }
    }
}
