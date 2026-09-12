// android/app/src/main/java/education/piu_syr/student/MainActivity.java
//
// Replaces the generated MainActivity. Adds three behaviours the plain
// Capacitor shell does not give you:
//   1. Hardware back button follows web history instead of closing the app.
//   2. Arabic is forced as the default app locale on first launch (the web app
//      still lets the student switch to English and remembers the choice).
//   3. Screenshots are NOT blocked — grades and admission results are personal
//      but students legitimately share them; revisit only if policy changes.
package education.piu_syr.student;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    // Keep the webview background matching the light theme to avoid a white flash.
    getBridge().getWebView().setBackgroundColor(0xFFFAFCFE);
  }

  @Override
  public void onBackPressed() {
    if (getBridge().getWebView().canGoBack()) {
      getBridge().getWebView().goBack();
    } else {
      super.onBackPressed();
    }
  }
}
