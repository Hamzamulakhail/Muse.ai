package com.rmautomation.musemobile

import android.animation.ObjectAnimator
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.AlertDialog
import android.app.DownloadManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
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
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.webkit.CookieManager
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageButton
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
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
 * Designed for full Chrome / Muse desktop parity:
 *  - Real stacked child popup WebViews (onCreateWindow / onCloseWindow) sharing the exact same
 *    isolated account session so OAuth connectors, settings dialogs, and target=_blank links work.
 *  - Locked LTR web viewport so Pashto RTL native chrome never flips or hides muse.ai's sidebar.
 *  - Clean Chrome User-Agent (strips "; wv" and "Version/x.y") plus a 1-tap Desktop/Mobile toggle
 *    (saved per account) so users can use mobile drawer mode or full desktop pinned sidebar mode.
 *  - Full JS dialogs (alert/confirm/prompt), file chooser uploads, fullscreen media, IME insets,
 *    and HTTP(S) + about:blank navigation handling.
 *  - Guarantees 100% separate sessions across ALL Android WebView versions:
 *      * Newer WebViews: native androidx.webkit ProfileStore + profile.cookieManager isolation.
 *      * Older WebViews: AES-256-GCM encrypted Keystore per-account Cookie + Origin vault.
 */
class AccountWebActivity : AppCompatActivity() {

    private data class PopupWindowHolder(
        val container: LinearLayout,
        val webView: WebView,
        val titleView: TextView
    )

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
    private lateinit var modeToggleButton: ImageButton

    private var orbitAnimator: ObjectAnimator? = null
    private var accountWebView: WebView? = null
    private val popupStack: MutableList<PopupWindowHolder> = mutableListOf()

    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var customViewContainer: FrameLayout? = null

    private var pendingFileCallback: ValueCallback<Array<Uri>>? = null
    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = pendingFileCallback
        pendingFileCallback = null
        if (callback == null) return@registerForActivityResult
        if (result.resultCode != RESULT_OK || result.data == null) {
            callback.onReceiveValue(null)
            return@registerForActivityResult
        }
        val data = result.data!!
        val uris = mutableListOf<Uri>()
        val clip = data.clipData
        if (clip != null && clip.itemCount > 0) {
            for (i in 0 until clip.itemCount) {
                clip.getItemAt(i)?.uri?.let { uris.add(it) }
            }
        } else {
            data.data?.let { uris.add(it) }
        }
        callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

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
    private var desktopMode: Boolean = false
    private var defaultUserAgent: String = ""
    private var chromiumMajor: Int = 0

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

    private fun prefs() = getSharedPreferences("muse_browser_prefs", Context.MODE_PRIVATE)

    private fun loadDesktopPref(): Boolean = prefs().getBoolean("desktop_$accountId", false)

    private fun saveDesktopPref(enabled: Boolean) {
        prefs().edit().putBoolean("desktop_$accountId", enabled).apply()
    }

    private fun cleanMobileUserAgent(base: String): String {
        return base
            .replace("; wv", "")
            .replace(Regex("\\s*Version/\\d+(?:\\.\\d+)*"), "")
            .replace(Regex("\\s{2,}"), " ")
            .trim()
    }

    private fun desktopUserAgent(base: String): String {
        val chromeMatch = Regex("Chrome/([0-9.]+)").find(base)
        val chromeVer = chromeMatch?.groupValues?.getOrNull(1) ?: "131.0.0.0"
        return "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/$chromeVer Safari/537.36"
    }

    private fun activeUserAgent(): String {
        val base = defaultUserAgent.ifBlank {
            try { WebSettings.getDefaultUserAgent(this) } catch (_: Exception) { "" }
        }
        return if (desktopMode) desktopUserAgent(base) else cleanMobileUserAgent(base)
    }

    private fun profileNameForAccount(): String = "muse_account_$accountId"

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
        desktopMode = loadDesktopPref()
        defaultUserAgent = try { WebSettings.getDefaultUserAgent(this) } catch (_: Exception) { "" }

