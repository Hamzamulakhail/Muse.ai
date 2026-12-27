package com.rmautomation.musemobile

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import org.json.JSONObject

/**
 * Hosts the bundled offline Mobile UI (file:///android_asset/www/index.html).
 * Zero startup internet access: external requests happen only when the user opens an account
 * or explicitly taps Check for Updates.
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var vault: SecureVault
    private lateinit var tunnelManager: TunnelManager
    private lateinit var updater: AppUpdater
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileCallback
        fileCallback = null
        if (callback == null) return@registerForActivityResult
        val data = result.data
        val uris = when {
            result.resultCode != RESULT_OK || data == null -> null
            data.data != null -> arrayOf(data.data!!)
            data.clipData != null -> {
                val clip = data.clipData!!
                Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
            }
            else -> null
        }
        callback.onReceiveValue(uris)
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        vault = SecureVault(applicationContext)
        tunnelManager = AppRuntime.getOrCreateTunnelManager(applicationContext, vault)
        updater = AppUpdater(applicationContext) { event -> emitUpdateEvent(event) }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#06090D"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = true
            settings.allowContentAccess = true
            settings.cacheMode = WebSettings.LOAD_NO_CACHE
            settings.mediaPlaybackRequiresUserGesture = true
            settings.setSupportMultipleWindows(false)
            overScrollMode = WebView.OVER_SCROLL_NEVER
            addJavascriptInterface(
                NativeBridge(this@MainActivity, vault, tunnelManager, updater),
                "MuseAndroid"
            )
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return true
                    // Block accidental external navigation inside the shell UI WebView.
                    return uri.scheme != "file"
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    fileCallback?.onReceiveValue(null)
                    fileCallback = filePathCallback
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    return try {
                        filePickerLauncher.launch(intent)
                        true
                    } catch (_: Exception) {
                        fileCallback = null
                        false
                    }
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("file:///android_asset/www/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    override fun onResume() {
        super.onResume()
        // Sync any tunnel state updates that happened while AccountWebActivity was active.
        val lastEvent = AppRuntime.consumeLastTunnelEvent()
        if (lastEvent != null) {
            emitTunnelEvent(lastEvent)
        }
    }

    fun emitTunnelEvent(payload: JSONObject) {
        val safe = payload.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__museOnTunnelEvent && window.__museOnTunnelEvent($safe);",
                null
            )
        }
    }

    fun emitUpdateEvent(payload: JSONObject) {
        val safe = payload.toString()
        runOnUiThread {
            webView.evaluateJavascript(
                "window.__museOnUpdateEvent && window.__museOnUpdateEvent($safe);",
                null
            )
        }
    }

    override fun onDestroy() {
        tunnelManager.stopAll()
        webView.destroy()
        super.onDestroy()
    }
}

/**
 * Process-scoped holder sharing the active TunnelManager and latest status event
 * between MainActivity and AccountWebActivity without leaking Context references.
 */
object AppRuntime {
    @Volatile
    private var tunnelManager: TunnelManager? = null

    @Volatile
    private var lastTunnelEvent: JSONObject? = null

    fun getOrCreateTunnelManager(context: android.content.Context, vault: SecureVault): TunnelManager {
        return tunnelManager ?: synchronized(this) {
            tunnelManager ?: TunnelManager(context.applicationContext, vault).also {
                tunnelManager = it
            }
        }
    }

    fun publishTunnelEvent(event: JSONObject) {
        lastTunnelEvent = event
    }

    fun consumeLastTunnelEvent(): JSONObject? {
        val ev = lastTunnelEvent
        lastTunnelEvent = null
        return ev
    }
}
