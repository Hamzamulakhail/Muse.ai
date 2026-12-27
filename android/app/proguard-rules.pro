-keepattributes *Annotation*
-keepclassmembers class com.rmautomation.musemobile.NativeBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-dontwarn com.jcraft.jsch.**
-dontwarn org.ietf.jgss.**
