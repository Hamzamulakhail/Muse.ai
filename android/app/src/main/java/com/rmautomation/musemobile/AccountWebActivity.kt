package com.rmautomation.musemobile

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.content.res.ColorStateList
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
import android.webkit.WebStorage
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
import org.json.JSONArray
import org.json.JSONObject
import java.util.Collections
import java.util.concurrent.Executors

/**
 * Isolated full-screen browser Activity for a single account.
 * Guarantees 100% separate sessions across ALL Android WebView versions:
 *  - Newer WebViews: native androidx.webkit ProfileStore + profile.cookieManager isolation.
 *  - Older WebViews without MULTI_PROFILE: encrypted Keystore per-account Cookie + Origin vault
 *    that saves outgoing account cookies, wipes CookieManager/WebStorage cleanly, and restores
 *    only the target account's session before loadUrl().
 *
 * Also enforces strict language separation (pure Pashto or pure English) and a fail-closed
 * tunnel Kill Switch (WG / SSH / SSH+SSL / SSL Proxy).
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
    private var language: String = "ps"
    private var tunnelEnabled: Boolean = false
    private var tunnelBadgeLabel: String = "WG"
    private var proxyApplied: Boolean = false
    private var hasReceivedPageError: Boolean = false
    private var usingMultiProfile: Boolean = false
    private var legacySessionReady: Boolean = false

    private val visitedOrigins: MutableSet<String> = Collections.synchronizedSet(
        LinkedHashSet<String>().apply {
            add("https://muse.ai")
            add("https://www.muse.ai")
            add("https://accounts.google.com")
            add("https://google.com")
            add("https://facebook.com")
            add("https://www.facebook.com")
            add("https://m.facebook.com")
            add("https://auth.meta.com")
            add("https://www.meta.com")
        }
    )

    private fun isEn(): Boolean = language == "en"

    private fun tr(ps: String, en: String): String = if (isEn()) en else ps

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        accountId = intent.getStringExtra(EXTRA_ACCOUNT_ID) ?: ""
        accountJsonRaw = intent.getStringExtra(EXTRA_ACCOUNT_JSON) ?: "{}"
        language = if (intent.getStringExtra(EXTRA_LANGUAGE) == "en") "en" else "ps"
        val accountName = intent.getStringExtra(EXTRA_ACCOUNT_NAME) ?: tr("حساب", "Account")
        val accountColor = intent.getStringExtra(EXTRA_ACCOUNT_COLOR) ?: "#0EA5E9"
        accountJson = try { JSONObject(accountJsonRaw) } catch (_: Exception) { JSONObject() }
        val tunnelObj = accountJson.optJSONObject("tunnel")
        tunnelEnabled = tunnelObj?.optBoolean("enabled", false) ?: false
        tunnelBadgeLabel = when (tunnelObj?.optString("mode", "wireguard")) {
            "ssh" -> "SSH"
            "ssl" -> if (tunnelObj.optString("sslSubMode", "ssh-ssl") == "ssl-proxy") "SSL" else "SSH+SSL"
            else -> "WG"
        }
        usingMultiProfile = WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)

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
            layoutDirection = if (isEn()) View.LAYOUT_DIRECTION_LTR else View.LAYOUT_DIRECTION_RTL
            setBackgroundColor(Color.parseColor("#06090D"))
        }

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

        val backBtn = makeVectorButton(R.drawable.ic_arrow_back, tr("شاته", "Back")) {
            closeAndExit()
        }
        if (!isEn()) {
            backBtn.rotation = 180f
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

        reloadButton = makeVectorButton(R.drawable.ic_refresh, tr("بیا لوډول", "Reload")) {
            reloadButton.animate().rotationBy(360f).setDuration(420).setInterpolator(DecelerateInterpolator()).start()
            val wv = accountWebView
            if (wv != null) {
                hasReceivedPageError = false
                showLoadingState(
                    title = tr("بیا لوډېږي...", "Reloading..."),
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

        rootContainer = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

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
            text = if (tunnelEnabled) {
                tr("$tunnelBadgeLabel تونل وصلېږي...", "Connecting $tunnelBadgeLabel...")
            } else {
                tr("muse.ai خلاصېږي...", "Opening muse.ai...")
            }
            setTextColor(Color.WHITE)
            textSize = 17f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            gravity = Gravity.CENTER
            setPadding(0, dp(20), 0, dp(6))
        }
        loadingCard.addView(loadingTitle)

        loadingBody = TextView(this).apply {
            text = if (tunnelEnabled) {
                tr(
                    "د اتصال تر تایید پورې اکونټ بند پاتې کېږي.",
                    "Account stays locked offline until tunnel connects."
                )
            } else {
                tr(
                    "جلا خوندي پروفایل چمتو کېږي...",
                    "Preparing isolated session profile..."
                )
            }
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 12.5f
            gravity = Gravity.CENTER
            setLineSpacing(dpF(2f), 1.15f)
        }
        loadingCard.addView(loadingBody)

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
            text = tr("بیا هڅه", "Retry")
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
            text = tr("شاته", "Back")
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
                title = tr("muse.ai خلاصېږي...", "Opening muse.ai..."),
                body = tr("بیا هڅه روانه ده...", "Retrying connection..."),
                showActions = false,
                progress = 20
            )
            wv.loadUrl("https://muse.ai")
        } else {
            showLoadingState(
                title = if (tunnelEnabled) {
                    tr("$tunnelBadgeLabel تونل وصلېږي...", "Connecting $tunnelBadgeLabel...")
                } else {
                    tr("muse.ai خلاصېږي...", "Opening muse.ai...")
                },
                body = if (tunnelEnabled) {
                    tr(
                        "د اتصال تر تایید پورې اکونټ بند پاتې کېږي.",
                        "Account stays locked offline until tunnel connects."
                    )
                } else {
                    tr(
                        "جلا خوندي پروفایل چمتو کېږي...",
                        "Preparing isolated session profile..."
                    )
                },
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
            showBlockedError(
                "FAILED",
                tr(
                    "دا موبایل د تونل جلا کولو ملاتړ نه کوي.",
                    "WebView proxy isolation is unavailable on this device."
                )
            )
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
                loadingTitle.text = tr("muse.ai خلاصېږي...", "Opening muse.ai...")
                loadingBody.text = tr("$modeLabel تونل وصل شو ✓", "$modeLabel tunnel connected ✓")
                updateProgressBars(52)
                AppRuntime.publishTunnelEvent(
                    JSONObject()
                        .put("accountId", accountId)
                        .put("isOpen", true)
                        .put("status", "connected")
                        .put("errorCode", JSONObject.NULL)
                )
                prepareIsolatedSessionThenMount()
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
            prepareIsolatedSessionThenMount()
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

    /**
     * Guarantees every account opens inside its own isolated cookie & storage state,
     * even on older Android WebViews where MULTI_PROFILE is unavailable.
     */
    private fun prepareIsolatedSessionThenMount() {
        if (usingMultiProfile) {
            mountIsolatedWebView()
            return
        }

        val cm = CookieManager.getInstance()
        val previousId = vault.getLastLegacyAccountId()
        if (previousId != null && previousId != accountId) {
            // Save the outgoing account's live cookies before switching!
            saveCurrentLegacySession(previousId, cm)
            // Wipe ALL default WebView cookies & storage so zero session bleeds across accounts.
            cm.removeAllCookies {
                cm.flush()
                WebStorage.getInstance().deleteAllData()
                restoreLegacySessionForCurrentAccount(cm) {
                    vault.setLastLegacyAccountId(accountId)
                    legacySessionReady = true
                    mountIsolatedWebView()
                }
            }
        } else {
            if (previousId == null) {
                // First time isolating a new account on a legacy WebView: wipe any leftover global cookies.
                cm.removeAllCookies {
                    cm.flush()
                    WebStorage.getInstance().deleteAllData()
                    restoreLegacySessionForCurrentAccount(cm) {
                        vault.setLastLegacyAccountId(accountId)
                        legacySessionReady = true
                        mountIsolatedWebView()
                    }
                }
            } else {
                // Same account reopened: keep live storage and just ensure visited origins load.
                loadSavedOriginsIntoMemory(accountId)
                legacySessionReady = true
                mountIsolatedWebView()
            }
        }
    }

    private fun recordOriginFromUrl(rawUrl: String?) {
        if (rawUrl.isNullOrBlank()) return
        try {
            val uri = android.net.Uri.parse(rawUrl)
            val scheme = uri.scheme?.lowercase() ?: return
            val host = uri.host?.lowercase() ?: return
            if (scheme == "https" || scheme == "http") {
                visitedOrigins.add("$scheme://$host")
            }
        } catch (_: Exception) {
            // Ignore malformed URLs.
        }
    }

    private fun loadSavedOriginsIntoMemory(targetId: String) {
        val raw = vault.loadLegacySession(targetId) ?: return
        try {
            val json = JSONObject(raw)
            val originsArr = json.optJSONArray("origins") ?: return
            for (i in 0 until originsArr.length()) {
                val origin = originsArr.optString(i, "")
                if (origin.startsWith("http")) visitedOrigins.add(origin)
            }
        } catch (_: Exception) {
            // Ignore parse errors.
        }
    }

    private fun saveCurrentLegacySession(targetId: String, cm: CookieManager) {
        try {
            cm.flush()
            val originsToSave = LinkedHashSet<String>()
            val existingRaw = vault.loadLegacySession(targetId)
            val cookiesObj = JSONObject()
            if (existingRaw != null) {
                try {
                    val prev = JSONObject(existingRaw)
                    prev.optJSONArray("origins")?.let { arr ->
                        for (i in 0 until arr.length()) {
                            val o = arr.optString(i, "")
                            if (o.startsWith("http")) originsToSave.add(o)
                        }
                    }
                    prev.optJSONObject("cookies")?.let { prevCookies ->
                        val keys = prevCookies.keys()
                        while (keys.hasNext()) {
                            val k = keys.next()
                            cookiesObj.put(k, prevCookies.optString(k, ""))
                        }
                    }
                } catch (_: Exception) {
                    // Start clean on corrupt payload.
                }
            }
            if (targetId == accountId) {
                originsToSave.addAll(visitedOrigins)
            } else {
                originsToSave.add("https://muse.ai")
                originsToSave.add("https://www.muse.ai")
                originsToSave.add("https://accounts.google.com")
                originsToSave.add("https://facebook.com")
                originsToSave.add("https://auth.meta.com")
            }

            val originsArr = JSONArray()
            for (origin in originsToSave) {
                originsArr.put(origin)
                val cookieStr = cm.getCookie(origin)
                if (!cookieStr.isNullOrBlank()) {
                    cookiesObj.put(origin, cookieStr)
                }
            }
            val payload = JSONObject()
                .put("origins", originsArr)
                .put("cookies", cookiesObj)
            vault.saveLegacySession(targetId, payload.toString())
        } catch (_: Exception) {
            // Never crash on session snapshot save.
        }
    }

    private fun restoreLegacySessionForCurrentAccount(cm: CookieManager, onDone: () -> Unit) {
        val raw = vault.loadLegacySession(accountId)
        if (raw.isNullOrBlank()) {
            onDone()
            return
        }
        try {
            val json = JSONObject(raw)
            json.optJSONArray("origins")?.let { arr ->
                for (i in 0 until arr.length()) {
                    val o = arr.optString(i, "")
                    if (o.startsWith("http")) visitedOrigins.add(o)
                }
            }
            val cookiesObj = json.optJSONObject("cookies")
            if (cookiesObj != null) {
                val keys = cookiesObj.keys()
                while (keys.hasNext()) {
                    val origin = keys.next()
                    val header = cookiesObj.optString(origin, "")
                    if (header.isNotBlank()) {
                        for (part in header.split(";")) {
                            val pair = part.trim()
                            if (pair.contains("=")) {
                                cm.setCookie(origin, pair)
                            }
                        }
                    }
                }
                cm.flush()
            }
        } catch (_: Exception) {
            // Start fresh on parse error.
        }
        onDone()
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

            if (usingMultiProfile) {
                val profileName = "muse_account_$accountId"
                val profile = ProfileStore.getInstance().getOrCreateProfile(profileName)
                WebViewCompat.setProfile(this, profileName)
                profile.cookieManager.setAcceptThirdPartyCookies(this, true)
            } else {
                clearCache(true)
                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val urlStr = request?.url?.toString()
                    recordOriginFromUrl(urlStr)
                    val scheme = request?.url?.scheme?.lowercase() ?: return true
                    return scheme != "https" && scheme != "http"
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    recordOriginFromUrl(url)
                    if (!usingMultiProfile && legacySessionReady) {
                        saveCurrentLegacySession(accountId, CookieManager.getInstance())
                    }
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
                        val desc = error?.description?.toString() ?: tr("د اتصال تېروتنه", "Connection error")
                        showLoadingState(
                            title = tr("پاڼه خلاصه نه شوه", "Could not load page"),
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
                    "NO_CONFIG" -> tr(
                        "د WireGuard فایل (.conf) نشته.",
                        "WireGuard config file (.conf) is missing."
                    )
                    "SSH_MISSING_HOST" -> tr(
                        "د SSH سرور پته نه ده لیکل شوې.",
                        "SSH server host is required."
                    )
                    "SSL_MISSING_HOST" -> tr(
                        "د SSL/TLS سرور پته نه ده لیکل شوې.",
                        "SSL/TLS server host is required."
                    )
                    else -> tr(
                        "تونل وصل نه شو — د خوندیتوب لپاره اکونټ بند پاتې شو.",
                        "Tunnel failed — account stayed closed for safety."
                    )
                }
            )
            if (!detail.isNullOrBlank()) {
                append("\n\n")
                append(detail)
            }
        }
        showLoadingState(
            title = tr("د خوندیتوب لپاره بند شو", "Blocked by Kill Switch"),
            body = msg,
            showActions = true,
            progress = 0
        )
    }

    private fun persistLegacyCookiesIfNeeded() {
        if (!usingMultiProfile && legacySessionReady) {
            saveCurrentLegacySession(accountId, CookieManager.getInstance())
        }
    }

    override fun onPause() {
        persistLegacyCookiesIfNeeded()
        super.onPause()
    }

    private fun closeAndExit() {
        persistLegacyCookiesIfNeeded()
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
        persistLegacyCookiesIfNeeded()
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
        const val EXTRA_LANGUAGE = "app_language"
    }
}
