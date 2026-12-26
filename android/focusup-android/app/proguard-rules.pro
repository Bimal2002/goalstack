# Methods called from the web page must keep their names.
-keepclassmembers class com.focusup.app.ProofBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
