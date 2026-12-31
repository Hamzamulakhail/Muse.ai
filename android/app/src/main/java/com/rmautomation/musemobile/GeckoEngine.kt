package com.rmautomation.musemobile

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import org.json.JSONObject
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings
import org.mozilla.geckoview.WebExtension
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicLong

/**
 * Process-wide Mozilla GeckoView (Firefox 143) runtime singleton.
 * Powers every account browser independently of the phone's System WebView or Chrome,
 * giving full modern CSS/JS compatibility (sidebars, popups, OAuth, oklch, dvh),
 * true per-account container isolation via contextId, and fail-closed proxy routing
 * via a built-in privileged WebExtension.
 */
object GeckoEngine {
    private const val TAG = "MuseGecko"
    private const val EXT_URI = "resource://android/assets/muse_proxy_ext/"
    private const val EXT_ID = "muse-proxy@rmautomation.local"
    private const val NATIVE_APP_ID = "muse_proxy"

    @Volatile
    private var runtime: GeckoRuntime? = null

    @Volatile
    private var proxyPort: WebExtension.Port? = null

    @Volatile
    private var extensionReady: Boolean = false

    private val mainHandler = Handler(Looper.getMainLooper())
    private val readyWaiters: MutableList<(Boolean) -> Unit> = mutableListOf()
    private val ackCallbacks = ConcurrentHashMap<Int, () -> Unit>()
    private val requestCounter = AtomicInteger(1)
    private val ownerCounter = AtomicLong(1L)

    @Volatile
    private var activeOwner: Long = 0L

    @Volatile
    private var desiredProxyJson: JSONObject = JSONObject()
        .put("mode", "block")
        .put("host", "127.0.0.1")
        .put("port", 1)

    fun contextIdForAccount(accountId: String): String = "muse_account_$accountId"

    fun claimOwner(): Long {
        val token = ownerCounter.getAndIncrement()
        activeOwner = token
        return token
    }

    fun isOwner(token: Long): Boolean = token != 0L && activeOwner == token

    @Synchronized
    fun getOrCreateRuntime(context: Context): GeckoRuntime {
        runtime?.let { return it }
        val appCtx = context.applicationContext
        val configFile = File(appCtx.filesDir, "muse-geckoview-config.yaml")
        try {
            configFile.writeText(
                buildString {
                    appendLine("prefs:")
                    appendLine("  media.peerconnection.enabled: false")
                    appendLine("  network.proxy.socks_remote_dns: true")
                    appendLine("  dom.webnotifications.enabled: false")
                    appendLine("  beacon.enabled: false")
                    appendLine("  browser.send_pings: false")
                },
                Charsets.UTF_8
            )
        } catch (_: Exception) {
            // Continue with default runtime settings if writing YAML fails.
        }

        val settings = GeckoRuntimeSettings.Builder()
            .configFilePath(configFile.absolutePath)
            .javaScriptEnabled(true)
            .aboutConfigEnabled(false)
            .remoteDebuggingEnabled(false)
            .consoleOutput(false)
            .build()

        val created = GeckoRuntime.create(appCtx, settings)
        runtime = created
        installProxyExtension(created)
        return created
    }

    private fun installProxyExtension(rt: GeckoRuntime) {
        rt.webExtensionController
            .ensureBuiltIn(EXT_URI, EXT_ID)
            .accept(
                { ext ->
                    if (ext == null) {
                        Log.e(TAG, "Built-in proxy extension returned null")
                        notifyWaiters(false)
                        return@accept
                    }
                    ext.setMessageDelegate(
                        object : WebExtension.MessageDelegate {
                            override fun onConnect(port: WebExtension.Port) {
                                proxyPort = port
                                port.setDelegate(
                                    object : WebExtension.PortDelegate {
                                        override fun onPortMessage(message: Any, port: WebExtension.Port) {
                                            if (message is JSONObject && message.has("ack")) {
                                                val id = message.optInt("ack", -1)
                                                ackCallbacks.remove(id)?.let { cb ->
                                                    mainHandler.post { cb() }
                                                }
                                            }
                                        }

                                        override fun onDisconnect(p: WebExtension.Port) {
                                            if (proxyPort === p) {
                                                proxyPort = null
                                                extensionReady = false
                                            }
                                        }
                                    }
                                )
                                extensionReady = true
                                try {
                                    port.postMessage(desiredProxyJson)
                                } catch (_: Exception) {
                                    // Will retry on next applyProxy call.
                                }
                                notifyWaiters(true)
                            }
                        },
                        NATIVE_APP_ID
                    )
                },
                { err ->
                    Log.e(TAG, "Failed to install proxy extension", err)
                    notifyWaiters(false)
                }
            )
    }

