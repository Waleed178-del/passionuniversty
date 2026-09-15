# 5 — Packaging the student app

The wrapper now lives at [`/mobile`](../../mobile/README.md): a standalone
Capacitor project that packages `/m` as an Android/iOS app. It is not part of the
web build, and the generated `mobile/android` / `mobile/ios` projects are created
on your machine by `npm run add:android` / `add:ios` rather than committed here.
Build commands, signing and store notes are in that folder's README and in
[`06-capacitor-implementation.md`](06-capacitor-implementation.md).

## 5.1 What exists today

`/m` on the production site is a phone-first, installable student surface
(PWA): its own manifest, icons, theme colour, tab bar and offline-tolerant
reads. On both Android and iOS a student can add it to the home screen and it
opens without browser chrome. For most needs, this is the shipping mobile app
and no store submission is required.

## 5.2 If a store listing is required

Two honest options:

**A. Native shell around `/m`.** A thin wrapper project (Capacitor or the
platform WebView) that loads `https://www.piu-syr.education/m`. Every web
release reaches users instantly. Store reviewers may reject a pure remote shell
if it adds nothing native, so pair it with real native value: file downloads
into device storage, push notifications, biometric unlock.

**B. Native client against `/api/mobile/v1`.** A real Android/iOS app using the
endpoints in [`02-api-reference.md`](02-api-reference.md). Full control and the
best offline story; a separate codebase to maintain.

Recommendation: A, and only if a Play/App Store presence is actually demanded.

## 5.3 Whatever is chosen

- App identity: `education.piu_syr.student`, Arabic name first.
- Permissions to request: none beyond network. No camera, location, contacts or
  SMS — the student app needs none of them and each one invites store review
  questions.
- Deep links belong on the real domain (`/m/...`) so links from email and
  notifications open in the app.
- Tokens go in the platform secure store. Nothing else — no keys, no ids, no
  National ID — is stored on the device.
- Version the wrapper against a web release tag so a bug report can be traced to
  a build.

Option A is implemented in [`/mobile`](../../mobile/README.md): `capacitor.config.ts`
(app id, Arabic name, remote `/m` URL, host allow-list, splash and status bar),
an offline fallback page, launcher-icon sources and the build scripts. Nothing in
it duplicates web behaviour, so it cannot drift the way the old folder did.
