package com.rmautomation.musemobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Encrypts per-account WireGuard .conf files and SSH passwords using a hardware-backed
 * Android Keystore AES-256-GCM key. Secrets never touch localStorage or plaintext preferences.
 */
class SecureVault(context: Context) {
    private val vaultDir = File(context.noBackupFilesDir, "secure_vault").apply { mkdirs() }
    private val keyAlias = "muse_mobile_vault_aes_key_v1"

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = keyStore.getKey(keyAlias, null) as? SecretKey
        if (existing != null) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val spec = KeyGenParameterSpec.Builder(
            keyAlias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun safeFile(prefix: String, accountId: String): File {
        require(isSafeAccountId(accountId)) { "Invalid account ID" }
        val target = File(vaultDir, "${prefix}_${accountId}.bin")
        require(target.canonicalPath.startsWith(vaultDir.canonicalPath + File.separator)) {
            "Invalid vault path"
        }
        return target
    }

    private fun writeEncrypted(file: File, plaintext: ByteArray) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plaintext)
        val payload = ByteArray(1 + iv.size + ciphertext.size)
        payload[0] = iv.size.toByte()
        System.arraycopy(iv, 0, payload, 1, iv.size)
        System.arraycopy(ciphertext, 0, payload, 1 + iv.size, ciphertext.size)
        file.writeBytes(payload)
    }

    private fun readDecrypted(file: File): ByteArray? {
        if (!file.exists()) return null
        return try {
            val payload = file.readBytes()
            if (payload.size < 14) return null
            val ivLen = payload[0].toInt() and 0xFF
            if (ivLen < 12 || payload.size <= 1 + ivLen) return null
            val iv = payload.copyOfRange(1, 1 + ivLen)
            val ciphertext = payload.copyOfRange(1 + ivLen, payload.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(128, iv))
            cipher.doFinal(ciphertext)
        } catch (_: Exception) {
            null
        }
    }

    fun hasWireGuardConfig(accountId: String): Boolean {
        return try {
            safeFile("wg", accountId).exists()
        } catch (_: Exception) {
            false
        }
    }

    fun saveWireGuardConfig(accountId: String, raw: String): Pair<Boolean, String?> {
        if (raw.isBlank()) return Pair(false, "Configuration file is empty.")
        if (raw.toByteArray(Charsets.UTF_8).size > 64 * 1024) {
            return Pair(false, "Configuration file is too large (max 64 KB).")
        }
        val hasInterface = Regex("""^\s*\[Interface\]\s*$""", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE)).containsMatchIn(raw)
        val hasPrivateKey = Regex("""^\s*PrivateKey\s*=\s*\S+""", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE)).containsMatchIn(raw)
        val hasPeer = Regex("""^\s*\[Peer\]\s*$""", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE)).containsMatchIn(raw)
        val hasPublicKey = Regex("""^\s*PublicKey\s*=\s*\S+""", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE)).containsMatchIn(raw)
        val hasEndpoint = Regex("""^\s*Endpoint\s*=\s*\S+""", setOf(RegexOption.MULTILINE, RegexOption.IGNORE_CASE)).containsMatchIn(raw)
        if (!hasInterface || !hasPrivateKey || !hasPeer || !hasPublicKey || !hasEndpoint) {
            return Pair(false, "Invalid WireGuard .conf file.")
        }
        return try {
            writeEncrypted(safeFile("wg", accountId), raw.toByteArray(Charsets.UTF_8))
            Pair(true, null)
        } catch (e: Exception) {
            Pair(false, e.message ?: "Could not save configuration.")
        }
    }

    fun readWireGuardConfig(accountId: String): String? {
        return try {
            readDecrypted(safeFile("wg", accountId))?.toString(Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    fun deleteWireGuardConfig(accountId: String) {
        try {
            safeFile("wg", accountId).delete()
        } catch (_: Exception) {
            // Ignore cleanup errors.
        }
    }

    fun hasSshPassword(accountId: String): Boolean {
        return try {
            safeFile("ssh", accountId).exists()
        } catch (_: Exception) {
            false
        }
    }

    fun saveSshPassword(accountId: String, password: String) {
        if (password.isEmpty()) {
            clearSshPassword(accountId)
            return
        }
        try {
            writeEncrypted(safeFile("ssh", accountId), password.toByteArray(Charsets.UTF_8))
        } catch (_: Exception) {
            // Ignore write errors.
        }
    }

    fun readSshPassword(accountId: String): String? {
        return try {
            readDecrypted(safeFile("ssh", accountId))?.toString(Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    fun clearSshPassword(accountId: String) {
        try {
            safeFile("ssh", accountId).delete()
        } catch (_: Exception) {
            // Ignore cleanup errors.
        }
    }

    fun saveLegacySession(accountId: String, jsonPayload: String) {
        try {
            writeEncrypted(safeFile("sess", accountId), jsonPayload.toByteArray(Charsets.UTF_8))
        } catch (_: Exception) {
            // Ignore write errors.
        }
    }

    fun loadLegacySession(accountId: String): String? {
        return try {
            readDecrypted(safeFile("sess", accountId))?.toString(Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    fun deleteLegacySession(accountId: String) {
        try {
            safeFile("sess", accountId).delete()
        } catch (_: Exception) {
            // Ignore cleanup errors.
        }
    }

    private val metaFile = File(vaultDir, "legacy_active_id.txt")

    fun getLastLegacyAccountId(): String? {
        return try {
            if (!metaFile.exists()) return null
            val v = metaFile.readText(Charsets.UTF_8).trim()
            if (isSafeAccountId(v)) v else null
        } catch (_: Exception) {
            null
        }
    }

    fun setLastLegacyAccountId(accountId: String?) {
        try {
            if (accountId.isNullOrBlank()) {
                metaFile.delete()
            } else if (isSafeAccountId(accountId)) {
                metaFile.writeText(accountId, Charsets.UTF_8)
            }
        } catch (_: Exception) {
            // Ignore.
        }
    }

    fun deleteAccountSecrets(accountId: String) {
        deleteWireGuardConfig(accountId)
        clearSshPassword(accountId)
        deleteLegacySession(accountId)
        if (getLastLegacyAccountId() == accountId) {
            setLastLegacyAccountId(null)
        }
    }

    companion object {
        private val SAFE_ID_REGEX = Regex("""^[A-Za-z0-9_-]{1,80}$""")
        fun isSafeAccountId(id: String): Boolean = SAFE_ID_REGEX.matches(id)
    }
}
