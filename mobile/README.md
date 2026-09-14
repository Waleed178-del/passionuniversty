# PIU student app — native shell (Capacitor)

This folder is a standalone wrapper project. It is **not** part of the web build:
the web app never imports it, and `bun install` at the repository root ignores it.

What it does: packages the already-shipping student surface at
`https://www.piu-syr.education/m` as an Android/iOS application with an app icon,
splash screen, status bar colour and deep links. Every web release reaches
installed apps instantly — there is no bundled copy of the app to go stale.

## Build an APK

```bash
cd mobile
npm install
npm run add:android        # creates mobile/android (a real Gradle project)
npm run assets             # generates launcher icons + splash from resources/
npm run sync
npm run build:apk          # mobile/android/app/build/outputs/apk/release/
```

Requirements: Node 20+, JDK 17, Android SDK (Android Studio or command-line
tools) with `ANDROID_HOME` set. `npm run open:android` opens the project in
Android Studio if you prefer building there.

For a Play Store upload use `npm run build:aab` and sign it:

```bash
keytool -genkey -v -keystore piu-student.keystore -alias piu \
  -keyalg RSA -keysize 2048 -validity 10000
```

Then add `signingConfigs` to `mobile/android/app/build.gradle` referencing that
keystore. Keep the keystore and its passwords out of this repository.

## iOS

```bash
npm run add:ios && npm run sync && npm run open:ios
```

Needs macOS, Xcode 15+ and an Apple Developer account. Set the team and bundle
identifier `education.piu_syr.student` in Xcode's Signing settings.

## Preview (QA) builds

Change `server.url` in `capacitor.config.ts` to
`https://project--52f418b1-6eab-4300-af2f-22e87812493a-dev.lovable.app/m`,
add that host to `allowNavigation`, then `npm run sync` and rebuild. Never ship
a preview URL to a store.

## Rules this shell follows

- **App identity:** `education.piu_syr.student`, Arabic name first.
- **Permissions:** network only. No camera, location, contacts or SMS.
- **Secrets:** none. The shell stores nothing; the web layer holds the session,
  and only the public API key and the student's own token are ever used.
- **Navigation:** only university hosts load in the WebView; other links open in
  the system browser.
- **Deep links:** `/m/...` paths on the real domain (configure App Links /
  Universal Links in `mobile/android/app/src/main/AndroidManifest.xml` and the
  Xcode entitlements after `cap add`).
- **Version:** tag the shell against the web release it was verified against so a
  bug report maps to a build.

## Store-review note

A pure remote shell can be rejected for adding nothing native. If a store
listing is actually required, pair it with real native value — downloads into
device storage, push notifications, biometric unlock — or build a native client
against `/api/mobile/v1` (see [`../docs/mobile/02-api-reference.md`](../docs/mobile/02-api-reference.md)).

`mobile/android` and `mobile/ios` are generated, not committed; see `.gitignore`.