    private fun notifyWaiters(ok: Boolean) {
        val snapshot: List<(Boolean) -> Unit>
        synchronized(readyWaiters) {
            snapshot = readyWaiters.toList()
            readyWaiters.clear()
        }
        mainHandler.post {
            snapshot.forEach { it(ok) }
        }
    }

    fun ensureProxyReady(context: Context, onReady: (Boolean) -> Unit) {
        mainHandler.post {
            getOrCreateRuntime(context)
            if (extensionReady && proxyPort != null) {
                onReady(true)
                return@post
            }
            var completed = false
            val guarded: (Boolean) -> Unit = { ok ->
                if (!completed) {
                    completed = true
                    onReady(ok)
                }
            }
            synchronized(readyWaiters) {
                readyWaiters.add(guarded)
            }
            // Failsafe timeout so UI never hangs indefinitely if extension startup stalls.
            mainHandler.postDelayed({
                if (!completed) {
                    guarded(extensionReady && proxyPort != null)
                }
            }, 6000L)
        }
    }

    fun applyDirectMode(context: Context, onApplied: (Boolean) -> Unit) {
        sendProxyCommand(
            context = context,
            payload = JSONObject()
                .put("mode", "direct")
                .put("host", "127.0.0.1")
                .put("port", 1),
            onApplied = onApplied
        )
    }

    fun applyHttpProxy(context: Context, host: String, port: Int, onApplied: (Boolean) -> Unit) {
        sendProxyCommand(
            context = context,
            payload = JSONObject()
                .put("mode", "http")
                .put("host", host)
                .put("port", port),
            onApplied = onApplied
        )
    }

    fun applyFailClosedBlock(ownerToken: Long? = null) {
        if (ownerToken != null && ownerToken != activeOwner) {
            // Ignore stale teardown calls from a previously destroyed Activity so a newly opened
            // account session never gets silently switched to the blocked loopback port.
            return
        }
        val payload = JSONObject()
            .put("mode", "block")
            .put("host", "127.0.0.1")
            .put("port", 1)
        desiredProxyJson = payload
        try {
            proxyPort?.postMessage(payload)
        } catch (_: Exception) {
            // Ignore.
        }
    }

    private fun sendProxyCommand(
        context: Context,
        payload: JSONObject,
        onApplied: (Boolean) -> Unit
    ) {
        desiredProxyJson = payload
        ensureProxyReady(context) { ok ->
            val port = proxyPort
            if (!ok || port == null) {
                onApplied(false)
                return@ensureProxyReady
            }
            val reqId = requestCounter.getAndIncrement()
            val msg = JSONObject(payload.toString()).put("requestId", reqId)
            var done = false
            val finish: (Boolean) -> Unit = { success ->
                if (!done) {
                    done = true
                    ackCallbacks.remove(reqId)
                    onApplied(success)
                }
            }
            ackCallbacks[reqId] = { finish(true) }
            try {
                port.postMessage(msg)
            } catch (_: Exception) {
                finish(false)
                return@ensureProxyReady
            }
            mainHandler.postDelayed({ finish(true) }, 1200L)
        }
    }

    fun clearAccountContext(context: Context, accountId: String) {
        if (!SecureVault.isSafeAccountId(accountId)) return
        val ctxId = contextIdForAccount(accountId)
        mainHandler.post {
            try {
                val rt = runtime ?: getOrCreateRuntime(context)
                rt.storageController.clearDataForSessionContext(ctxId)
            } catch (_: Exception) {
                // Ignore if context has no data yet.
            }
        }
    }
}
