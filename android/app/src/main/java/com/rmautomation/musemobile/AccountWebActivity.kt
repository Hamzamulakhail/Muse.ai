package com.rmautomation.musemobile

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.RectF
import android.graphics.SweepGradient
import android.graphics.Typeface
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.RippleDrawable
import android.content.res.ColorStateList
import android.os.Bundle
import android.os.Message
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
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
 * Features:
 * 1) Strict fail-closed Kill Switch (WG / SSH / SSH+SSL / SSL Proxy).
 * 2) Isolated per-account WebView Profile (cookies, cache, storage).
 * 3) Crisp native vector toolbar buttons with ripple feedback.
 * 4) Animated glass loading card + live gradient progress bar (zero blank black screen).
 */
class AccountWebActivity : AppCompatActivity() {

    private lateinit var rootContainer: FrameLayout
    private lateinit var loadingOverlay: FrameLayout
    private lateinit var loadingCard: LinearLayout
    private lateinit var orbitView: View
    private lateinit var loadingTitle: TextView
    private lateinit var loadingBody: TextView
    private lateinit var cardProgressTrack: FrameLayout
    private lateinit var cardProgressFill: View
    private lateinit var actionButtonsRow: LinearLayout
    private lateinit var topProgressFill: View
    private lateinit var shieldPill: LinearLayout
    private lateinit var shieldText: TextView
    private lateinit var reloadButton: ImageButton

    private var orbitAnimator: ObjectAnimator? = null
    private var accountWebView: WebView? = null
    private lateinit var vault: SecureVault
    private lateinit var tunnelManager: TunnelManager
    private val worker = Executors.newSingleThreadExecutor()

    private var accountId: String = ""
    private var accountJsonRaw: String = "{}"
    private var accountJson: JSONObject = JSONObject()
    private var tunnelEnabled: Boolean = false
    private var tunnelBadgeLabel: String = "WG"
    private var proxyApplied: Boolean = false
    private var hasReceivedPageError: Boolean = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        accountId = intent.getStringExtra(EXTRA_ACCOUNT_ID) ?: ""
        accountJsonRaw = intent.getStringExtra(EXTRA_ACCOUNT_JSON) ?: "{}"
        val accountName = intent.getStringExtra(EXTRA_ACCOUNT_NAME) ?: "Account"
        val accountColor = intent.getStringExtra(EXTRA_ACCOUNT_COLOR) ?: "#0EA5E9"
        accountJson = try { JSONObject(accountJsonRaw) } catch (_: Exception) { JSONObject() }
        val tunnelObj = accountJson.optJSONObject("tunnel")
        tunnelEnabled = tunnelObj?.optBoolean("enabled", false) ?: false
        tunnelBadgeLabel = when (tunnelObj?.optString("mode", "wireguard")) {
            "ssh" -> "SSH"
            "ssl" -> if (tunnelObj.optString("sslSubMode", "ssh-ssl") == "ssl-proxy") "SSL" else "SSH+SSL"
            else -> "WG"
        }

        vault = SecureVault(applicationContext)
        tunnelManager = AppRuntime.getOrCreateTunnelManager(applicationContext, vault)

        buildChromeUi(accountName, accountColor)
        startProtectedSession()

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
    private fun dpF(value: Float): Float = value * resources.displayMetrics.density

    private fun buildChromeUi(accountName: String, accountColor: String) {
        val outer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#06090D"))
        }

