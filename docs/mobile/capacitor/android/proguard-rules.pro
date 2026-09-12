# android/app/proguard-rules.pro
# Capacitor bridges JS <-> Java by reflection; keep the plugin surface.
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
  @com.getcapacitor.PluginMethod <methods>;
}
-keep class education.piu_syr.student.** { *; }

# Webview JS interfaces
-keepclassmembers class * {
  @android.webkit.JavascriptInterface <methods>;
}

-dontwarn org.apache.**
-dontwarn com.getcapacitor.**
