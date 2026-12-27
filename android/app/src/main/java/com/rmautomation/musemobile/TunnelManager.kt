package com.rmautomation.musemobile

import android.content.Context
import android.util.Base64
import com.jcraft.jsch.ChannelDirectTCPIP
import com.jcraft.jsch.JSch
import com.jcraft.jsch.Session
import com.jcraft.jsch.SocketFactory as JschSocketFactory
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.InputStream
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.Properties
import java.util.concurrent.ConcurrentHashMap
import javax.net.ssl.SNIHostName
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory

/**
 * Manages strict fail-closed tunnels:
 * 1) WireGuard (.conf via wireproxy)
 * 2) SSH Direct (supports optional HTTP Injector Remote Proxy + Custom Payload)
 * 3) SSL/TLS:
 *    - SSH + SSL (Stunnel/SNI TLS socket handed directly into JSch SSH session)
 *    - SSL Proxy (TLS CONNECT proxy with custom SNI and optional Basic Auth)
 */
class TunnelManager(
    private val context: Context,
    private val vault: SecureVault
) {
    sealed class StartResult {
        data class Ready(val proxyHost: String, val proxyPort: Int, val modeLabel: String) : StartResult()
        data class Failed(val errorCode: String, val detail: String? = null) : StartResult()
    }

    private interface ActiveTunnel {
        fun stop()
    }

    private val activeTunnels = ConcurrentHashMap<String, ActiveTunnel>()
    private val runtimeDir = File(context.cacheDir, "wg_runtime").apply {
        mkdirs()
        listFiles()?.forEach { it.delete() }
    }

    fun startAndVerify(accountJson: JSONObject): StartResult {
        val accountId = accountJson.optString("id", "")
        if (!SecureVault.isSafeAccountId(accountId)) {
            return StartResult.Failed("FAILED", "Invalid account ID")
        }

        stopTunnel(accountId)

        val tunnel = accountJson.optJSONObject("tunnel")
            ?: return StartResult.Failed("FAILED", "Missing tunnel settings")
        if (!tunnel.optBoolean("enabled", false)) {
            return StartResult.Ready("", -1, "OFF")
        }

        return when (tunnel.optString("mode", "wireguard")) {
            "wireguard" -> startWireGuard(accountId)
            "ssh" -> startSshDirect(
                accountId = accountId,
                host = tunnel.optString("sshHost", "").trim(),
                port = tunnel.optString("sshPort", "22").toIntOrNull() ?: 22,
                username = tunnel.optString("sshUsername", "").trim(),
                payload = tunnel.optString("sshPayload", ""),
                proxyHost = tunnel.optString("sshProxyHost", "").trim(),
                proxyPort = tunnel.optString("sshProxyPort", "8080").toIntOrNull() ?: 8080
            )
            "ssl" -> {
                val subMode = tunnel.optString("sslSubMode", "ssh-ssl")
                val host = tunnel.optString("sslHost", "").trim()
                val port = tunnel.optString("sslPort", "443").toIntOrNull() ?: 443
                val sni = tunnel.optString("sslSni", "").trim()
                val user = tunnel.optString("sslUsername", "").trim()
                if (subMode == "ssl-proxy") {
                    startSslProxy(accountId, host, port, sni, user)
                } else {
                    startSshOverSsl(accountId, host, port, sni, user)
                }
            }
            else -> StartResult.Failed("FAILED", "Unsupported tunnel protocol")
        }
    }

    private fun allocatePort(): Int {
        ServerSocket(0, 1, InetSocketAddress("127.0.0.1", 0).address).use { return it.localPort }
    }

    private fun waitForPort(port: Int, timeoutMs: Long): Boolean {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            try {
                Socket().use { sock ->
                    sock.connect(InetSocketAddress("127.0.0.1", port), 400)
                    return true
                }
            } catch (_: Exception) {
                Thread.sleep(150)
            }
        }
        return false
    }

    private fun verifyHttpProxyTunnel(port: Int, timeoutMs: Int): Boolean {
        return try {
            Socket().use { raw ->
                raw.soTimeout = timeoutMs
                raw.connect(InetSocketAddress("127.0.0.1", port), timeoutMs)
                val out = raw.getOutputStream()
                out.write("CONNECT muse.ai:443 HTTP/1.1\r\nHost: muse.ai:443\r\n\r\n".toByteArray(Charsets.ISO_8859_1))
                out.flush()
                val reader = BufferedReader(InputStreamReader(raw.getInputStream(), Charsets.ISO_8859_1))
                val statusLine = reader.readLine() ?: return false
                if (!statusLine.contains(" 200")) return false
                while (true) {
                    val line = reader.readLine() ?: break
                    if (line.isEmpty()) break
                }
                val factory = SSLSocketFactory.getDefault() as SSLSocketFactory
                (factory.createSocket(raw, "muse.ai", 443, false) as SSLSocket).use { tls ->
                    val params = tls.sslParameters
                    params.serverNames = listOf(SNIHostName("muse.ai"))
                    tls.sslParameters = params
                    tls.startHandshake()
                    true
                }
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun expandPayload(template: String, host: String, port: Int): String {
        val raw = if (template.isBlank()) {
            "CONNECT [host_port] [protocol][crlf]Host: [host_port][crlf][crlf]"
        } else {
            template
        }
        return raw
            .replace("[host_port]", "$host:$port")
            .replace("[host]", host)
            .replace("[port]", port.toString())
            .replace("[protocol]", "HTTP/1.1")
            .replace("[ua]", "Mozilla/5.0 (Linux; Android 14) Chrome/130.0")
            .replace("[crlf]", "\r\n")
            .replace("[cr]", "\r")
            .replace("[lf]", "\n")
    }

    private fun buildPayloadSocketFactory(
        proxyHost: String,
        proxyPort: Int,
        payloadTemplate: String
    ): JschSocketFactory {
        return object : JschSocketFactory {
            override fun createSocket(host: String, port: Int): Socket {
                val sock = Socket()
                sock.connect(InetSocketAddress(proxyHost, proxyPort), 12_000)
                sock.soTimeout = 15_000
                val payload = expandPayload(payloadTemplate, host, port)
                val out = sock.getOutputStream()
                out.write(payload.toByteArray(Charsets.ISO_8859_1))
                out.flush()
                val reader = BufferedReader(InputStreamReader(sock.getInputStream(), Charsets.ISO_8859_1))
                val statusLine = reader.readLine()
                    ?: throw IllegalStateException("Remote proxy closed connection")
                if (!statusLine.contains(" 200") && !statusLine.contains(" 101")) {
                    sock.close()
                    throw IllegalStateException("Proxy rejected payload: $statusLine")
                }
                while (true) {
                    val line = reader.readLine() ?: break
                    if (line.isEmpty()) break
                }
                sock.soTimeout = 0
                return sock
            }

            override fun getInputStream(socket: Socket): InputStream = socket.getInputStream()
            override fun getOutputStream(socket: Socket): OutputStream = socket.getOutputStream()
        }
    }

    private fun buildSniSslSocketFactory(sniHost: String): JschSocketFactory {
        val tlsFactory = SSLSocketFactory.getDefault() as SSLSocketFactory
        return object : JschSocketFactory {
            override fun createSocket(host: String, port: Int): Socket {
                val effectiveSni = sniHost.ifBlank { host }
                val raw = Socket()
                raw.connect(InetSocketAddress(host, port), 12_000)
                val sslSock = tlsFactory.createSocket(raw, effectiveSni, port, true) as SSLSocket
                val params = sslSock.sslParameters
                params.serverNames = listOf(SNIHostName(effectiveSni))
                sslSock.sslParameters = params
                sslSock.soTimeout = 15_000
                sslSock.startHandshake()
                sslSock.soTimeout = 0
                return sslSock
            }

            override fun getInputStream(socket: Socket): InputStream = socket.getInputStream()
            override fun getOutputStream(socket: Socket): OutputStream = socket.getOutputStream()
        }
    }

    private fun startJschTunnel(
        accountId: String,
        host: String,
        port: Int,
        username: String,
        password: String,
        modeLabel: String,
        socketFactory: JschSocketFactory?
    ): StartResult {
        var session: Session? = null
        var proxy: LocalHttpProxyServer? = null
        return try {
            val jsch = JSch()
            val created = jsch.getSession(username, host, port)
            created.setPassword(password)
            if (socketFactory != null) {
                created.setSocketFactory(socketFactory)
            }
            val cfg = Properties().apply {
                put("StrictHostKeyChecking", "no")
                put("PreferredAuthentications", "password,keyboard-interactive")
            }
            created.setConfig(cfg)
            created.timeout = 14_000
            created.serverAliveInterval = 15_000
            created.connect(14_000)
            session = created

            val server = LocalHttpProxyServer { destHost, destPort ->
                if (!created.isConnected) throw IllegalStateException("SSH disconnected")
                val channel = created.openChannel("direct-tcpip") as ChannelDirectTCPIP
                channel.setHost(destHost)
                channel.setPort(destPort)
                channel.connect(10_000)
                object : LocalHttpProxyServer.TunnelStream {
                    override val input: InputStream = channel.inputStream
                    override val output: OutputStream = channel.outputStream
                    override fun close() {
                        try { channel.disconnect() } catch (_: Exception) {}
                    }
                }
            }
            val localPort = server.start()
            proxy = server

            activeTunnels[accountId] = object : ActiveTunnel {
                override fun stop() {
                    try { server.close() } catch (_: Exception) {}
                    try { created.disconnect() } catch (_: Exception) {}
                }
            }

            if (!verifyHttpProxyTunnel(localPort, 10_000)) {
                stopTunnel(accountId)
                return StartResult.Failed("FAILED", "$modeLabel tunnel verification failed")
            }
            StartResult.Ready("127.0.0.1", localPort, modeLabel)
        } catch (e: Exception) {
            try { proxy?.close() } catch (_: Exception) {}
            try { session?.disconnect() } catch (_: Exception) {}
            stopTunnel(accountId)
            StartResult.Failed("FAILED", e.message ?: "$modeLabel connection failed")
        }
    }

    private fun startWireGuard(accountId: String): StartResult {
        val rawConfig = vault.readWireGuardConfig(accountId)
            ?: return StartResult.Failed("NO_CONFIG", "WireGuard config missing")

        val binary = File(context.applicationInfo.nativeLibraryDir, "libwireproxy.so")
        if (!binary.exists() || !binary.canExecute()) {
            return StartResult.Failed("FAILED", "wireproxy binary not available on this device ABI")
        }

        val port = allocatePort()
        val wgFile = File(runtimeDir, "wg_${accountId}.conf")
        val rtFile = File(runtimeDir, "rt_${accountId}.conf")
        return try {
            wgFile.writeText(rawConfig, Charsets.UTF_8)
            rtFile.writeText(
                "WGConfig = ${wgFile.absolutePath}\n\n[http]\nBindAddress = 127.0.0.1:$port\n",
                Charsets.UTF_8
            )
            val pb = ProcessBuilder(binary.absolutePath, "-c", rtFile.absolutePath)
                .redirectErrorStream(true)
            pb.environment()["GODEBUG"] = "netdns=go"
            val proc = pb.start()

            activeTunnels[accountId] = object : ActiveTunnel {
                override fun stop() {
                    try { proc.destroy() } catch (_: Exception) {}
                    wgFile.delete()
                    rtFile.delete()
                }
            }

            if (!waitForPort(port, 5_000) || !proc.isAlive) {
                stopTunnel(accountId)
                return StartResult.Failed("FAILED", "WireGuard proxy failed to start")
            }

            if (!verifyHttpProxyTunnel(port, 12_000) || !proc.isAlive) {
                stopTunnel(accountId)
                return StartResult.Failed("FAILED", "WireGuard tunnel handshake timed out")
            }

            StartResult.Ready("127.0.0.1", port, "WG")
        } catch (e: Exception) {
            stopTunnel(accountId)
            wgFile.delete()
            rtFile.delete()
            StartResult.Failed("FAILED", e.message ?: "WireGuard error")
        }
    }

    private fun startSshDirect(
        accountId: String,
        host: String,
        port: Int,
        username: String,
        payload: String,
        proxyHost: String,
        proxyPort: Int
    ): StartResult {
        if (host.isEmpty()) return StartResult.Failed("SSH_MISSING_HOST", "SSH host is empty")
        if (port !in 1..65535) return StartResult.Failed("FAILED", "Invalid SSH port")
        if (username.isEmpty()) return StartResult.Failed("FAILED", "SSH username is required")
        val password = vault.readSshPassword(accountId)
            ?: return StartResult.Failed("FAILED", "SSH password not saved")

        val factory = if (proxyHost.isNotEmpty() && proxyPort in 1..65535) {
            buildPayloadSocketFactory(proxyHost, proxyPort, payload)
        } else {
            null
        }
        return startJschTunnel(accountId, host, port, username, password, "SSH", factory)
    }

    private fun startSshOverSsl(
        accountId: String,
        host: String,
        port: Int,
        sni: String,
        username: String
    ): StartResult {
        if (host.isEmpty()) return StartResult.Failed("SSL_MISSING_HOST", "SSH+SSL host is empty")
        if (port !in 1..65535) return StartResult.Failed("FAILED", "Invalid SSL port")
        if (username.isEmpty()) return StartResult.Failed("FAILED", "Username is required for SSH+SSL")
        val password = vault.readSshPassword(accountId)
            ?: return StartResult.Failed("FAILED", "Password not saved for SSH+SSL")

        return startJschTunnel(
            accountId = accountId,
            host = host,
            port = port,
            username = username,
            password = password,
            modeLabel = "SSH+SSL",
            socketFactory = buildSniSslSocketFactory(sni)
        )
    }

    private fun startSslProxy(
        accountId: String,
        host: String,
        port: Int,
        sni: String,
        username: String
    ): StartResult {
        if (host.isEmpty()) return StartResult.Failed("SSL_MISSING_HOST", "SSL host is empty")
        if (port !in 1..65535) return StartResult.Failed("FAILED", "Invalid SSL port")
        val effectiveSni = sni.ifEmpty { host }
        val password = vault.readSshPassword(accountId)
        val authHeader = if (username.isNotEmpty() && !password.isNullOrEmpty()) {
            val encoded = Base64.encodeToString("$username:$password".toByteArray(Charsets.UTF_8), Base64.NO_WRAP)
            "Proxy-Authorization: Basic $encoded\r\n"
        } else {
            ""
        }
        val factory = SSLSocketFactory.getDefault() as SSLSocketFactory

        var proxy: LocalHttpProxyServer? = null
        return try {
            val server = LocalHttpProxyServer { destHost, destPort ->
                val raw = Socket()
                raw.connect(InetSocketAddress(host, port), 10_000)
                val sslSock = factory.createSocket(raw, effectiveSni, port, true) as SSLSocket
                val params = sslSock.sslParameters
                params.serverNames = listOf(SNIHostName(effectiveSni))
                sslSock.sslParameters = params
                sslSock.soTimeout = 15_000
                sslSock.startHandshake()
                val out = sslSock.getOutputStream()
                val req = "CONNECT $destHost:$destPort HTTP/1.1\r\nHost: $destHost:$destPort\r\n$authHeader\r\n"
                out.write(req.toByteArray(Charsets.ISO_8859_1))
                out.flush()
                val reader = BufferedReader(InputStreamReader(sslSock.getInputStream(), Charsets.ISO_8859_1))
                val statusLine = reader.readLine() ?: throw IllegalStateException("SSL proxy closed")
                if (!statusLine.contains(" 200")) {
                    sslSock.close()
                    throw IllegalStateException("SSL proxy rejected CONNECT: $statusLine")
                }
                while (true) {
                    val line = reader.readLine() ?: break
                    if (line.isEmpty()) break
                }
                sslSock.soTimeout = 0
                object : LocalHttpProxyServer.TunnelStream {
                    override val input: InputStream = sslSock.getInputStream()
                    override val output: OutputStream = sslSock.getOutputStream()
                    override fun close() {
                        try { sslSock.close() } catch (_: Exception) {}
                    }
                }
            }
            val localPort = server.start()
            proxy = server

            activeTunnels[accountId] = object : ActiveTunnel {
                override fun stop() {
                    try { server.close() } catch (_: Exception) {}
                }
            }

            if (!verifyHttpProxyTunnel(localPort, 10_000)) {
                stopTunnel(accountId)
                return StartResult.Failed("FAILED", "SSL/TLS handshake check failed")
            }
            StartResult.Ready("127.0.0.1", localPort, "SSL")
        } catch (e: Exception) {
            try { proxy?.close() } catch (_: Exception) {}
            stopTunnel(accountId)
            StartResult.Failed("FAILED", e.message ?: "SSL connection failed")
        }
    }

    fun stopTunnel(accountId: String) {
        activeTunnels.remove(accountId)?.stop()
    }

    fun stopAll() {
        activeTunnels.keys.toList().forEach { stopTunnel(it) }
        runtimeDir.listFiles()?.forEach { it.delete() }
    }
}
