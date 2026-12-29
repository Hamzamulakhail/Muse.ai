import java.io.File

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

fun readPackageVersion(): String {
    val overrideProp = project.findProperty("appVersion")?.toString()?.trim()
    if (!overrideProp.isNullOrEmpty()) return overrideProp
    val androidVersionFile = rootProject.file("version.txt")
    if (androidVersionFile.exists()) {
        val text = androidVersionFile.readText().trim()
        if (text.isNotEmpty()) return text
    }
    val pkgFile = rootProject.file("../package.json")
    if (pkgFile.exists()) {
        val text = pkgFile.readText()
        val match = Regex(""""version"\s*:\s*"([^"]+)"""").find(text)
        if (match != null) return match.groupValues[1]
    }
    return "1.3.1"
}

fun versionCodeFromSemver(version: String): Int {
    val parts = version.substringBefore("-").split(".").map { it.toIntOrNull() ?: 0 }
    val major = parts.getOrElse(0) { 1 }
    val minor = parts.getOrElse(1) { 0 }
    val patch = parts.getOrElse(2) { 0 }
    return (major * 10000) + (minor * 100) + patch
}

val resolvedVersionName = readPackageVersion()
val resolvedVersionCode = versionCodeFromSemver(resolvedVersionName)

val keystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val keystorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val keyAliasEnv = System.getenv("ANDROID_KEY_ALIAS")
val keyPasswordEnv = System.getenv("ANDROID_KEY_PASSWORD")
val hasReleaseKeystore = !keystorePath.isNullOrBlank() &&
    File(keystorePath).exists() &&
    !keystorePassword.isNullOrBlank() &&
    !keyAliasEnv.isNullOrBlank() &&
    !keyPasswordEnv.isNullOrBlank()

android {
    namespace = "com.rmautomation.musemobile"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.rmautomation.musemobile"
        minSdk = 24
        targetSdk = 35
        versionCode = resolvedVersionCode
        versionName = resolvedVersionName

        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    signingConfigs {
        if (hasReleaseKeystore) {
            create("release") {
                storeFile = File(keystorePath!!)
                storePassword = keystorePassword
                keyAlias = keyAliasEnv
                keyPassword = keyPasswordEnv
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            isShrinkResources = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = if (hasReleaseKeystore) {
                signingConfigs.getByName("release")
            } else {
                signingConfigs.getByName("debug")
            }
        }
        debug {
            isMinifyEnabled = false
        }
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        jniLibs {
            useLegacyPackaging = true
        }
        resources {
            excludes += setOf(
                "META-INF/DEPENDENCIES",
                "META-INF/LICENSE*",
                "META-INF/NOTICE*",
                "META-INF/versions/9/OSGI-INF/MANIFEST.MF"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    lint {
        disable.add("NullSafeMutableLiveData")
        checkReleaseBuilds = false
        abortOnError = false
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.github.mwiede:jsch:2.28.10")
    implementation("org.mozilla.geckoview:geckoview-arm64-v8a:143.0.20251003115653")
}