        vault = SecureVault(applicationContext)
        tunnelManager = AppRuntime.getOrCreateTunnelManager(applicationContext, vault)

        buildChromeUi(accountName, accountColor)
        startProtectedSession()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (customView != null) {
                    hideCustomView()
                    return
                }
                val topPopup = popupStack.lastOrNull()
                if (topPopup != null) {
                    if (topPopup.webView.canGoBack()) {
                        topPopup.webView.goBack()
                    } else {
                        closePopup(topPopup)
                    }
                    return
                }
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
            // Keep outer wrapper LTR so web content / sidebars never flip off-screen in Pashto mode;
            // native topBar explicitly mirrors itself according to app language.
            layoutDirection = View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(Color.parseColor("#06090D"))
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = if (isEn()) View.LAYOUT_DIRECTION_LTR else View.LAYOUT_DIRECTION_RTL
            setBackgroundColor(Color.parseColor("#0B1017"))
            setPadding(dp(12), dp(8), dp(12), dp(8))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(58)
            )
        }

        val backBtn = makeVectorButton(R.drawable.ic_arrow_back, tr("شاته", "Back")) {
            val topPopup = popupStack.lastOrNull()
            if (topPopup != null) {
                closePopup(topPopup)
            } else {
                closeAndExit()
            }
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
                marginStart = dp(10)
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
            setPadding(dp(8), dp(4), dp(8), dp(4))
            background = GradientDrawable().apply {
                cornerRadius = dpF(99f)
                setColor(Color.parseColor("#2410B981"))
                setStroke(dp(1), Color.parseColor("#6634D399"))
            }
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                marginEnd = dp(8)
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

        modeToggleButton = makeVectorButton(
            if (desktopMode) R.drawable.ic_mobile else R.drawable.ic_desktop,
            if (desktopMode) tr("موبایل حالت", "Mobile view") else tr("کمپیوټر حالت", "Desktop view")
        ) {
            toggleDesktopMode()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(dp(38), dp(38)).apply {
                marginEnd = dp(8)
            }
        }
        topBar.addView(modeToggleButton)

        reloadButton = makeVectorButton(R.drawable.ic_refresh, tr("بیا لوډول", "Reload")) {
            reloadButton.animate().rotationBy(360f).setDuration(420).setInterpolator(DecelerateInterpolator()).start()
            val target = popupStack.lastOrNull()?.webView ?: accountWebView
            if (target != null) {
                hasReceivedPageError = false
                if (target === accountWebView) {
                    showLoadingState(
                        title = tr("بیا لوډېږي...", "Reloading..."),
                        body = target.url ?: "https://muse.ai",
                        showActions = false,
                        progress = 18
                    )
                }
                target.reload()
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
            layoutDirection = View.LAYOUT_DIRECTION_LTR
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        loadingOverlay = FrameLayout(this).apply {
            layoutDirection = if (isEn()) View.LAYOUT_DIRECTION_LTR else View.LAYOUT_DIRECTION_RTL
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
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            view.setPadding(
                bars.left,
                bars.top,
                bars.right,
                maxOf(bars.bottom, ime.bottom)
            )
            insets
        }
        setContentView(outer)
        startOrbitAnimation()
    }

    private fun toggleDesktopMode() {
        desktopMode = !desktopMode
        saveDesktopPref(desktopMode)
        modeToggleButton.setImageResource(if (desktopMode) R.drawable.ic_mobile else R.drawable.ic_desktop)
        modeToggleButton.contentDescription = if (desktopMode) {
            tr("موبایل حالت", "Mobile view")
        } else {
            tr("کمپیوټر حالت", "Desktop view")
        }
        val msg = if (desktopMode) {
            tr("کمپیوټر حالت فعال شو", "Desktop view enabled")
        } else {
            tr("موبایل حالت فعال شو", "Mobile view enabled")
        }
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()

        val ua = activeUserAgent()
        accountWebView?.let { wv ->
            wv.settings.userAgentString = ua
            wv.settings.useWideViewPort = true
            wv.settings.loadWithOverviewMode = true
            hasReceivedPageError = false
            showLoadingState(
                title = if (desktopMode) tr("کمپیوټر بڼه لوډېږي...", "Loading desktop view...") else tr("موبایل بڼه لوډېږي...", "Loading mobile view..."),
                body = wv.url ?: "https://muse.ai",
                showActions = false,
                progress = 20
            )
            wv.reload()
        }
        popupStack.forEach { it.webView.settings.userAgentString = ua }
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
            .setDuration(160)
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
            wv.loadUrl(wv.url ?: "https://muse.ai")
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
    private fun wipeExternalOriginsOnly() {
        val storage = WebStorage.getInstance()
        val origins = LinkedHashSet<String>(visitedOrigins).apply {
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
        for (origin in origins) {
            // NEVER touch appassets.androidplatform.net — that belongs to the launcher UI.
            if (origin.contains("appassets.androidplatform.net")) continue
            try {
                storage.deleteOrigin(origin)
            } catch (_: Exception) {
                // Ignore missing origins.
            }
        }
    }

    private fun prepareIsolatedSessionThenMount() {
        if (chromiumMajor == 0) {
            chromiumMajor = try {
                val pkg = WebViewCompat.getCurrentWebViewPackage(this)
                val ver = pkg?.versionName ?: ""
                Regex("^(\\d+)").find(ver)?.groupValues?.getOrNull(1)?.toIntOrNull()
                    ?: Regex("Chrome/(\\d+)").find(defaultUserAgent)?.groupValues?.getOrNull(1)?.toIntOrNull()
                    ?: 0
            } catch (_: Exception) {
                0
            }
        }
        if (usingMultiProfile) {
            mountIsolatedWebView()
            return
        }

        val cm = CookieManager.getInstance()
        val previousId = vault.getLastLegacyAccountId()
        if (previousId != null && previousId != accountId) {
            saveCurrentLegacySession(previousId, cm)
            cm.removeAllCookies {
                cm.flush()
                wipeExternalOriginsOnly()
                restoreLegacySessionForCurrentAccount(cm) {
                    vault.setLastLegacyAccountId(accountId)
                    legacySessionReady = true
                    mountIsolatedWebView()
                }
            }
        } else if (previousId == null) {
            cm.removeAllCookies {
                cm.flush()
                wipeExternalOriginsOnly()
                restoreLegacySessionForCurrentAccount(cm) {
                    vault.setLastLegacyAccountId(accountId)
                    legacySessionReady = true
                    mountIsolatedWebView()
                }
            }
        } else {
            loadSavedOriginsIntoMemory(accountId)
            legacySessionReady = true
            mountIsolatedWebView()
        }
    }

    private fun recordOriginFromUrl(rawUrl: String?) {
        if (rawUrl.isNullOrBlank()) return
        try {
            val uri = Uri.parse(rawUrl)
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

    private fun activeCookieManager(): CookieManager {
        return if (usingMultiProfile) {
            ProfileStore.getInstance().getOrCreateProfile(profileNameForAccount()).cookieManager
        } else {
            CookieManager.getInstance()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureIsolatedWebView(webView: WebView, isPopup: Boolean) {
        webView.layoutDirection = View.LAYOUT_DIRECTION_LTR
        webView.setBackgroundColor(Color.parseColor("#06090D"))
        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.isVerticalScrollBarEnabled = false
        webView.isHorizontalScrollBarEnabled = false

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            javaScriptCanOpenWindowsAutomatically = true
            setSupportMultipleWindows(true)
            loadWithOverviewMode = true
            useWideViewPort = true
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            textZoom = 100
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = false
            allowContentAccess = true
            allowFileAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = activeUserAgent()
        }

        if (usingMultiProfile) {
            val profileName = profileNameForAccount()
            val profile = ProfileStore.getInstance().getOrCreateProfile(profileName)
            WebViewCompat.setProfile(webView, profileName)
            profile.cookieManager.setAcceptCookie(true)
            profile.cookieManager.setAcceptThirdPartyCookies(webView, true)
        } else {
            val cm = CookieManager.getInstance()
            cm.setAcceptCookie(true)
            cm.setAcceptThirdPartyCookies(webView, true)
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            handleDownload(url, userAgent, contentDisposition, mimetype)
        }
    }

    private fun handleDownload(
        url: String?,
        userAgent: String?,
        contentDisposition: String?,
        mimetype: String?
    ) {
        if (url.isNullOrBlank()) return
        if (!url.startsWith("https://") && !url.startsWith("http://")) return
        if (tunnelEnabled) {
            Toast.makeText(
                this,
                tr(
                    "د خوندیتوب لپاره ډاونلوډ په تونل حالت کې بند دی.",
                    "Direct downloads are blocked while tunnel Kill Switch is active."
                ),
                Toast.LENGTH_SHORT
            ).show()
            return
        }
        try {
            val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
            val req = DownloadManager.Request(Uri.parse(url)).apply {
                setTitle(fileName)
                setMimeType(mimetype)
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                activeCookieManager().getCookie(url)?.let { cookie ->
                    addRequestHeader("Cookie", cookie)
                }
                if (!userAgent.isNullOrBlank()) {
                    addRequestHeader("User-Agent", userAgent)
                }
            }
            val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            dm.enqueue(req)
            Toast.makeText(
                this,
                tr("ډاونلوډ پیل شو: $fileName", "Download started: $fileName"),
                Toast.LENGTH_SHORT
            ).show()
        } catch (_: Exception) {
            Toast.makeText(
                this,
                tr("فایل ډاونلوډ نه شو.", "Could not start download."),
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    private fun createChromeClient(popupHolder: PopupWindowHolder?): WebChromeClient {
        return object : WebChromeClient() {
            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                super.onProgressChanged(view, newProgress)
                if (popupHolder == null) {
                    val mapped = if (tunnelEnabled) 45 + ((newProgress * 55) / 100) else newProgress
                    updateProgressBars(mapped)
                    if (newProgress >= 60) {
                        fadeOutLoadingOverlay()
                    }
                }
            }

            override fun onReceivedTitle(view: WebView?, title: String?) {
                super.onReceivedTitle(view, title)
                if (popupHolder != null && !title.isNullOrBlank()) {
                    popupHolder.titleView.text = title
                }
            }

            override fun onCreateWindow(
                view: WebView?,
                isDialog: Boolean,
                isUserGesture: Boolean,
                resultMsg: Message?
            ): Boolean {
                val transport = resultMsg?.obj as? WebView.WebViewTransport ?: return false
                val popup = openPopupWindow()
                transport.webView = popup.webView
                resultMsg.sendToTarget()
                return true
            }

            override fun onCloseWindow(window: WebView?) {
                val holder = popupStack.firstOrNull { it.webView === window }
                if (holder != null) {
                    closePopup(holder)
                }
            }

            override fun onJsAlert(
                view: WebView?,
                url: String?,
                message: String?,
                result: JsResult?
            ): Boolean {
                if (isFinishing || isDestroyed) {
                    result?.cancel()
                    return true
                }
                try {
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle("muse.ai")
                        .setMessage(message ?: "")
                        .setPositiveButton(tr("سمه ده", "OK")) { _, _ -> result?.confirm() }
                        .setOnCancelListener { result?.cancel() }
                        .show()
                } catch (_: Exception) {
                    result?.cancel()
                }
                return true
            }

            override fun onJsConfirm(
                view: WebView?,
                url: String?,
                message: String?,
                result: JsResult?
            ): Boolean {
                if (isFinishing || isDestroyed) {
                    result?.cancel()
                    return true
                }
                try {
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle("muse.ai")
                        .setMessage(message ?: "")
                        .setPositiveButton(tr("هو", "OK")) { _, _ -> result?.confirm() }
                        .setNegativeButton(tr("لغوه", "Cancel")) { _, _ -> result?.cancel() }
                        .setOnCancelListener { result?.cancel() }
                        .show()
                } catch (_: Exception) {
                    result?.cancel()
                }
                return true
            }

            override fun onJsPrompt(
                view: WebView?,
                url: String?,
                message: String?,
                defaultValue: String?,
                result: JsPromptResult?
            ): Boolean {
                if (isFinishing || isDestroyed) {
                    result?.cancel()
                    return true
                }
                try {
                    val input = EditText(this@AccountWebActivity).apply {
                        setText(defaultValue ?: "")
                    }
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle("muse.ai")
                        .setMessage(message ?: "")
                        .setView(input)
                        .setPositiveButton(tr("سمه ده", "OK")) { _, _ ->
                            result?.confirm(input.text?.toString() ?: "")
                        }
                        .setNegativeButton(tr("لغوه", "Cancel")) { _, _ -> result?.cancel() }
                        .setOnCancelListener { result?.cancel() }
                        .show()
                } catch (_: Exception) {
                    result?.cancel()
                }
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                pendingFileCallback?.onReceiveValue(null)
                pendingFileCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: ActivityNotFoundException) {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = null
                    false
                } catch (_: Exception) {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = null
                    false
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val allowed = request.resources.filter {
                    it == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID
                }.toTypedArray()
                if (allowed.isNotEmpty()) {
                    request.grant(allowed)
                } else {
                    request.deny()
                }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) {
                    callback?.onCustomViewHidden()
                    return
                }
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                val wrapper = FrameLayout(this@AccountWebActivity).apply {
                    setBackgroundColor(Color.BLACK)
                    addView(
                        view,
                        FrameLayout.LayoutParams(
                            ViewGroup.LayoutParams.MATCH_PARENT,
                            ViewGroup.LayoutParams.MATCH_PARENT
                        )
                    )
                }
                customViewContainer = wrapper
                rootContainer.addView(
                    wrapper,
                    FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                )
            }

            override fun onHideCustomView() {
                hideCustomView()
            }
        }
    }

    private fun hideCustomView() {
        customViewContainer?.let { rootContainer.removeView(it) }
        customViewContainer = null
        customView = null
        try {
            customViewCallback?.onCustomViewHidden()
        } catch (_: Exception) {
            // Ignore.
        }
        customViewCallback = null
    }

    private fun createWebViewClient(popupHolder: PopupWindowHolder?): WebViewClient {
        return object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url ?: return true
                val urlStr = url.toString()
                if (urlStr == "about:blank" || urlStr.isEmpty()) {
                    return false
                }
                recordOriginFromUrl(urlStr)
                val scheme = url.scheme?.lowercase() ?: return true
                return scheme != "https" && scheme != "http"
            }

            override fun onPageCommitVisible(view: WebView?, url: String?) {
                super.onPageCommitVisible(view, url)
                if (popupHolder == null) {
                    updateProgressBars(78)
                    fadeOutLoadingOverlay()
                }
                if (chromiumMajor in 1..107 && view != null) {
                    view.evaluateJavascript(
                        "(function(){if(document.getElementById('muse-old-wv-fix'))return;var s=document.createElement('style');s.id='muse-old-wv-fix';s.textContent='html,body,#root,#__next{min-height:100vh!important;height:100%!important;}[class*=\"h-dvh\"],[class*=\"min-h-dvh\"],[class*=\"h-svh\"]{min-height:100vh!important;height:100vh!important;}';(document.head||document.documentElement).appendChild(s);})();",
                        null
                    )
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                recordOriginFromUrl(url)
                if (chromiumMajor in 1..107 && view != null) {
                    view.evaluateJavascript(
                        "(function(){if(document.getElementById('muse-old-wv-fix'))return;var s=document.createElement('style');s.id='muse-old-wv-fix';s.textContent='html,body,#root,#__next{min-height:100vh!important;height:100%!important;}[class*=\"h-dvh\"],[class*=\"min-h-dvh\"],[class*=\"h-svh\"]{min-height:100vh!important;height:100vh!important;}';(document.head||document.documentElement).appendChild(s);})();",
                        null
                    )
                }
                if (popupHolder != null) {
                    val host = try { Uri.parse(url).host } catch (_: Exception) { null }
                    if (!host.isNullOrBlank() && popupHolder.titleView.text.isNullOrBlank()) {
                        popupHolder.titleView.text = host
                    }
                } else {
                    updateProgressBars(100)
                    fadeOutLoadingOverlay()
                }
                val cmSnapshot = try { activeCookieManager() } catch (_: Exception) { null }
                val shouldSaveLegacy = !usingMultiProfile && legacySessionReady
                val currentId = accountId
                worker.execute {
                    try {
                        cmSnapshot?.flush()
                        if (shouldSaveLegacy && cmSnapshot != null) {
                            saveCurrentLegacySession(currentId, cmSnapshot)
                        }
                    } catch (_: Exception) {
                        // Ignore background flush errors.
                    }
                }
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (popupHolder == null && request?.isForMainFrame == true) {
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
    }

    private fun openPopupWindow(): PopupWindowHolder {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutDirection = View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(Color.parseColor("#06090D"))
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }

        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutDirection = if (isEn()) View.LAYOUT_DIRECTION_LTR else View.LAYOUT_DIRECTION_RTL
            setBackgroundColor(Color.parseColor("#0F1520"))
            setPadding(dp(10), dp(6), dp(10), dp(6))
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                dp(50)
            )
        }

        val titleView = TextView(this).apply {
            text = tr("کړکۍ", "Window")
            setTextColor(Color.WHITE)
            textSize = 14f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
                marginStart = dp(10)
                marginEnd = dp(10)
            }
        }

        val popupWebView = WebView(this)
        val holder = PopupWindowHolder(container, popupWebView, titleView)

        val backBtn = makeVectorButton(R.drawable.ic_arrow_back, tr("شاته", "Back")) {
            if (popupWebView.canGoBack()) {
                popupWebView.goBack()
            } else {
                closePopup(holder)
            }
        }.apply {
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34))
            setPadding(dp(7), dp(7), dp(7), dp(7))
            if (!isEn()) rotation = 180f
        }

        val closeBtn = makeVectorButton(R.drawable.ic_close, tr("بندول", "Close")) {
            closePopup(holder)
        }.apply {
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34))
            setPadding(dp(7), dp(7), dp(7), dp(7))
        }

        header.addView(backBtn)
        header.addView(titleView)
        header.addView(closeBtn)

        val divider = View(this).apply {
            setBackgroundColor(Color.parseColor("#1FFFFFFF"))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(1))
        }

        configureIsolatedWebView(popupWebView, isPopup = true)
        popupWebView.webViewClient = createWebViewClient(holder)
        popupWebView.webChromeClient = createChromeClient(holder)

        container.addView(header)
        container.addView(divider)
        container.addView(
            popupWebView,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        popupStack.add(holder)
        rootContainer.addView(container)
        popupWebView.requestFocus()
        return holder
    }

    private fun closePopup(holder: PopupWindowHolder) {
        if (!popupStack.remove(holder)) return
        try {
            holder.webView.stopLoading()
            rootContainer.removeView(holder.container)
            holder.webView.destroy()
        } catch (_: Exception) {
            // Ignore teardown errors.
        }
        activeCookieManager().flush()
        persistLegacyCookiesIfNeeded()
    }

    private fun closeAllPopups() {
        val copy = popupStack.toList()
        for (holder in copy.asReversed()) {
            closePopup(holder)
        }
    }

    private fun mountIsolatedWebView() {
        val webView = WebView(this)
        configureIsolatedWebView(webView, isPopup = false)
        webView.webViewClient = createWebViewClient(popupHolder = null)
        webView.webChromeClient = createChromeClient(popupHolder = null)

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
        try {
            activeCookieManager().flush()
        } catch (_: Exception) {
            // Ignore.
        }
        if (!usingMultiProfile && legacySessionReady) {
            saveCurrentLegacySession(accountId, CookieManager.getInstance())
        }
    }

    override fun onPause() {
        persistLegacyCookiesIfNeeded()
        super.onPause()
    }

    private fun closeAndExit() {
        closeAllPopups()
        hideCustomView()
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
        pendingFileCallback?.onReceiveValue(null)
        pendingFileCallback = null
        closeAllPopups()
        hideCustomView()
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