        // Sleek dark OLED top bar
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0B1017"))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(58)
            )
        }

        val backBtn = makeVectorButton(R.drawable.ic_arrow_back, "Back") {
            closeAndExit()
        }
        topBar.addView(backBtn)

        val dot = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(
                    try { Color.parseColor(accountColor) } catch (_: Exception) { Color.parseColor("#0EA5E9") }
                )
            }
            layoutParams = LinearLayout.LayoutParams(dp(9), dp(9)).apply {
                marginStart = dp(12)
                marginEnd = dp(8)
            }
        }
        topBar.addView(dot)

        val title = TextView(this).apply {
            text = accountName
            setTextColor(Color.WHITE)
            textSize = 15.5f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        topBar.addView(title)

        // Shield badge pill with vector icon
        shieldPill = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            visibility = View.GONE
            setPadding(dp(9), dp(4), dp(9), dp(4))
            background = GradientDrawable().apply {
                cornerRadius = dpF(99f)
                setColor(Color.parseColor("#2410B981"))
                setStroke(dp(1), Color.parseColor("#6634D399"))
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                marginEnd = dp(10)
            }
        }
        shieldPill.addView(
            ImageView(this).apply {
                setImageResource(R.drawable.ic_shield_check)
                layoutParams = LinearLayout.LayoutParams(dp(13), dp(13)).apply {
                    marginEnd = dp(4)
                }
            }
        )
        shieldText = TextView(this).apply {
            text = tunnelBadgeLabel
            textSize = 10.5f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setTextColor(Color.parseColor("#6EE7B7"))
        }
        shieldPill.addView(shieldText)
        topBar.addView(shieldPill)

        reloadButton = makeVectorButton(R.drawable.ic_refresh, "Reload") {
            reloadButton.animate().rotationBy(360f).setDuration(420).setInterpolator(DecelerateInterpolator()).start()
            val wv = accountWebView
            if (wv != null) {
                hasReceivedPageError = false
                showLoadingState(
                    title = "بیا لوډېږي...",
                    body = "https://muse.ai",
                    showActions = false,
                    progress = 18
                )
                wv.reload()
            } else {
                retrySession()
            }
        }
        topBar.addView(reloadButton)
        outer.addView(topBar)

        // Hairline border + thin live gradient progress bar
        val progressTrack = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#1AFFFFFF"))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2))
        }
        topProgressFill = View(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(
                    Color.parseColor("#38BDF8"),
                    Color.parseColor("#34D399"),
                    Color.parseColor("#BEF264")
                )
            )
            alpha = 0f
            layoutParams = FrameLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        progressTrack.addView(topProgressFill)
        outer.addView(progressTrack)

        // Main content container (WebView + animated glass loading overlay)
        rootContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        // Animated loading overlay (keeps dark glass card visible until muse.ai renders!)
        loadingOverlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#F506090D"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        loadingCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(26), dp(30), dp(26), dp(28))
            background = GradientDrawable().apply {
                cornerRadius = dpF(28f)
                setColor(Color.parseColor("#101620"))
                setStroke(dp(1), Color.parseColor("#22FFFFFF"))
            }
            layoutParams = FrameLayout.LayoutParams(dp(308), ViewGroup.LayoutParams.WRAP_CONTENT).apply {
                gravity = Gravity.CENTER
            }
        }

        // Orbital spinning ring around RM Automation emblem
        val logoFrame = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(96), dp(96))
        }
        orbitView = View(this).apply {
            background = OrbitalRingDrawable(dpF(3f))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        logoFrame.addView(orbitView)

        val logoImg = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher_round)
            scaleType = ImageView.ScaleType.CENTER_CROP
            layoutParams = FrameLayout.LayoutParams(dp(64), dp(64)).apply {
                gravity = Gravity.CENTER
            }
        }
        logoFrame.addView(logoImg)
        loadingCard.addView(logoFrame)

        loadingTitle = TextView(this).apply {
            text = if (tunnelEnabled) "$tunnelBadgeLabel وصلېږي..." else "muse.ai خلاصېږي..."
            setTextColor(Color.WHITE)
            textSize = 17f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(0, dp(20), 0, dp(6))
        }
        loadingCard.addView(loadingTitle)

        loadingBody = TextView(this).apply {
            text = if (tunnelEnabled) {
                "د اتصال تر تایید پورې اکونټ بند پاتې کېږي."
            } else {
                "جلا خوندي پروفایل چمتو کېږي..."
            }
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 12.5f
            gravity = Gravity.CENTER
            setLineSpacing(dpF(2f), 1.15f)
        }
        loadingCard.addView(loadingBody)

        // Sleek horizontal gradient progress bar inside card
        cardProgressTrack = FrameLayout(this).apply {
            background = GradientDrawable().apply {
                cornerRadius = dpF(99f)
                setColor(Color.parseColor("#1AFFFFFF"))
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(4)
            ).apply {
                topMargin = dp(22)
            }
        }
        cardProgressFill = View(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(
                    Color.parseColor("#38BDF8"),
                    Color.parseColor("#34D399"),
                    Color.parseColor("#BEF264")
                )
            ).apply {
                cornerRadius = dpF(99f)
            }
            layoutParams = FrameLayout.LayoutParams(dp(44), ViewGroup.LayoutParams.MATCH_PARENT)
        }
        cardProgressTrack.addView(cardProgressFill)
        loadingCard.addView(cardProgressTrack)

        // Action buttons (shown only on error / Kill Switch block)
        actionButtonsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(20)
            }
        }

        val retryBtn = TextView(this).apply {
            text = "بیا هڅه"
            setTextColor(Color.parseColor("#071104"))
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(11), dp(20), dp(11))
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(Color.parseColor("#BEF264"), Color.parseColor("#84CC16"))
            ).apply {
                cornerRadius = dpF(99f)
            }
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginEnd = dp(8)
            }
            setOnClickListener { retrySession() }
        }
        val closeBtn = TextView(this).apply {
            text = "شاته"
            setTextColor(Color.WHITE)
            textSize = 13f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(dp(20), dp(11), dp(20), dp(11))
            background = GradientDrawable().apply {
                cornerRadius = dpF(99f)
                setColor(Color.parseColor("#14FFFFFF"))
                setStroke(dp(1), Color.parseColor("#24FFFFFF"))
            }
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { closeAndExit() }
        }
        actionButtonsRow.addView(retryBtn)
        actionButtonsRow.addView(closeBtn)
        loadingCard.addView(actionButtonsRow)

        loadingOverlay.addView(loadingCard)
        rootContainer.addView(loadingOverlay)
        outer.addView(rootContainer)

        ViewCompat.setOnApplyWindowInsetsListener(outer) { view, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        setContentView(outer)
        startOrbitAnimation()
    }

    private fun makeVectorButton(iconRes: Int, description: String, onClick: () -> Unit): ImageButton {
        val shape = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor("#14FFFFFF"))
            setStroke(dp(1), Color.parseColor("#1CFFFFFF"))
        }
        val ripple = RippleDrawable(
            ColorStateList.valueOf(Color.parseColor("#33FFFFFF")),
            shape,
            shape
        )
        return ImageButton(this).apply {
            setImageResource(iconRes)
            contentDescription = description
            background = ripple
            scaleType = ImageView.ScaleType.CENTER_INSIDE
            setPadding(dp(8), dp(8), dp(8), dp(8))
            layoutParams = LinearLayout.LayoutParams(dp(38), dp(38))
            setOnClickListener { onClick() }
        }
    }

    private fun startOrbitAnimation() {
        orbitAnimator?.cancel()
        orbitView.visibility = View.VISIBLE
        orbitAnimator = ObjectAnimator.ofFloat(orbitView, View.ROTATION, 0f, 360f).apply {
            duration = 1350L
            repeatCount = ValueAnimator.INFINITE
            interpolator = LinearInterpolator()
            start()
        }
    }

    private fun stopOrbitAnimation() {
        orbitAnimator?.cancel()
        orbitAnimator = null
    }

    private fun updateProgressBars(percent: Int) {
        val clamped = percent.coerceIn(5, 100)
        cardProgressTrack.post {
            val w = cardProgressTrack.width
            if (w > 0) {
                cardProgressFill.layoutParams = cardProgressFill.layoutParams.apply {
                    width = (w * clamped) / 100
                }
                cardProgressFill.requestLayout()
            }
        }
        topProgressFill.post {
            val parentW = (topProgressFill.parent as? View)?.width ?: 0
            if (parentW > 0) {
                topProgressFill.layoutParams = topProgressFill.layoutParams.apply {
                    width = (parentW * clamped) / 100
                }
                topProgressFill.requestLayout()
                topProgressFill.alpha = if (clamped in 1..99) 1f else 0f
            }
        }
    }

    private fun showLoadingState(title: String, body: String, showActions: Boolean, progress: Int) {
        hasReceivedPageError = showActions
        loadingTitle.text = title
        loadingBody.text = body
        actionButtonsRow.visibility = if (showActions) View.VISIBLE else View.GONE
        cardProgressTrack.visibility = if (showActions) View.GONE else View.VISIBLE
        if (showActions) {
            stopOrbitAnimation()
            orbitView.visibility = View.INVISIBLE
        } else {
            startOrbitAnimation()
            updateProgressBars(progress)
        }
        loadingOverlay.animate().cancel()
        loadingOverlay.alpha = 1f
        loadingOverlay.visibility = View.VISIBLE
    }

    private fun fadeOutLoadingOverlay() {
        if (hasReceivedPageError || loadingOverlay.visibility != View.VISIBLE) return
        stopOrbitAnimation()
        loadingOverlay.animate()
            .alpha(0f)
            .setDuration(280)
            .withEndAction {
                loadingOverlay.visibility = View.GONE
                loadingOverlay.alpha = 1f
            }
            .start()
    }

    private fun retrySession() {
        hasReceivedPageError = false
        val wv = accountWebView
        if (wv != null) {
            showLoadingState(
                title = "muse.ai خلاصېږي...",
                body = "بیا هڅه روانه ده...",
                showActions = false,
                progress = 20
            )
            wv.loadUrl("https://muse.ai")
        } else {
            showLoadingState(
                title = if (tunnelEnabled) "$tunnelBadgeLabel وصلېږي..." else "muse.ai خلاصېږي...",
                body = if (tunnelEnabled) "د اتصال تر تایید پورې اکونټ بند پاتې کېږي." else "جلا خوندي پروفایل چمتو کېږي...",
                showActions = false,
                progress = 15
            )
            startProtectedSession()
        }
    }

    private fun startProtectedSession() {
        if (!tunnelEnabled) {
            updateProgressBars(25)
            clearProxyAndLoad()
            return
        }

        updateProgressBars(18)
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
                        updateProgressBars(42)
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
            .build()
        ProxyController.getInstance().setProxyOverride(
            config,
            { runnable -> runOnUiThread(runnable) },
            {
                proxyApplied = true
                shieldText.text = modeLabel
                shieldPill.visibility = View.VISIBLE
                loadingTitle.text = "muse.ai خلاصېږي..."
                loadingBody.text = "$modeLabel تونل وصل شو ✓"
                updateProgressBars(52)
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

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    updateProgressBars(100)
                    fadeOutLoadingOverlay()
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    super.onReceivedError(view, request, error)
                    if (request?.isForMainFrame == true) {
                        val desc = error?.description?.toString() ?: "Connection error"
                        showLoadingState(
                            title = "پاڼه خلاصه نه شوه",
                            body = desc,
                            showActions = true,
                            progress = 0
                        )
                    }
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    super.onProgressChanged(view, newProgress)
                    val mapped = if (tunnelEnabled) 45 + ((newProgress * 55) / 100) else newProgress
                    updateProgressBars(mapped)
                    if (newProgress >= 85) {
                        fadeOutLoadingOverlay()
                    }
                }

                override fun onCreateWindow(
                    view: WebView?,
                    isDialog: Boolean,
                    isUserGesture: Boolean,
                    resultMsg: Message?
                ): Boolean {
                    val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                    transport.webView = view
                    resultMsg.sendToTarget()
                    return true
                }
            }
        }

        accountWebView = webView
        // Place WebView BEHIND loadingOverlay so the sleek animated card stays visible until rendered!
        rootContainer.addView(
            webView,
            0,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        webView.loadUrl("https://muse.ai")
    }

    private fun showBlockedError(code: String, detail: String?) {
        val msg = buildString {
            append(
                when (code) {
                    "NO_CONFIG" -> "د WireGuard فایل (.conf) نشته."
                    "SSH_MISSING_HOST" -> "د SSH سرور Host پته نه ده لیکل شوې."
                    "SSL_MISSING_HOST" -> "د SSL/TLS سرور Host پته نه ده لیکل شوې."
                    else -> "تونل وصل نه شو — د خوندیتوب لپاره اکونټ بند پاتې شو."
                }
            )
            if (!detail.isNullOrBlank()) {
                append("\n\n")
                append(detail)
            }
        }
        showLoadingState(
            title = "د خوندیتوب لپاره بند شو",
            body = msg,
            showActions = true,
            progress = 0
        )
    }

    private fun closeAndExit() {
        stopOrbitAnimation()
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
        stopOrbitAnimation()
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

    /** Custom glowing gradient orbital halo ring drawn cleanly at any DPI. */
    private class OrbitalRingDrawable(private val strokePx: Float) : Drawable() {
        private val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokePx
            color = Color.parseColor("#18FFFFFF")
        }
        private val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            strokeWidth = strokePx
            strokeCap = Paint.Cap.ROUND
        }
        private val rect = RectF()

        override fun draw(canvas: Canvas) {
            val b = bounds
            val inset = strokePx + 2f
            rect.set(b.left + inset, b.top + inset, b.right - inset, b.bottom - inset)
            val cx = rect.centerX()
            val cy = rect.centerY()
            arcPaint.shader = SweepGradient(
                cx,
                cy,
                intArrayOf(
                    Color.TRANSPARENT,
                    Color.parseColor("#38BDF8"),
                    Color.parseColor("#34D399"),
                    Color.parseColor("#BEF264")
                ),
                floatArrayOf(0f, 0.35f, 0.72f, 1f)
            )
            canvas.drawOval(rect, bgPaint)
            canvas.drawArc(rect, -90f, 250f, false, arcPaint)
        }

        override fun setAlpha(alpha: Int) {
            arcPaint.alpha = alpha
        }

        override fun setColorFilter(colorFilter: ColorFilter?) {
            arcPaint.colorFilter = colorFilter
        }

        @Deprecated("Deprecated in Java")
        override fun getOpacity(): Int = PixelFormat.TRANSLUCENT
    }

    companion object {
        const val EXTRA_ACCOUNT_JSON = "account_json"
        const val EXTRA_ACCOUNT_ID = "account_id"
        const val EXTRA_ACCOUNT_NAME = "account_name"
        const val EXTRA_ACCOUNT_COLOR = "account_color"
    }
}
