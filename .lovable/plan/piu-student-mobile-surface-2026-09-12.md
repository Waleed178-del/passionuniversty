# PIU Student Mobile Surface

## Phase A Build Plan, Acceptance Scoped

**Target:** close المادة 11 البند 5 and المادة 1 البند 5 permanently

**Non target:** a general purpose student app

  


---

  


## 0. Governing rule

  


Every screen in this plan traces to a clause in the signed contract. Anything that does not trace to a clause does not get built in Phase A. No exceptions, no "while we are in there" additions.

  


**Contract text being satisfied:**

  


| Clause | Requirement |

|---|---|

| المادة 11 البند 5 | تطبيق الموبايل يضم معلومات الطالب، المواد/المحاضرات، العلامات/النتائج، وحالة القبول/المفاضلة |

| المادة 1 البند 5 | إشعارات مرتبطة بـ LMS و Requests |

| المادة 4 البند 1 | source code, integration config including الموبايل in the chain |

| المادة 4 البند 2 | كتيب تشغيل covering الموبايل, plus recorded video |

| المادة 9 | 100 percent confidentiality, no data exposure outside permissions |

  


---

  


## 1. Scope lock

  


### In scope, Phase A

  


1. `/m` application shell, installable, Arabic first, bilingual, light and dark, RTL correct

2. Authentication entry that reuses the existing session path with zero duplicated credential logic

3. **Home** carrying student identity and academic profile data

4. **Admission status** showing حالة القبول والمفاضلة from the SIS record

5. **Courses** list and course detail carrying lectures and materials, permission gated by LMS rules

6. **Grades** carrying marks, results, and exam results

7. **Notifications** feed restricted to LMS and Requests sources

8. **More** containing only profile view, language toggle, theme toggle, sign out

9. Mobile section of the operations manual plus one recorded walkthrough video

10. Acceptance evidence pack, screenshot set per screen in Arabic and English

  


### Explicitly rejected in Phase A

  


Fees, invoices, receipts, payment references, timetable, attendance, requests submission, support tickets, ID card, document downloads, assignment file submission, offline read caching, first launch intro carousel, password reset flow rewritten for mobile.

  


None of these appear in المادة 11. Each one adds build hours, QA surface, manual pages, and video minutes against a 60 day clock with a penalty clause. They move to Phase B, after محضر قبول is signed.

  


**If Lovable proposes any rejected item, the correct response is refusal, not negotiation.**

  


---

  


## 2. Blocking dependency before Phase A2

  


A one page ملحق فني signed by both parties defining the deliverable as a قابل للتثبيت web application, no app store, containing the four areas of المادة 11 البند 5.

  


المادة 2 makes technical annexes a binding part of the contract, and this annex clarifies rather than reduces scope, so it is a far easier signature than an amendment removing the deliverable.

  


Phase A1 can start before the signature. Phase A2 should not close before it. If the annex is refused, the whole PWA route is unsafe and the decision reopens.

  


---

  


## 3. Phase 0, audit before code

  


Lovable writes zero code in this phase. It produces a written audit only.

  


**Prompt to issue:**

  


> Do not modify any file. Produce an audit report only.

>

> 1. List every existing server function currently used by the portal that returns: student profile data, admission or مفاضلة decision data, enrolled courses, course materials and lectures, grades and exam results, notifications. For each one give the exact module path, exported function name, input shape, return shape, and the permission or row level security assumption it relies on.

> 2. Report how the current session guard works. Name the exact files handling redirect on unauthenticated access and on pending or rejected account status.

> 3. Report whether an admission or مفاضلة decision field is exposed to the student role today. If it is not, state exactly what is missing and where it lives in the schema.

> 4. Report the current state of `public/sw.js`: what it caches, its cache naming, its activation behaviour, and what would break for existing users if a second cache rule were added.

> 5. List the shared UI primitives available for reuse: design tokens, Reveal, PageTransition, Badge, EmptyState, CourseGate, and any others.

> 6. Confirm whether `/api/mobile/v1/*` is currently reachable, whether anything consumes it, and what test coverage it has.

>

> Output as a table per section. Flag anything you could not verify from the codebase rather than assuming.

  


**Gate:** no build starts until item 3 is answered. If the admission decision is not already exposed to the student role, that is the real first task and it sits in the backend, not the mobile layer.

  


---

  


