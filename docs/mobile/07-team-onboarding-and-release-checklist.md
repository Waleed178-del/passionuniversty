# 7 — Team onboarding and release checklist

## 7.1 Day-one reading order

1. [`README.md`](README.md) — base URLs and the two hard rules.
2. [`01-backend-integration.md`](01-backend-integration.md) — sign-in, tokens,
   response envelope, error codes, locale header.
3. [`02-api-reference.md`](02-api-reference.md) — every available endpoint.
4. [`03-course-materials.md`](03-course-materials.md) — the most important
   feature: listing and downloading material, signed-URL expiry.
5. [`04-design-reference.md`](04-design-reference.md) — colours, type, spacing,
   screen inventory.
6. [`06-capacitor-implementation.md`](06-capacitor-implementation.md) — build the
   wrapper.

## 7.2 What the team needs from us (request explicitly)

| Item | Owner | Needed for |
| --- | --- | --- |
| Test student account (email + password) | portal admin | Any authenticated screen |
| Play Console / App Store Connect access | university IT | Store submission |
| Upload keystore or Play App Signing enrolment | university IT | Release builds |
| `assetlinks.json` / `apple-app-site-association` hosted on the domain | web team | Deep links |
| Push token endpoint + FCM project | web/backend team | Push notifications |

Nothing on this list can be produced by the mobile team alone.

## 7.3 Definition of done for v1

- Android debug APK installs and opens the student surface signed-out.
- Sign-in works, session survives app restart.
- Course list, course detail, grades, timetable, notifications and admission
  status all render in Arabic and English.
- A course file downloads and opens from inside the app.
- Airplane mode shows the offline screen, not a white page or a browser error.
- Links off the university domain open in the system browser.
- No permission prompts other than network.
- Release AAB builds and is signed.

## 7.4 Pre-release checklist

- [ ] `server.url` points at production, not preview.
- [ ] `allowNavigation` contains only university hosts.
- [ ] `cleartext: false`, `allowMixedContent: false`, WebView debugging off.
- [ ] App id `education.piu_syr.student`, Arabic app name shown on the launcher.
- [ ] Icons and splash regenerated from `mobile/resources/` (white plate intact,
      no transparent margin around the crest).
- [ ] Version code/name bumped.
- [ ] Keystore backed up outside the repository.
- [ ] Store listing screenshots taken in Arabic first.
- [ ] Privacy declaration: no data collected by the app itself; the portal's own
      privacy page is the reference.

## 7.5 Support and escalation

- API behaves differently from the docs → report to the web team with the
  endpoint, request, and full response envelope. Do not work around it in the app.
- A rule seems missing (e.g. an access check) → it must be added to the server
  module, never to the app.
- Build/store issues → mobile team owns these end to end.
