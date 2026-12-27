package com.rmautomation.musemobile

import android.annotation.SuppressLint
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.os.Message
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.ProfileStore
import androidx.webkit.ProxyConfig
import androidx.webkit.ProxyController
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import java.util.concurrent.Executors

/**
 * Isolated full-screen browser Activity for a single account.
 * Enforces:
 * 1) Strict fail-closed Kill Switch: if tunnel is ON, the tunnel MUST connect & pass handshake
 *    and ProxyController MUST apply before loadUrl("https://muse.ai") is ever called.
 * 2) Per-account isolated WebView Profile (cookies, cache, DOM storage) via androidx.webkit.
 */
class AccountWebActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var statusContainer: LinearLayout
    private lateinit var statusTitle: TextView
    private lateinit var statusBody: TextView
    private lateinit var statusSpinner: ProgressBar
    private lateinit var shieldBadge: TextView
    private var accountWebView: WebView? = null
    private lateinit var vault: SecureVault
    private lateinit var tunnelManager: TunnelManager
    private val worker = Executors.newSingleThreadExecutor()

    private var accountId: String = ""
    private var accountJsonRaw: String = "{}"
    private var tunnelEnabled: Boolean = false
    private var proxyApplied: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        accountId = intent.getStringExtra(EXTRA_ACCOUNT_ID) ?: ""
        accountJsonRaw = intent.getStringExtra(EXTRA_ACCOUNT_JSON) ?: "{}"
        val accountName = intent.getStringExtra(EXTRA_ACCOUNT_NAME) ?: "Account"
        val accountColor = intent.getStringExtra(EXTRA_ACCOUNT_COLOR) ?: "#0EA5E9"
        val accountJson = try { JSONObject(accountJsonRaw) } catch (_: Exception) { JSONObject() }
        tunnelEnabled = accountJson.optJSONObject("tunnel")?.optBoolean("enabled", false) ?: false

        vault = SecureVault(applicationContext)
        tunnelManager = AppRuntime.getOrCreateTunnelManager(applicationContext, vault)

        buildChromeUi(accountName, accountColor)
        startProtectedSession(accountJson)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val wv = accountWebView
                if (wv != null && wv.canGoBack()) {
                    wv.goBack()
                } else {
                    closeAndExit()
                }
            }
        })
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun buildChromeUi(accountName: String, accountColor: String) {
        val outer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#06090D"))
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0D121A"))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(54)
            )
        }

        val backBtn = makeBarButton("‹") { closeAndExit() }
        topBar.addView(backBtn)

        val dot = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(
                    try { Color.parseColor(accountColor) } catch (_: Exception) { Color.parseColor("#0EA5E9") }
                )
            }
            layoutParams = LinearLayout.LayoutParams(dp(10), dp(10)).apply {
                marginStart = dp(10)
                marginEnd = dp(8)
            }
        }
        topBar.addView(dot)

        val title = TextView(this).apply {
            text = accountName
            setTextColor(Color.WHITE)
            textSize = 15f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        topBar.addView(title)

        shieldBadge = TextView(this).apply {
            visibility = View.GONE
            textSize = 10.5f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(Color.parseColor("#6EE7B7"))
            setPadding(dp(8), dp(3), dp(8), dp(3))
            background = GradientDrawable().apply {
                cornerRadius = dp(99).toFloat()
                setColor(Color.parseColor("#2610B981"))
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                marginEnd = dp(8)
            }
        }
        topBar.addView(shieldBadge)

        val reloadBtn = makeBarButton("↻") { accountWebView?.reload() }
        topBar.addView(reloadBtn)

        outer.addView(topBar)

        rootContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        statusContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(28), dp(28), dp(28), dp(28))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        statusSpinner = ProgressBar(this).apply {
            isIndeterminate = true
        }
        statusContainer.addView(statusSpinner)

        statusTitle = TextView(this).apply {
            text = if (tunnelEnabled) "تونل وصلېږي..." else "اکونټ خلاصېږي..."
            setTextColor(Color.WHITE)
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(0, dp(16), 0, dp(6))
        }
        statusContainer.addView(statusTitle)

        statusBody = TextView(this).apply {
            text = if (tunnelEnabled) {
                "د اتصال تر تایید پورې اکونټ بند پاتې کېږي."
            } else {
                "جلا WebView پروفایل چمتو کېږي..."
            }
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 13f
            gravity = Gravity.CENTER
        }
        statusContainer.addView(statusBody)

        rootContainer.addView(statusContainer)
        outer.addView(rootContainer)
        ViewCompat.setOnApplyWindowInsetsListener(outer) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(outer)
    }

    private fun makeBarButton(symbol: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = symbol
            textSize = 20f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#14FFFFFF"))
            }
            layoutParams = LinearLayout.LayoutParams(dp(36), dp(36))
            setOnClickListener { onClick() }
        }
    }

    private fun startProtectedSession(accountJson: JSONObject) {
        if (!tunnelEnabled) {
            clearProxyAndLoad()
            return
        }

        worker.execute {
            val result = tunnelManager.startAndVerify(accountJson)
            runOnUiThread {
                when (result) {
                    is TunnelManager.StartResult.Failed -> {
                        AppRuntime.publishTunnelEvent(
                            JSONObject()
                                .put("accountId", accountId)
                                .put("isOpen", false)
                                .put("status", "error")
                                .put("errorCode", result.errorCode)
                        )
                        showBlockedError(result.errorCode, result.detail)
                    }
                    is TunnelManager.StartResult.Ready -> {
                        applyProxyFailClosed(result.proxyHost, result.proxyPort, result.modeLabel)
                    }
                }
            }
        }
    }

    private fun applyProxyFailClosed(host: String, port: Int, modeLabel: String) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            tunnelManager.stopTunnel(accountId)
            showBlockedError("FAILED", "WebView proxy isolation is unavailable on this device.")
            return
        }
        val config = ProxyConfig.Builder()
            .addProxyRule("http://$host:$port")
            // Explicitly no addDirect() fallback — Kill Switch fails closed!
            .build()
        ProxyController.getInstance().setProxyOverride(
            config,
            { runnable -> runOnUiThread(runnable) },
            {
                proxyApplied = true
                shieldBadge.text = modeLabel
                shieldBadge.visibility = View.VISIBLE
                AppRuntime.publishTunnelEvent(
                    JSONObject()
                        .put("accountId", accountId)
                        .put("isOpen", true)
                        .put("status", "connected")
                        .put("errorCode", JSONObject.NULL)
                )
                mountIsolatedWebView()
            }
        )
    }

    private fun clearProxyAndLoad() {
        val loadBlock = {
            AppRuntime.publishTunnelEvent(
                JSONObject()
                    .put("accountId", accountId)
                    .put("isOpen", true)
                    .put("status", "off")
                    .put("errorCode", JSONObject.NULL)
            )
            mountIsolatedWebView()
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            ProxyController.getInstance().clearProxyOverride(
                { runnable -> runOnUiThread(runnable) },
                loadBlock
            )
        } else {
            loadBlock()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun mountIsolatedWebView() {
        val webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#06090D"))
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.javaScriptCanOpenWindowsAutomatically = true
            settings.setSupportMultipleWindows(true)
            settings.loadWithOverviewMode = true
            settings.useWideViewPort = true
            settings.userAgentString = settings.userAgentString.replace("; wv", "")

            if (WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)) {
                val profileName = "muse_account_$accountId"
                ProfileStore.getInstance().getOrCreateProfile(profileName)
                WebViewCompat.setProfile(this, profileName)
            }
            CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val scheme = request?.url?.scheme?.lowercase() ?: return true
                    return scheme != "https" && scheme != "http"
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onCreateWindow(
                    view: WebView?,
                    isDialog: Boolean,
                    isUserGesture: Boolean,
                    resultMsg: Message?
                ): Boolean {
                    // Handle OAuth sign-in popups cleanly inside the same isolated profile.
                    val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                    transport.webView = view
                    resultMsg.sendToTarget()
                    return true
                }
            }
        }

        accountWebView = webView
        statusContainer.visibility = View.GONE
        rootContainer.addView(
            webView,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        webView.loadUrl("https://muse.ai")
    }

    private fun showBlockedError(code: String, detail: String?) {
        statusSpinner.visibility = View.GONE
        statusTitle.text = "د خوندیتوب لپاره بند شو"
        statusBody.text = buildString {
            append(
                when (code) {
                    "NO_CONFIG" -> "د WireGuard فایل (.conf) نشته."
                    "SSH_MISSING_HOST" -> "د SSH سرور Host پته نه ده لیکل شوې."
                    "SSL_MISSING_HOST" -> "د SSL/TLS سرور Host پته نه ده لیکل شوې."
                    else -> "تونل وصل نه شو — اکونټ بند پاتې شو."
                }
            )
            if (!detail.isNullOrBlank()) {
                append("\n\n")
                append(detail)
            }
        }
    }

    private fun closeAndExit() {
        tunnelManager.stopTunnel(accountId)
        AppRuntime.publishTunnelEvent(
            JSONObject()
                .put("accountId", accountId)
                .put("isOpen", false)
                .put("status", "off")
                .put("errorCode", JSONObject.NULL)
        )
        finish()
    }

    override fun onDestroy() {
        tunnelManager.stopTunnel(accountId)
        if (proxyApplied && WebViewFeature.isFeatureSupported(WebViewFeature.PROXY_OVERRIDE)) {
            try {
                ProxyController.getInstance().clearProxyOverride({ r -> r.run() }, {})
            } catch (_: Exception) {
                // Ignore.
            }
        }
        accountWebView?.destroy()
        accountWebView = null
        worker.shutdownNow()
        super.onDestroy()
    }

    companion object {
        const val EXTRA_ACCOUNT_JSON = "account_json"
        const val EXTRA_ACCOUNT_ID = "account_id"
        const val EXTRA_ACCOUNT_NAME = "account_name"
        const val EXTRA_ACCOUNT_COLOR = "account_color"
    }
}
