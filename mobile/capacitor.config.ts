import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Thin native shell around the installable student surface at `/m`.
 *
 * `server.url` points at the real deployment, so every web release reaches
 * installed apps immediately and there is no bundled copy of the app to drift.
 * `www/` only holds an offline fallback page; it is never the app itself.
 *
 * Switch `server.url` to the preview host below for QA builds:
 *   https://project--52f418b1-6eab-4300-af2f-22e87812493a-dev.lovable.app/m
 */
const config: CapacitorConfig = {
  appId: "education.piu_syr.student",
  appName: "جامعة الشغف الدولية",
  webDir: "www",
  bundledWebRuntime: false,
  server: {
    url: "https://www.piu-syr.education/m",
    // Only the university domain may be loaded inside the WebView; anything
    // else (bank pages, social links) opens in the system browser.
    allowNavigation: ["www.piu-syr.education", "piu-syr.education"],
    androidScheme: "https",
    iosScheme: "https",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  ios: {
    contentInset: "always",
    limitsNavigationsToAppBoundDomains: true,
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      backgroundColor: "#FFFFFF",
      androidSplashResourceName: "splash",
      showSpinner: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#003366",
      overlaysWebView: false,
    },
  },
};

export default config;
