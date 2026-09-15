# 6 — Capacitor implementation guide (for the mobile team)

The wrapper project already exists in this repository at [`/mobile`](../../mobile/README.md):

```
mobile/
  package.json          Capacitor CLI + android/ios + splash/status-bar/browser plugins, build scripts
  capacitor.config.ts   app id, app name, remote server URL, navigation allow-list, splash/status bar
  www/index.html        offline fallback page only (never the app itself)
  www/icon.png          fallback-page logo
  resources/icon.png    1024×1024 source icon (solid white plate, per brand rules)
  resources/icon-maskable.png  Android adaptive/maskable source
  .gitignore            excludes generated android/, ios/, node_modules/, keystores
```

`mobile/android` and `mobile/ios` are **generated on your machine**, never committed.

---

## 6.1 Architecture decision (already made)

The app is a **native shell around the live student surface** at
`https://www.piu-syr.education/m`, loaded through `server.url`. Consequences the
team must accept:

- Every web release reaches installed apps instantly. No store update needed for
  content or UI changes.
- There is **no bundled copy** of the app. `www/` is only the "no connection"
  screen.
- All business rules, auth and access control stay server-side. Never
  re-implement a rule in the shell.
- Native value must be added through plugins (downloads, push, biometrics),
  otherwise store reviewers may reject a pure remote shell.

If the team instead wants a fully native client, build against
[`02-api-reference.md`](02-api-reference.md) and ignore this file.

---

## 6.2 Prerequisites

| Tool | Version |
| --- | --- |
| Node.js | 20 LTS or newer |
| JDK | 21 (Android Gradle Plugin 8.x) |
| Android Studio | Ladybug or newer, SDK 35, build-tools 35 |
| Xcode | 16+ (iOS only, macOS only) |
| CocoaPods | 1.15+ (iOS only) |

Environment: `ANDROID_HOME` set, `platform-tools` on `PATH`.

---

## 6.3 First run

```bash
cd mobile
npm install
npm run add:android        # npx cap add android
npm run add:ios            # macOS only
npx cap sync
```

Generate launcher/splash assets from `resources/`:

```bash
npx @capacitor/assets generate --iconBackgroundColor "#FFFFFF" \
  --splashBackgroundColor "#FFFFFF" --android --ios
```

Run on a device:

```bash
npx cap run android
npx cap open ios
```

---

## 6.4 Build outputs

```bash
# Debug APK for internal testing
cd mobile/android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk

# Release AAB for Play Console
cd mobile/android && ./gradlew bundleRelease
# → android/app/build/outputs/bundle/release/app-release.aab
```

Signing (never commit the keystore or these values):

```bash
keytool -genkey -v -keystore piu-student.keystore -alias piu \
  -keyalg RSA -keysize 2048 -validity 10000
```

`mobile/android/keystore.properties` (git-ignored):

```
storeFile=/absolute/path/piu-student.keystore
storePassword=…
keyAlias=piu
keyPassword=…
```

Wire it into `android/app/build.gradle` `signingConfigs.release` after the native
project is generated.

---

## 6.5 QA vs production builds

`capacitor.config.ts` ships pointing at production. For QA builds, change
`server.url` to the preview host and add it to `allowNavigation`:

```
https://project--52f418b1-6eab-4300-af2f-22e87812493a-dev.lovable.app/m
```

Never ship a store build pointing at preview. Keep this as a local edit or an
env-driven config in your CI, not a committed default.

---

## 6.6 Plugins the team should add (in priority order)

| Need | Plugin | Notes |
| --- | --- | --- |
| Open external links outside the WebView | `@capacitor/browser` (already a dependency) | Bank pages, social links, anything not on the university domain |
| Save course material to the device | `@capacitor/filesystem` + `@capacitor/share` | Signed download URLs expire in 15 minutes — download immediately, then store the file, never the URL. See [`03-course-materials.md`](03-course-materials.md) |
| Push notifications | `@capacitor/push-notifications` + FCM | Requires a messaging service worker on the web side and a device-token endpoint on the server; neither exists yet — scope it before promising it |
| Biometric unlock | community biometric plugin | Gate re-entry only; it must never replace a real sign-in |
| Network state for the offline screen | `@capacitor/network` | Show `www/index.html` behaviour consistently |

Anything requiring a **new server endpoint** (push tokens, device registration)
must be requested from the web/backend team — do not add tables or endpoints from
the app side.

---

## 6.7 Permissions policy

Request **network only**. No camera, location, contacts, SMS, storage-wide
access. Each extra permission invites store review questions and the student
surface needs none of them. File downloads use scoped app storage via
`@capacitor/filesystem`.

---

## 6.8 Deep links

Use the real domain so links from email and in-app notifications open the app:

- Android: App Links on `www.piu-syr.education`, paths under `/m/*`
  (`assetlinks.json` must be hosted — request it from the web team).
- iOS: Universal Links with an `apple-app-site-association` file (same request).

Until those files are hosted, links open in the browser. That is acceptable for
v1; do not fake it with custom schemes.

---

## 6.9 Hard rules

1. No secret key in the app. Only the public API key and the signed-in student's
   own token. See [`01-backend-integration.md`](01-backend-integration.md).
2. No National ID handling, no staff/admin screens, no online payment flows.
3. Arabic-first, RTL by default; the web surface already handles this — do not
   override the WebView locale.
4. Splash background `#FFFFFF`, status bar `#003366`, logo on a white circular
   plate. Brand rules in [`04-design-reference.md`](04-design-reference.md).
5. Offline is read-only tolerance, not an offline app. Never queue writes locally.