## 4. Phase A1, shell and access

  


### Build

  


- New route tree at `src/routes/m/` with its own layout route

- Bottom tab bar with five fixed slots: Home, Courses, Grades, Notifications, More

- Header with safe area padding, RTL mirrored, theme shared with the site

- Splash or immediate redirect based on session state

- Account state screen for pending and rejected accounts, reusing the portal's existing status copy

- `public/manifest.webmanifest` with Arabic name, start URL `/m`, standalone display, maskable icons

- Icon set at all required sizes

- Minimal service worker extension, described in section 7

  


### Authentication rule, non negotiable

  


`/m` does not implement a credential form. It either mounts the portal's existing auth component or redirects to the existing login route with a return path back into `/m`. Any new password field, any new session creation call, any second copy of the account gate is a rejected implementation.

  


Reason: المادة 11 البند 6 acceptance depends on MFA and audit trail integrity. A parallel auth path silently breaks it.

  


### Gate A1 exit criteria

  


- Typecheck passes, build passes

- Signed in user lands on `/m/home`, signed out user cannot reach any `/m` route

- Pending and rejected accounts see the correct state screen and nothing else

- Install prompt appears on Android Chrome, and Add to Home Screen produces a standalone window on iOS Safari

- Existing portal and public site load correctly with the new service worker active, verified after a hard reload and a repeat visit

- Zero console errors at 390x844 and 360x640, Arabic and English, light and dark

  


---

  


## 5. Phase A2, the five contract screens

  


### 5.1 Home

Carries المادة 11 البند 5 part one, معلومات الطالب.

  


Contents: student name, university number, college, program, current academic term, academic standing, enrolment status. Notification count badge. A single admission status block that links to the admission screen.

  


No fees line. No deadline widgets. No timetable strip.

  


### 5.2 Admission status

Carries المادة 11 البند 5 part four, حالة القبول/المفاضلة, and the المادة 1 requirement that the result and its consequence are shown when linked to the SIS file.

  


Contents: decision state, decision date, المفاضلة outcome where present, program admitted to, and the consequence text for accepted and not accepted cases. If no decision record exists for the student, render a defined empty state, never a blank or an error.

  


This screen is reachable from Home. It may also live under More. It must not be omitted.

  


### 5.3 Courses

Carries المادة 11 البند 5 part two, المواد/المحاضرات.

  


- List: enrolled courses for the active term only, course code, title, instructor

- Detail: instructor, schedule summary text, lecture list, material list with open and download actions

  


Permission gating reuses CourseGate and the existing server functions. A student never sees material outside their program or course, per المادة 1 البند 2.

  


No assignment submission in Phase A. Viewing an assignment description is acceptable if it arrives free with the existing material query. Uploading is not.

  


### 5.4 Grades

Carries المادة 11 البند 5 part three, العلامات/النتائج.

  


- Grades grouped by term, then by course

- Exam results detail where the existing gradebook exposes it

- Cumulative figures only if the portal already computes them. The mobile layer never computes an average client side.

  


### 5.5 Notifications

Carries المادة 1 البند 5.

  


Feed filtered to LMS and Requests sourced notifications. Read and unread state. Tapping a notification routes to the related course or grade screen where a target exists, and to a read only detail view where it does not.

  


Read state writes go through the existing server function. No new table, no new column.

  


### 5.6 More, Phase A version only

Profile view, language toggle, theme toggle, sign out. Nothing else. The remaining slots stay empty so Phase B inserts screens without a tab bar redesign.

  


### Gate A2 exit criteria

  


- Each of the five screens renders real data for a seeded student account

- Each screen has a defined loading state, empty state, and error state

- Arabic and English strings complete, zero hardcoded copy, all under a mobile namespace in `src/i18n/{ar,en}.json`

- Playwright run at 390x844 and 360x640, Arabic and English, light and dark, console errors treated as failures

- Diff report confirms no file outside the allowlist in section 7 was modified

  


---

  


## 6. Phase A3, contract deliverables and evidence

  


Often skipped, and it is an acceptance item on its own. المادة 11 البند 10 requires كتيبات وفيديوهات، and المادة 4 البند 2 names الموبايل explicitly in the manual list.

  


1. Mobile section added to the Arabic operations manual: install on Android, install on iOS, sign in, each of the five screens, language and theme switching, sign out

