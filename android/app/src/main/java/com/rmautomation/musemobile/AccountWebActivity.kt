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
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.view.animation.LinearInterpolator
import android.webkit.URLUtil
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
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject
import org.mozilla.geckoview.AllowOrDeny
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoSessionSettings
import org.mozilla.geckoview.GeckoView
import org.mozilla.geckoview.WebRequestError
import org.mozilla.geckoview.WebResponse
import java.util.concurrent.Executors

/**
 * Isolated full-screen account browser powered by Mozilla GeckoView (Firefox 143 engine).
 * Completely independent of the phone's outdated System WebView / Chrome:
 *  - Modern CSS/JS support (sidebar drawers, oklch/color-mix, dvh, popups, OAuth connectors).
 *  - True native Firefox container isolation per account via contextId (cookies, localStorage,
 *    IndexedDB, and cache are 100% separate on EVERY Android 7+ phone).
 *  - Fail-closed Kill Switch via built-in privileged proxy WebExtension (WG / SSH / SSH+SSL / SSL).
 *  - Stacked child popup GeckoViews sharing the exact same contextId.
 *  - 1-tap Desktop / Mobile view toggle saved per account.
 *  - Full JS alert/confirm/prompt, dropdown choice, and file upload prompt handling.
 *  - Strictly separated pure Pashto or pure English native UI.
 */
class AccountWebActivity : AppCompatActivity() {

    private data class PopupHolder(
        val container: LinearLayout,
        val geckoView: GeckoView,
        val session: GeckoSession,
        val titleView: TextView,
        var canGoBack: Boolean = false
    )

    private lateinit var rootContainer: FrameLayout
    private lateinit var topBarView: LinearLayout
    private lateinit var progressTrackView: FrameLayout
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
    private var mainGeckoView: GeckoView? = null
    private var mainSession: GeckoSession? = null
    private var mainCanGoBack: Boolean = false
    private var mainCurrentUrl: String = MUSE_URL
    private val popupStack: MutableList<PopupHolder> = mutableListOf()

    private var pendingFileResult: GeckoResult<GeckoSession.PromptDelegate.PromptResponse>? = null
    private var pendingFilePrompt: GeckoSession.PromptDelegate.FilePrompt? = null
    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val gr = pendingFileResult
        val fp = pendingFilePrompt
        pendingFileResult = null
        pendingFilePrompt = null
        if (gr == null || fp == null) return@registerForActivityResult
        if (result.resultCode != RESULT_OK || result.data == null) {
            gr.complete(fp.dismiss())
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
        if (uris.isEmpty()) {
            gr.complete(fp.dismiss())
        } else {
            gr.complete(fp.confirm(this, uris.toTypedArray()))
        }
    }

    private lateinit var vault: SecureVault
    private lateinit var tunnelManager: TunnelManager
    private val worker = Executors.newSingleThreadExecutor()

    private var accountId: String = ""
    private var accountJsonRaw: String = "{}"
    private var accountJson: JSONObject = JSONObject()
    private var language: String = "ps"
    private var isTikTok: Boolean = false
    private var homeUrl: String = MUSE_URL
    private var platformHost: String = "muse.ai"
    private var tunnelEnabled: Boolean = false
    private var tunnelBadgeLabel: String = "WG"
    private var hasReceivedPageError: Boolean = false
    private var hasLoadedMainDocument: Boolean = false
    private var lastProgressPercent: Int = -1
    private var ownerToken: Long = 0L
    private var desktopMode: Boolean = false

    private fun isEn(): Boolean = language == "en"

    private fun tr(ps: String, en: String): String = if (isEn()) en else ps

    private fun prefs() = getSharedPreferences("muse_browser_prefs", Context.MODE_PRIVATE)

    private fun loadDesktopPref(): Boolean = prefs().getBoolean("desktop_$accountId", false)

    private fun saveDesktopPref(enabled: Boolean) {
        prefs().edit().putBoolean("desktop_$accountId", enabled).apply()
    }

