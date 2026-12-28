package com.rmautomation.musemobile

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Manual GitHub Releases APK updater for Hamzamulakhail/Muse.ai.
 * Zero startup network access: only executes when the user explicitly taps Check / Download / Install.
 */
class AppUpdater(
    private val context: Context,
    private val emit: (JSONObject) -> Unit
) {
    private val executor = Executors.newSingleThreadExecutor()
    private val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
    private val apkFile = File(updatesDir, "MuseMultipleAccounts-update.apk")

    @Volatile
    private var latestDownloadUrl: String? = null

    @Volatile
    private var latestVersion: String? = null

    private fun isNewerVersion(remote: String, current: String): Boolean {
        val r = remote.removePrefix("v").removePrefix("V").substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
        val c = current.removePrefix("v").removePrefix("V").substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
        val len = maxOf(r.size, c.size)
        for (i in 0 until len) {
            val rv = r.getOrElse(i) { 0 }
            val cv = c.getOrElse(i) { 0 }
            if (rv != cv) return rv > cv
        }
        return false
    }

    fun checkForUpdates() {
        emit(JSONObject().put("status", "checking"))
        executor.execute {
            try {
                val url = URL("https://api.github.com/repos/Hamzamulakhail/Muse.ai/releases?per_page=30")
                val conn = (url.openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    useCaches = false
                    connectTimeout = 10_000
                    readTimeout = 12_000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("Cache-Control", "no-cache")
                    setRequestProperty("User-Agent", "MuseMultipleAccounts-Android/${BuildConfig.VERSION_NAME}")
                }
                val code = conn.responseCode
                if (code !in 200..299) {
                    emit(JSONObject().put("status", "error").put("message", "HTTP $code"))
                    return@execute
                }
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()

                val releases = org.json.JSONArray(body)
                var bestVersion: String? = null
                var bestApkUrl: String? = null

                for (rIdx in 0 until releases.length()) {
                    val json = releases.getJSONObject(rIdx)
                    if (json.optBoolean("draft", false) || json.optBoolean("prerelease", false)) continue
                    val tag = json.optString("tag_name", "").trim()
                    val cleanVersion = tag
                        .removePrefix("android-v")
                        .removePrefix("android-")
                        .removePrefix("v")
                        .removePrefix("V")
                    if (cleanVersion.isEmpty()) continue

                    val assets = json.optJSONArray("assets") ?: continue
                    var apkUrl: String? = null
                    for (i in 0 until assets.length()) {
                        val asset = assets.getJSONObject(i)
                        val name = asset.optString("name", "")
                        val download = asset.optString("browser_download_url", "")
                        if (name.endsWith(".apk", ignoreCase = true) && download.startsWith("https://")) {
                            apkUrl = download
                            break
                        }
                    }
                    if (apkUrl == null) continue

                    if (bestVersion == null || isNewerVersion(cleanVersion, bestVersion)) {
                        bestVersion = cleanVersion
                        bestApkUrl = apkUrl
                    }
                }

                if (bestVersion != null && bestApkUrl != null && isNewerVersion(bestVersion, BuildConfig.VERSION_NAME)) {
                    latestVersion = bestVersion
                    latestDownloadUrl = bestApkUrl
                    emit(
                        JSONObject()
                            .put("status", "available")
                            .put("version", bestVersion)
                    )
                } else {
                    emit(JSONObject().put("status", "up-to-date"))
                }
            } catch (e: Exception) {
                emit(
                    JSONObject()
                        .put("status", "error")
                        .put("message", e.javaClass.simpleName)
                )
            }
        }
    }

    fun downloadUpdate() {
        val downloadUrl = latestDownloadUrl ?: run {
            emit(JSONObject().put("status", "error").put("message", "No APK URL"))
            return
        }
        val version = latestVersion ?: ""
        if (!downloadUrl.startsWith("https://")) {
            emit(JSONObject().put("status", "error").put("message", "Insecure update URL"))
            return
        }
        emit(JSONObject().put("status", "downloading").put("progress", 0).put("version", version))
        executor.execute {
            try {
                if (apkFile.exists()) apkFile.delete()
                val conn = (URL(downloadUrl).openConnection() as HttpURLConnection).apply {
                    instanceFollowRedirects = true
                    connectTimeout = 12_000
                    readTimeout = 30_000
                    setRequestProperty("User-Agent", "MuseMultipleAccounts-Android/${BuildConfig.VERSION_NAME}")
                }
                val code = conn.responseCode
                if (code !in 200..299) {
                    emit(JSONObject().put("status", "error").put("message", "HTTP $code"))
                    return@execute
                }
                val total = conn.contentLengthLong
                var downloaded = 0L
                var lastPct = -1
                conn.inputStream.use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buf = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buf)
                            if (read == -1) break
                            output.write(buf, 0, read)
                            downloaded += read
                            if (total > 0) {
                                val pct = ((downloaded * 100L) / total).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    emit(
                                        JSONObject()
                                            .put("status", "downloading")
                                            .put("progress", pct)
                                            .put("version", version)
                                    )
                                }
                            }
                        }
                        output.flush()
                    }
                }
                conn.disconnect()
                emit(
                    JSONObject()
                        .put("status", "ready")
                        .put("version", version)
                )
            } catch (e: Exception) {
                if (apkFile.exists()) apkFile.delete()
                emit(
                    JSONObject()
                        .put("status", "error")
                        .put("message", e.javaClass.simpleName)
                )
            }
        }
    }

    fun installDownloadedUpdate() {
        if (!apkFile.exists()) {
            emit(JSONObject().put("status", "error").put("message", "APK missing"))
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !context.packageManager.canRequestPackageInstalls()) {
            emit(
                JSONObject()
                    .put("status", "permission-required")
                    .put("version", latestVersion ?: "")
            )
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:${context.packageName}")
            ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            return
        }
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            apkFile
        )
        val installIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(installIntent)
    }
}