2. One recorded walkthrough video covering the same path, delivered أصولاً لصالح صواب

3. Acceptance evidence pack: one screenshot per screen in Arabic and one in English, filed against the matrix in section 8

4. Integration diagram updated so الموبايل appears in the chain required by المادة 4 البند 1

  


---

  


## 7. Guardrails Lovable must not violate

  


### File allowlist

Only these paths may be created or modified:

  


```

src/routes/m/**

src/i18n/ar.json, src/i18n/en.json   (mobile namespace keys only)

public/manifest.webmanifest

public/icons/**

public/sw.js                          (additive, scoped, see below)

```

  


Touching any other file requires stopping and reporting first. A diff report accompanies every phase.

  


### Service worker rules

This is the highest blast radius item in the entire build. A bad service worker white screens the live portal for every existing user and persists across reloads.

  


- Cache scope limited to `/m` static assets only

- Never cache HTML documents of the existing site or the portal

- Versioned cache names, old versions deleted on activate

- GET only, as today

- A documented kill switch that unregisters and clears caches

- Rollback verified on a repeat visit before the phase closes

  


### Data handling rules

- No offline caching of grades, admission decisions, profile data, or notifications

- All caches cleared on sign out

- Reads stay caller scoped so row level security applies

- No privileged client, no service key, private files only through signed URLs

- No new tables, no schema change, no policy change, no duplicated business logic

  


### Dead surface

`/api/mobile/v1/*` is not consumed by this build. Decide once and record it: either remove it, or leave it behind a disabled flag with a written note. Leaving live untested endpoints reachable is attack surface that also ships to the client as source code under المادة 4 البند 1.

  


---

  


## 8. Acceptance matrix

  


| Contract clause | Requirement | Screen | Evidence |

|---|---|---|---|

| م11 ب5 | معلومات الطالب | Home | AR and EN screenshot |

| م11 ب5 | المواد/المحاضرات | Courses list and detail | AR and EN screenshot |

| م11 ب5 | العلامات/النتائج | Grades | AR and EN screenshot |

| م11 ب5 | حالة القبول/المفاضلة | Admission status | AR and EN screenshot |

| م1 ب5 | إشعارات مرتبطة بـ LMS و Requests | Notifications | AR and EN screenshot |

| م4 ب1 | الموبايل in integration chain | architecture diagram | updated .mmd |

| م4 ب2 | كتيب تشغيل الموبايل | manual section | Arabic RTL document |

| م11 ب10 | فيديو تشغيل | walkthrough recording | video file |

| م2 | تعريف التسليم كتطبيق ويب قابل للتثبيت | ملحق فني | signed annex |

  


When every row has evidence, the mobile criterion is closed and can be entered into محضر القبول.

  


---

  


## 9. Review gates

  


Two gates, not four.

  


- **Gate 1:** end of Phase A1. Reviewed by Waleed. Focus: auth path integrity and service worker safety.

- **Gate 2:** end of Phase A2. Reviewed by Waleed. Focus: contract coverage and Arabic RTL correctness.

  


Phase A3 is produced without a code review gate and is checked as part of acceptance preparation.

  


---

  


## 10. Risk register

  


| Risk | Consequence | Control |

|---|---|---|

| Service worker breaks live portal | Every existing user white screens, sticky | Scoped cache, versioning, tested rollback, kill switch |

| Parallel auth path created | MFA and audit trail integrity broken, م11 ب6 at risk | No credential form under `/m`, reuse or redirect only |

| Admission decision not exposed to student role | م11 ب5 cannot be satisfied at all | Answered in Phase 0 audit before any build |

| Annex unsigned | PWA contested at acceptance | Signature pursued in parallel with A1, gate before A2 closes |

| Scope creep into Phase B items | Unpaid hours against a penalty clause | File allowlist plus explicit rejection list |

| Manual and video skipped | م11 ب10 fails, acceptance blocked | Phase A3 treated as a build phase, not documentation overhead |

| Cached academic data on shared devices | م9 confidentiality exposure | Shell only caching, purge on sign out |

  


---

  


## 11. What Phase B inherits

  


Held until محضر القبول is signed: timetable, fees and invoices, attendance, requests, support tickets, ID card, documents, assignment submission, offline reads.

  


The tab bar and the More screen are built so each of these inserts without a layout redesign, which is the only reason Phase A carries a five slot tab bar at all.