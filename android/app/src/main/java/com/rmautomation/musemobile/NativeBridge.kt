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
    fun loadAppState(): String {
        return try {
            val prefs = activity.getSharedPreferences(STATE_PREFS, android.content.Context.MODE_PRIVATE)
            prefs.getString(STATE_KEY, "") ?: ""
        } catch (_: Exception) {
            ""
        }
    }

    @JavascriptInterface
    fun saveAppState(json: String) {
        if (json.isBlank() || json.length > 512_000) return
        try {
            val prefs = activity.getSharedPreferences(STATE_PREFS, android.content.Context.MODE_PRIVATE)
            // Synchronous commit guarantees newly created accounts survive immediate kills or reboots.
            prefs.edit().putString(STATE_KEY, json).commit()
        } catch (_: Exception) {
            // Ignore write errors.
        }
    }

    @JavascriptInterface
    fun getWebViewInfo(): String {
        return try {
            val pkg = androidx.webkit.WebViewCompat.getCurrentWebViewPackage(activity)
            val versionName = pkg?.versionName ?: ""
            val major = Regex("^(\\d+)").find(versionName)?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
            val multiProfile = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
            JSONObject()
                .put("major", major)
                .put("versionName", versionName)
                .put("packageName", pkg?.packageName ?: "com.google.android.webview")
                .put("multiProfile", multiProfile)
                .toString()
        } catch (_: Exception) {
            JSONObject()
                .put("major", 0)
                .put("versionName", "")
                .put("packageName", "com.google.android.webview")
                .put("multiProfile", false)
                .toString()
        }
    }

    @JavascriptInterface
    fun openWebViewPlayStore() {
        activity.runOnUiThread {
            val pkgName = try {
                androidx.webkit.WebViewCompat.getCurrentWebViewPackage(activity)?.packageName
                    ?: "com.google.android.webview"
            } catch (_: Exception) {
                "com.google.android.webview"
            }
            val marketUri = android.net.Uri.parse("market://details?id=$pkgName")
            val webUri = android.net.Uri.parse("https://play.google.com/store/apps/details?id=$pkgName")
            try {
                activity.startActivity(
                    Intent(Intent.ACTION_VIEW, marketUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                )
            } catch (_: Exception) {
                try {
                    activity.startActivity(
                        Intent(Intent.ACTION_VIEW, webUri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                } catch (_: Exception) {
                    // Ignore if no browser/store is installed.
                }
            }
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
                        // NEVER call WebStorage.deleteAllData() globally — that wipes appassets.androidplatform.net!
                        val storage = android.webkit.WebStorage.getInstance()
                        listOf(
                            "https://muse.ai",
                            "https://www.muse.ai",
                            "https://accounts.google.com",
                            "https://google.com",
                            "https://facebook.com",
                            "https://www.facebook.com",
                            "https://m.facebook.com",
                            "https://auth.meta.com",
                            "https://www.meta.com"
                        ).forEach { origin ->
                            try {
                                storage.deleteOrigin(origin)
                            } catch (_: Exception) {
                                // Ignore missing origin.
                            }
                        }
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

    companion object {
        private const val STATE_PREFS = "muse_mobile_state_prefs"
        private const val STATE_KEY = "app_state_v2"
    }
}
