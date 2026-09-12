/**
 * PIU Student App — Capacitor configuration
 *
 * Place this file at the ROOT of the wrapper project (next to package.json).
 *
 * Two shipping modes — pick ONE and delete the other block:
 *
 *  A) REMOTE MODE (recommended, default below)
 *     The APK is a thin native shell that loads the already-deployed student
 *     app at https://www.piu-syr.education/m. Every web release reaches users
 *     instantly, no store re-submission. Requires internet on first launch.
 *
 *  B) BUNDLED MODE
 *     The built web assets are copied into the APK (webDir). Only sensible if
 *     Google Play rejects the remote shell. Requires a new APK per web release.
 *     Comment out the whole `server` block and run the bundled-mode steps in
 *     README.md.
 */
import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "education.piu_syr.student",
  appName: "PIU الطالب",
  // Used by BUNDLED MODE. In REMOTE MODE it only needs to contain the
  // fallback index.html produced by `scripts/prepare-bundled.sh`.
  webDir: "www",

  // ---------------------------------------------------------------- REMOTE
  server: {
    url: "https://www.piu-syr.education/m",
    cleartext: false,
    // Domains the in-app webview is allowed to keep inside the app shell.
    // Anything not listed opens in the system browser.
    allowNavigation: [
      "www.piu-syr.education",
      "piu-syr.education",
      "passionuniversty.lovable.app",
      "aywpcufkkzyoicgzgguv.supabase.co",
    ],
  },
  // -------------------------------------------------------------- /REMOTE

  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false, // set true only for debug builds
    backgroundColor: "#FAFCFE",
  },

  ios: {
    contentInset: "always",
    backgroundColor: "#FAFCFE",
    limitsNavigationsToAppBoundDomains: false,
  },

  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: "#053069",
      androidSplashResourceName: "splash",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
      splashFullScreen: true,
      splashImmersive: false,
    },
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#053069",
      overlaysWebView: false,
    },
    Keyboard: {
      resize: "native",
      resizeOnFullScreen: true,
    },
    App: {
      // Deep links / Android App Links are declared in AndroidManifest.xml
    },
  },
};

export default config;