    private fun currentUaMode(): Int = if (desktopMode) {
        GeckoSessionSettings.USER_AGENT_MODE_DESKTOP
    } else {
        GeckoSessionSettings.USER_AGENT_MODE_MOBILE
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        accountId = intent.getStringExtra(EXTRA_ACCOUNT_ID) ?: ""
        accountJsonRaw = intent.getStringExtra(EXTRA_ACCOUNT_JSON) ?: "{}"
        language = if (intent.getStringExtra(EXTRA_LANGUAGE) == "en") "en" else "ps"
        val accountName = intent.getStringExtra(EXTRA_ACCOUNT_NAME) ?: tr("حساب", "Account")
        val accountColor = intent.getStringExtra(EXTRA_ACCOUNT_COLOR) ?: "#0EA5E9"
        accountJson = try { JSONObject(accountJsonRaw) } catch (_: Exception) { JSONObject() }
        isTikTok = accountJson.optString("platform", "muse") == "tiktok"
        homeUrl = if (isTikTok) TIKTOK_HOME_URL else MUSE_URL
        platformHost = if (isTikTok) "tiktok.com" else "muse.ai"
        mainCurrentUrl = homeUrl
        val tunnelObj = accountJson.optJSONObject("tunnel")
        tunnelEnabled = tunnelObj?.optBoolean("enabled", false) ?: false
        tunnelBadgeLabel = when (tunnelObj?.optString("mode", "wireguard")) {
            "ssh" -> "SSH"
            "ssl" -> if (tunnelObj.optString("sslSubMode", "ssh-ssl") == "ssl-proxy") "SSL" else "SSH+SSL"
            else -> "WG"
        }
        desktopMode = loadDesktopPref()

        ownerToken = GeckoEngine.claimOwner()
        vault = SecureVault(applicationContext)
        tunnelManager = AppRuntime.getOrCreateTunnelManager(applicationContext, vault)

        buildChromeUi(accountName, accountColor)
        startProtectedSession()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val topPopup = popupStack.lastOrNull()
                if (topPopup != null) {
                    if (topPopup.canGoBack) {
                        topPopup.session.goBack()
                    } else {
                        closePopup(topPopup)
                    }
                    return
                }
                val s = mainSession
                if (s != null && mainCanGoBack) {
                    s.goBack()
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
            // Keep outer container LTR so web sidebars never flip off-screen; native topBar mirrors cleanly.
            layoutDirection = View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(Color.parseColor("#06090D"))
        }

        topBarView = LinearLayout(this).apply {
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
        val topBar = topBarView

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

        if (isTikTok) {
            val uploadBtn = makeVectorButton(
                R.drawable.ic_upload,
                tr("ویډیو اپلوډ", "Upload video")
            ) {
                val target = popupStack.lastOrNull()?.session ?: mainSession
                if (target != null) {
                    hasReceivedPageError = false
                    showLoadingState(
                        title = tr("د اپلوډ پاڼه خلاصېږي...", "Opening upload page..."),
                        body = TIKTOK_UPLOAD_URL,
                        showActions = false,
                        progress = 20
                    )
                    target.loadUri(TIKTOK_UPLOAD_URL)
                }
            }.apply {
                background = RippleDrawable(
                    ColorStateList.valueOf(Color.parseColor("#33BEF264")),
                    GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setColor(Color.parseColor("#24A3E635"))
                        setStroke(dp(1), Color.parseColor("#88BEF264"))
                    },
                    GradientDrawable().apply {
                        shape = GradientDrawable.OVAL
                        setColor(Color.WHITE)
                    }
                )
                layoutParams = LinearLayout.LayoutParams(dp(38), dp(38)).apply {
                    marginEnd = dp(8)
                }
            }
            topBar.addView(uploadBtn)
        }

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
            val target = popupStack.lastOrNull()?.session ?: mainSession
            if (target != null) {
                hasReceivedPageError = false
                if (target === mainSession) {
                    showLoadingState(
                        title = tr("بیا لوډېږي...", "Reloading..."),
                        body = mainCurrentUrl,
                        showActions = false,
                        progress = 20
                    )
                }
                target.reload()
            } else {
                retrySession()
            }
        }
        topBar.addView(reloadButton)
        outer.addView(topBar)

