package com.rmautomation.musemobile

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.Closeable
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URI
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Lightweight local loopback HTTP/CONNECT proxy server (bound strictly to 127.0.0.1).
 * Bridges Chromium WebView traffic into either an SSH direct-tcpip channel or an
 * SSL/TLS SNI tunnel with zero direct-network fallback.
 */
class LocalHttpProxyServer(
    private val dialer: (host: String, port: Int) -> TunnelStream
) : Closeable {

    interface TunnelStream : Closeable {
        val input: InputStream
        val output: OutputStream
    }

    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private val executor = Executors.newCachedThreadPool()

    val port: Int
        get() = serverSocket?.localPort ?: -1

    fun start(): Int {
        if (running.get()) return port
        val socket = ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"))
        serverSocket = socket
        running.set(true)
        executor.execute {
            while (running.get()) {
                try {
                    val client = socket.accept()
                    executor.execute { handleClient(client) }
                } catch (_: IOException) {
                    if (running.get()) break
                }
            }
        }
        return socket.localPort
    }

    private fun readHeaderBlock(input: InputStream): ByteArray? {
        val out = ByteArrayOutputStream()
        var matched = 0
        val target = byteArrayOf('\r'.code.toByte(), '\n'.code.toByte(), '\r'.code.toByte(), '\n'.code.toByte())
        while (out.size() < 32 * 1024) {
            val b = input.read()
            if (b == -1) return null
            out.write(b)
            if (b.toByte() == target[matched]) {
                matched++
                if (matched == target.size) return out.toByteArray()
            } else {
                matched = if (b.toByte() == target[0]) 1 else 0
            }
        }
        return null
    }

    private fun handleClient(client: Socket) {
        client.use { sock ->
            try {
                sock.soTimeout = 30_000
                val clientIn = BufferedInputStream(sock.getInputStream())
                val clientOut = sock.getOutputStream()
                val headerBytes = readHeaderBlock(clientIn) ?: return
                val headerText = headerBytes.toString(Charsets.ISO_8859_1)
                val lines = headerText.split("\r\n")
                if (lines.isEmpty()) return
                val requestLine = lines[0].split(" ")
                if (requestLine.size < 2) return
                val method = requestLine[0].uppercase()
                val target = requestLine[1]

                if (method == "CONNECT") {
                    val (host, targetPort) = parseHostPort(target, 443) ?: run {
                        clientOut.write("HTTP/1.1 400 Bad Request\r\n\r\n".toByteArray())
                        return
                    }
                    val upstream = dialer(host, targetPort)
                    upstream.use {
                        clientOut.write("HTTP/1.1 200 Connection Established\r\n\r\n".toByteArray())
                        clientOut.flush()
                        sock.soTimeout = 0
                        relayBidirectional(clientIn, clientOut, it.input, it.output)
                    }
                } else {
                    val uri = try { URI(target) } catch (_: Exception) { null }
                    val host = uri?.host ?: run {
                        clientOut.write("HTTP/1.1 400 Bad Request\r\n\r\n".toByteArray())
                        return
                    }
                    val targetPort = if ((uri.port) > 0) uri.port else 80
                    val path = buildString {
                        append(uri.rawPath?.takeIf { it.isNotEmpty() } ?: "/")
                        if (!uri.rawQuery.isNullOrEmpty()) append("?").append(uri.rawQuery)
                    }
                    val upstream = dialer(host, targetPort)
                    upstream.use {
                        val rewritten = StringBuilder()
                        rewritten.append(method).append(' ').append(path).append(' ')
                            .append(requestLine.getOrElse(2) { "HTTP/1.1" }).append("\r\n")
                        for (i in 1 until lines.size) {
                            val line = lines[i]
                            if (line.isEmpty()) break
                            if (line.startsWith("Proxy-Connection:", ignoreCase = true)) continue
                            rewritten.append(line).append("\r\n")
                        }
                        rewritten.append("\r\n")
                        it.output.write(rewritten.toString().toByteArray(Charsets.ISO_8859_1))
                        it.output.flush()
                        sock.soTimeout = 0
                        relayBidirectional(clientIn, clientOut, it.input, it.output)
                    }
                }
            } catch (_: Exception) {
                try {
                    sock.getOutputStream().write("HTTP/1.1 502 Bad Gateway\r\n\r\n".toByteArray())
                } catch (_: Exception) {
                    // Client closed.
                }
            }
        }
    }

    private fun parseHostPort(raw: String, defaultPort: Int): Pair<String, Int>? {
        val trimmed = raw.trim()
        if (trimmed.isEmpty()) return null
        if (trimmed.startsWith("[")) {
            val endBracket = trimmed.indexOf(']')
            if (endBracket <= 1) return null
            val host = trimmed.substring(1, endBracket)
            val rest = trimmed.substring(endBracket + 1)
            val port = if (rest.startsWith(":")) rest.substring(1).toIntOrNull() ?: return null else defaultPort
            return Pair(host, port)
        }
        val colon = trimmed.lastIndexOf(':')
        return if (colon > 0) {
            val host = trimmed.substring(0, colon)
            val port = trimmed.substring(colon + 1).toIntOrNull() ?: return null
            if (port !in 1..65535) null else Pair(host, port)
        } else {
            Pair(trimmed, defaultPort)
        }
    }

    private fun relayBidirectional(
        clientIn: InputStream,
        clientOut: OutputStream,
        upstreamIn: InputStream,
        upstreamOut: OutputStream
    ) {
        val t = executor.submit {
            copyStream(clientIn, upstreamOut)
        }
        copyStream(upstreamIn, clientOut)
        t.cancel(true)
    }

    private fun copyStream(source: InputStream, dest: OutputStream) {
        val buf = ByteArray(16 * 1024)
        try {
            while (running.get()) {
                val read = source.read(buf)
                if (read == -1) break
                dest.write(buf, 0, read)
                dest.flush()
            }
        } catch (_: Exception) {
            // Stream closed.
        }
    }

    override fun close() {
        running.set(false)
        try {
            serverSocket?.close()
        } catch (_: Exception) {
            // Ignore.
        }
        serverSocket = null
        executor.shutdownNow()
    }
}
