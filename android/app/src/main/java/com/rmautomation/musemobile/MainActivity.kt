package com.rmautomation.musemobile

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.ByteArrayInputStream

/**
 * Hosts the bundled offline Mobile UI using AndroidX WebViewAssetLoader on
 * https://appassets.androidplatform.net/assets/www/index.html.
 *
 * Why WebViewAssetLoader instead of file://:
 * Chromium WebView strictly blocks Vite's ES module scripts (<script type="module" crossorigin>)
 * on file:// origins due to CORS, resulting in a blank dark screen. WebViewAssetLoader serves
 * APK assets locally with a real https:// origin and ZERO internet access at startup.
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

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#06090D"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.M) {
                settings.offscreenPreRaster = true
            }
            settings.mediaPlaybackRequiresUserGesture = true
            settings.setSupportMultipleWindows(false)
            overScrollMode = WebView.OVER_SCROLL_NEVER
            addJavascriptInterface(
                NativeBridge(this@MainActivity, vault, tunnelManager, updater),
                "MuseAndroid"
            )
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?
                ): WebResourceResponse? {
                    val uri = request?.url ?: return null
                    if (uri.host == LOCAL_ASSET_HOST) {
                        return assetLoader.shouldInterceptRequest(uri)
                    }
                    // Strictly block any accidental external request from the offline UI shell.
                    return WebResourceResponse(
                        "text/plain",
                        "utf-8",
                        403,
                        "Offline Shell",
                        emptyMap(),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val uri = request?.url ?: return true
                    return uri.host != LOCAL_ASSET_HOST
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                    if (consoleMessage != null && consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                        Log.e("MuseUI", "${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})")
                    }
                    return super.onConsoleMessage(consoleMessage)
                }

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

        val container = android.widget.FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#06090D"))
            addView(
                webView,
                android.widget.FrameLayout.LayoutParams(
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                    android.view.ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }

        // Respect Android status bar and navigation bar insets so UI never overlaps system chrome.
        ViewCompat.setOnApplyWindowInsetsListener(container) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(container)
        webView.loadUrl(LOCAL_UI_URL)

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

    companion object {
        private const val LOCAL_ASSET_HOST = "appassets.androidplatform.net"
        private const val LOCAL_UI_URL = "https://appassets.androidplatform.net/assets/www/index.html"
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