        progressTrackView = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#1AFFFFFF"))
            layoutParams = LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(2))
        }
        val progressTrack = progressTrackView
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
                tr("$platformHost خلاصېږي...", "Opening $platformHost...")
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
                    "د جلا Firefox انجن چمتو کېږي...",
                    "Preparing isolated browser engine..."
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
        Toast.makeText(
            this,
            if (desktopMode) tr("کمپیوټر حالت فعال شو", "Desktop view enabled")
            else tr("موبایل حالت فعال شو", "Mobile view enabled"),
            Toast.LENGTH_SHORT
        ).show()

        val mode = currentUaMode()
        mainSession?.let { s ->
            s.settings.userAgentMode = mode
            hasReceivedPageError = false
            showLoadingState(
                title = if (desktopMode) tr("کمپیوټر بڼه لوډېږي...", "Loading desktop view...") else tr("موبایل بڼه لوډېږي...", "Loading mobile view..."),
                body = mainCurrentUrl,
                showActions = false,
                progress = 20
            )
            s.reload()
        }
        popupStack.forEach { it.session.settings.userAgentMode = mode }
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
        if (clamped == lastProgressPercent) return
        lastProgressPercent = clamped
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
        if (isFinishing || isDestroyed) return
        hasReceivedPageError = showActions
        loadingTitle.text = title
        loadingBody.text = body
        actionButtonsRow.visibility = if (showActions) View.VISIBLE else View.GONE
        cardProgressTrack.visibility = if (showActions) View.GONE else View.VISIBLE
        if (showActions) {
            stopOrbitAnimation()
            orbitView.visibility = View.INVISIBLE
        } else {
            lastProgressPercent = -1
            startOrbitAnimation()
            updateProgressBars(progress)
        }
        loadingOverlay.animate().cancel()
        loadingOverlay.alpha = 1f
        loadingOverlay.visibility = View.VISIBLE
    }

    private fun fadeOutLoadingOverlay() {
        if (isFinishing || isDestroyed || hasReceivedPageError || loadingOverlay.visibility != View.VISIBLE) return
        stopOrbitAnimation()
        loadingOverlay.animate()
            .alpha(0f)
            .setDuration(180)
            .withEndAction {
                loadingOverlay.visibility = View.GONE
                loadingOverlay.alpha = 1f
            }
            .start()
    }

    private fun retrySession() {
        hasReceivedPageError = false
        val s = mainSession
        if (s != null) {
            showLoadingState(
                title = tr("$platformHost خلاصېږي...", "Opening $platformHost..."),
                body = tr("بیا هڅه روانه ده...", "Retrying connection..."),
                showActions = false,
                progress = 20
            )
            s.loadUri(mainCurrentUrl.ifBlank { homeUrl })
        } else {
            showLoadingState(
                title = if (tunnelEnabled) {
                    tr("$tunnelBadgeLabel تونل وصلېږي...", "Connecting $tunnelBadgeLabel...")
                } else {
                    tr("$platformHost خلاصېږي...", "Opening $platformHost...")
                },
                body = if (tunnelEnabled) {
                    tr(
                        "د اتصال تر تایید پورې اکونټ بند پاتې کېږي.",
                        "Account stays locked offline until tunnel connects."
                    )
                } else {
                    tr(
                        "د جلا Firefox انجن چمتو کېږي...",
                        "Preparing isolated browser engine..."
                    )
                },
                showActions = false,
                progress = 15
            )
            startProtectedSession()
        }
    }

    private fun startProtectedSession() {
        ownerToken = GeckoEngine.claimOwner()
        // Keep GeckoView fail-closed while initializing tunnel & proxy extension.
        GeckoEngine.applyFailClosedBlock(ownerToken)
        if (!tunnelEnabled) {
            updateProgressBars(25)
            GeckoEngine.applyDirectMode(applicationContext) { ok ->
                runOnUiThread {
                    if (!ok) {
                        showBlockedError(
                            "FAILED",
                            tr(
                                "د انجن شبکه چمتو نه شوه.",
                                "Could not initialize browser proxy engine."
                            )
                        )
                        return@runOnUiThread
                    }
                    AppRuntime.publishTunnelEvent(
                        JSONObject()
                            .put("accountId", accountId)
                            .put("isOpen", true)
                            .put("status", "off")
                            .put("errorCode", JSONObject.NULL)
                    )
                    mountMainGeckoSession()
                }
            }
            return
        }

        updateProgressBars(18)
        worker.execute {
            val result = tunnelManager.startAndVerify(accountJson)
            runOnUiThread {
                when (result) {
                    is TunnelManager.StartResult.Failed -> {
                        GeckoEngine.applyFailClosedBlock(ownerToken)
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
                        GeckoEngine.applyHttpProxy(
                            applicationContext,
                            result.proxyHost,
                            result.proxyPort
                        ) { applied ->
                            runOnUiThread {
                                if (!applied) {
                                    tunnelManager.stopTunnel(accountId)
                                    GeckoEngine.applyFailClosedBlock(ownerToken)
                                    showBlockedError(
                                        "FAILED",
                                        tr(
                                            "په دې انجن کې تونل فعاله نه شو.",
                                            "Could not apply tunnel proxy to browser engine."
                                        )
                                    )
                                    return@runOnUiThread
                                }
                                shieldText.text = result.modeLabel
                                shieldPill.visibility = View.VISIBLE
                                loadingTitle.text = tr("$platformHost خلاصېږي...", "Opening $platformHost...")
                                loadingBody.text = tr("${result.modeLabel} تونل وصل شو ✓", "${result.modeLabel} tunnel connected ✓")
                                updateProgressBars(52)
                                AppRuntime.publishTunnelEvent(
                                    JSONObject()
                                        .put("accountId", accountId)
                                        .put("isOpen", true)
                                        .put("status", "connected")
                                        .put("errorCode", JSONObject.NULL)
                                )
                                mountMainGeckoSession()
                            }
                        }
                    }
                }
            }
        }
    }

    private fun createIsolatedSession(): GeckoSession {
        val settings = GeckoSessionSettings.Builder()
            .contextId(GeckoEngine.contextIdForAccount(accountId))
            .userAgentMode(currentUaMode())
            .useTrackingProtection(false)
            .build()
        return GeckoSession(settings)
    }

    private fun attachDelegates(session: GeckoSession, popupHolder: PopupHolder?) {
        session.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onCanGoBack(session: GeckoSession, canGoBack: Boolean) {
                if (popupHolder != null) {
                    popupHolder.canGoBack = canGoBack
                } else {
                    mainCanGoBack = canGoBack
                }
            }

            override fun onLocationChange(
                session: GeckoSession,
                url: String?,
                perms: List<GeckoSession.PermissionDelegate.ContentPermission>,
                hasUserGesture: Boolean
            ) {
                if (!url.isNullOrBlank()) {
                    if (popupHolder == null) {
                        mainCurrentUrl = url
                    } else if (popupHolder.titleView.text.isNullOrBlank()) {
                        val host = try { Uri.parse(url).host } catch (_: Exception) { null }
                        if (!host.isNullOrBlank()) popupHolder.titleView.text = host
                    }
                }
            }

            override fun onLoadRequest(
                session: GeckoSession,
                request: GeckoSession.NavigationDelegate.LoadRequest
            ): GeckoResult<AllowOrDeny> {
                val uri = request.uri
                if (uri.isNullOrBlank() || uri == "about:blank" || uri == "about:srcdoc") {
                    return GeckoResult.fromValue(AllowOrDeny.ALLOW)
                }
                val scheme = try { Uri.parse(uri).scheme?.lowercase() } catch (_: Exception) { null }
                // Allow standard web & in-page schemes while strictly blocking external app deep-links
                // (tiktok://, snssdk*://, intent://, tel:, mailto:, market://) so real IP never leaks.
                return when (scheme) {
                    "https", "http", "blob", "data", "javascript" -> GeckoResult.fromValue(AllowOrDeny.ALLOW)
                    else -> GeckoResult.fromValue(AllowOrDeny.DENY)
                }
            }

            override fun onLoadError(
                session: GeckoSession,
                uri: String?,
                error: WebRequestError
            ): GeckoResult<String>? {
                if (popupHolder != null) return null
                // Ignore harmless sub-frame/embed errors once the main document is visible.
                val errHost = try { if (!uri.isNullOrBlank()) Uri.parse(uri).host?.lowercase() else null } catch (_: Exception) { null }
                val mainHost = try { Uri.parse(mainCurrentUrl).host?.lowercase() } catch (_: Exception) { null }
                val isPrimaryLoad = loadingOverlay.visibility == View.VISIBLE ||
                    (errHost != null && mainHost != null && (errHost == mainHost || errHost.endsWith(".$mainHost") || mainHost.endsWith(".$errHost")))
                if (!isPrimaryLoad && hasLoadedMainDocument) {
                    return null
                }

                val detail = when (error.category) {
                    WebRequestError.ERROR_CATEGORY_PROXY -> tr(
                        "پراکسی یا تونل وصل نه شو (${error.code}). خپل تونل او انټرنیټ وګورئ.",
                        "Proxy or tunnel connection failed (${error.code}). Check your tunnel and try again."
                    )
                    WebRequestError.ERROR_CATEGORY_SECURITY -> tr(
                        "د امنیتي تصدیق (SSL) ستونزه راغله (${error.code}). د موبایل نیټه او وخت سم وګورئ.",
                        "Security (SSL) error (${error.code}). Check your phone date/time or network."
                    )
                    WebRequestError.ERROR_CATEGORY_NETWORK -> tr(
                        "د انټرنیټ اړیکه ونه نیول شوه (${error.code}). انټرنیټ مو وګورئ او بیا هڅه وکړئ.",
                        "Network error (${error.code}). Check your internet connection and try again."
                    )
                    else -> tr(
                        "پاڼه خلاصه نه شوه (${error.code}). مهرباني وکړئ بیا هڅه وکړئ.",
                        "Could not load page (${error.code}). Please try again."
                    )
                }
                showLoadingState(
                    title = tr("پاڼه خلاصه نه شوه", "Could not load page"),
                    body = detail,
                    showActions = true,
                    progress = 0
                )
                return null
            }

            override fun onNewSession(
                session: GeckoSession,
                uri: String
            ): GeckoResult<GeckoSession> {
                val popup = openPopupSession()
                return GeckoResult.fromValue(popup.session)
            }
        }

        session.progressDelegate = object : GeckoSession.ProgressDelegate {
            override fun onPageStart(session: GeckoSession, url: String) {
                if (popupHolder == null) {
                    mainCurrentUrl = url
                    hasReceivedPageError = false
                    updateProgressBars(if (tunnelEnabled) 55 else 25)
                }
            }

            override fun onProgressChange(session: GeckoSession, progress: Int) {
                if (popupHolder == null) {
                    val mapped = if (tunnelEnabled) 45 + ((progress * 55) / 100) else progress
                    updateProgressBars(mapped)
                    if (progress >= 60) {
                        hasLoadedMainDocument = true
                        fadeOutLoadingOverlay()
                    }
                }
            }

            override fun onPageStop(session: GeckoSession, success: Boolean) {
                if (popupHolder == null) {
                    if (success) {
                        hasLoadedMainDocument = true
                        updateProgressBars(100)
                        fadeOutLoadingOverlay()
                    } else if (!hasReceivedPageError) {
                        // In GeckoView, normal HTTP redirects, blocked deep-links (tiktok://), and
                        // SPA route cancellations trigger onPageStop(false) even when the page works.
                        // Real failures are caught explicitly by onLoadError above.
                        updateProgressBars(100)
                        fadeOutLoadingOverlay()
                    }
                }
            }
        }

        session.permissionDelegate = object : GeckoSession.PermissionDelegate {
            override fun onContentPermissionRequest(
                session: GeckoSession,
                perm: GeckoSession.PermissionDelegate.ContentPermission
            ): GeckoResult<Int> {
                return when (perm.permission) {
                    GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_AUDIBLE,
                    GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_INAUDIBLE ->
                        GeckoResult.fromValue(GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW)
                    else ->
                        GeckoResult.fromValue(GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY)
                }
            }
        }

        session.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onTitleChange(session: GeckoSession, title: String?) {
                if (popupHolder != null && !title.isNullOrBlank()) {
                    popupHolder.titleView.text = title
                }
            }

            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) {
                topBarView.visibility = if (fullScreen) View.GONE else View.VISIBLE
                progressTrackView.visibility = if (fullScreen) View.GONE else View.VISIBLE
                val controller = WindowInsetsControllerCompat(window, window.decorView)
                if (fullScreen) {
                    controller.systemBarsBehavior =
                        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    controller.hide(WindowInsetsCompat.Type.systemBars())
                } else {
                    controller.show(WindowInsetsCompat.Type.systemBars())
                }
            }

            override fun onCloseRequest(session: GeckoSession) {
                val holder = popupStack.firstOrNull { it.session === session }
                if (holder != null) {
                    closePopup(holder)
                }
            }

            override fun onExternalResponse(session: GeckoSession, response: WebResponse) {
                handleExternalDownload(response)
            }
        }

        session.promptDelegate = object : GeckoSession.PromptDelegate {
            override fun onAlertPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.AlertPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                if (isFinishing || isDestroyed) {
                    result.complete(prompt.dismiss())
                    return result
                }
                try {
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle(prompt.title?.ifBlank { platformHost } ?: platformHost)
                        .setMessage(prompt.message ?: "")
                        .setPositiveButton(tr("سمه ده", "OK")) { _, _ -> result.complete(prompt.dismiss()) }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                } catch (_: Exception) {
                    result.complete(prompt.dismiss())
                }
                return result
            }

            override fun onButtonPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.ButtonPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                if (isFinishing || isDestroyed) {
                    result.complete(prompt.dismiss())
                    return result
                }
                try {
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle(prompt.title?.ifBlank { platformHost } ?: platformHost)
                        .setMessage(prompt.message ?: "")
                        .setPositiveButton(tr("هو", "OK")) { _, _ ->
                            result.complete(prompt.confirm(GeckoSession.PromptDelegate.ButtonPrompt.Type.POSITIVE))
                        }
                        .setNegativeButton(tr("لغوه", "Cancel")) { _, _ ->
                            result.complete(prompt.confirm(GeckoSession.PromptDelegate.ButtonPrompt.Type.NEGATIVE))
                        }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                } catch (_: Exception) {
                    result.complete(prompt.dismiss())
                }
                return result
            }

            override fun onTextPrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.TextPrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                if (isFinishing || isDestroyed) {
                    result.complete(prompt.dismiss())
                    return result
                }
                try {
                    val input = EditText(this@AccountWebActivity).apply {
                        setText(prompt.defaultValue ?: "")
                    }
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle(prompt.title?.ifBlank { platformHost } ?: platformHost)
                        .setMessage(prompt.message ?: "")
                        .setView(input)
                        .setPositiveButton(tr("سمه ده", "OK")) { _, _ ->
                            result.complete(prompt.confirm(input.text?.toString() ?: ""))
                        }
                        .setNegativeButton(tr("لغوه", "Cancel")) { _, _ ->
                            result.complete(prompt.dismiss())
                        }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                } catch (_: Exception) {
                    result.complete(prompt.dismiss())
                }
                return result
            }

            override fun onChoicePrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.ChoicePrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                if (isFinishing || isDestroyed) {
                    result.complete(prompt.dismiss())
                    return result
                }
                val choices = prompt.choices
                val labels = choices.map { it.label ?: "" }.toTypedArray()
                try {
                    AlertDialog.Builder(this@AccountWebActivity)
                        .setTitle(prompt.title?.ifBlank { platformHost } ?: platformHost)
                        .setItems(labels) { _, which ->
                            result.complete(prompt.confirm(choices[which]))
                        }
                        .setNegativeButton(tr("لغوه", "Cancel")) { _, _ ->
                            result.complete(prompt.dismiss())
                        }
                        .setOnCancelListener { result.complete(prompt.dismiss()) }
                        .show()
                } catch (_: Exception) {
                    result.complete(prompt.dismiss())
                }
                return result
            }

            override fun onFilePrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.FilePrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                pendingFileResult?.let { prev ->
                    pendingFilePrompt?.let { pf -> prev.complete(pf.dismiss()) }
                }
                pendingFileResult = result
                pendingFilePrompt = prompt
                return try {
                    val rawTypes = prompt.mimeTypes?.filter { !it.isNullOrBlank() } ?: emptyList()
                    val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        when {
                            rawTypes.isEmpty() -> type = "*/*"
                            rawTypes.size == 1 -> type = rawTypes[0]
                            else -> {
                                type = "*/*"
                                putExtra(Intent.EXTRA_MIME_TYPES, rawTypes.toTypedArray())
                            }
                        }
                        if (prompt.type == GeckoSession.PromptDelegate.FilePrompt.Type.MULTIPLE) {
                            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                        }
                    }
                    fileChooserLauncher.launch(intent)
                    result
                } catch (_: ActivityNotFoundException) {
                    pendingFileResult = null
                    pendingFilePrompt = null
                    result.complete(prompt.dismiss())
                    result
                } catch (_: Exception) {
                    pendingFileResult = null
                    pendingFilePrompt = null
                    result.complete(prompt.dismiss())
                    result
                }
            }
        }
    }

    private fun handleExternalDownload(response: WebResponse) {
        val url = response.uri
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
            val disposition = response.headers["Content-Disposition"] ?: response.headers["content-disposition"]
            val mime = response.headers["Content-Type"] ?: response.headers["content-type"]
            val fileName = URLUtil.guessFileName(url, disposition, mime)
            val req = DownloadManager.Request(Uri.parse(url)).apply {
                setTitle(fileName)
                setMimeType(mime)
                setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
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

    private fun openPopupSession(): PopupHolder {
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

        val popupSession = createIsolatedSession()
        val popupGeckoView = GeckoView(this)
        val holder = PopupHolder(container, popupGeckoView, popupSession, titleView)

        val backBtn = makeVectorButton(R.drawable.ic_arrow_back, tr("شاته", "Back")) {
            if (holder.canGoBack) {
                popupSession.goBack()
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

        attachDelegates(popupSession, holder)
        popupGeckoView.setSession(popupSession)

        container.addView(header)
        container.addView(divider)
        container.addView(
            popupGeckoView,
            LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        popupStack.add(holder)
        rootContainer.addView(container)
        return holder
    }

    private fun closePopup(holder: PopupHolder) {
        if (!popupStack.remove(holder)) return
        try {
            holder.session.stop()
            holder.geckoView.releaseSession()
            holder.session.close()
            rootContainer.removeView(holder.container)
        } catch (_: Exception) {
            // Ignore teardown errors.
        }
    }

    private fun closeAllPopups() {
        val copy = popupStack.toList()
        for (holder in copy.asReversed()) {
            closePopup(holder)
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun mountMainGeckoSession() {
        val runtime = GeckoEngine.getOrCreateRuntime(applicationContext)
        val session = createIsolatedSession()
        val geckoView = GeckoView(this).apply {
            layoutDirection = View.LAYOUT_DIRECTION_LTR
            setBackgroundColor(Color.parseColor("#06090D"))
        }

        attachDelegates(session, popupHolder = null)
        session.open(runtime)
        geckoView.setSession(session)

        mainSession = session
        mainGeckoView = geckoView
        rootContainer.addView(
            geckoView,
            0,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )
        session.loadUri(homeUrl)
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

    private fun closeAndExit() {
        closeAllPopups()
        stopOrbitAnimation()
        if (GeckoEngine.isOwner(ownerToken)) {
            tunnelManager.stopTunnel(accountId)
            GeckoEngine.applyFailClosedBlock(ownerToken)
        }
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
        pendingFileResult?.let { prev ->
            pendingFilePrompt?.let { pf -> prev.complete(pf.dismiss()) }
        }
        pendingFileResult = null
        pendingFilePrompt = null
        closeAllPopups()
        stopOrbitAnimation()
        if (GeckoEngine.isOwner(ownerToken)) {
            tunnelManager.stopTunnel(accountId)
            GeckoEngine.applyFailClosedBlock(ownerToken)
        }
        try {
            mainSession?.stop()
            mainGeckoView?.releaseSession()
            mainSession?.close()
        } catch (_: Exception) {
            // Ignore teardown errors.
        }
        mainSession = null
        mainGeckoView = null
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
        private const val MUSE_URL = "https://muse.ai"
        private const val TIKTOK_HOME_URL = "https://www.tiktok.com/"
        private const val TIKTOK_UPLOAD_URL = "https://www.tiktok.com/tiktokstudio/upload?from=webapp"
        const val EXTRA_ACCOUNT_JSON = "account_json"
        const val EXTRA_ACCOUNT_ID = "account_id"
        const val EXTRA_ACCOUNT_NAME = "account_name"
        const val EXTRA_ACCOUNT_COLOR = "account_color"
        const val EXTRA_LANGUAGE = "app_language"
    }
}
