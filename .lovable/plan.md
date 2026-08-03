# Phase 1 — Security & Trust Foundations

## Step 1 assessment (what the code actually shows)

**MFA fields**
- `profiles.mfa_enabled` — written in exactly one place: the Switch in `settings.tsx` flips the boolean directly with no verification and nothing reads it. Purely cosmetic.
- `exam_attempts.mfa_verified` — set once at attempt creation as `!exam.requires_mfa`, i.e. it is "verified" by default unless the exam demands MFA, and no challenge ever sets it true afterwards. Effect today: an exam with `requires_mfa` creates an attempt that can never become verified, and nothing blocks the attempt either way.
- `exam_attempts.locked` — this is **not** a failed-login lockout. It is written `true` in two places in `exams.tsx`: on submit, and when the student leaves the exam window (an anti-cheat lock). Nothing ever reads it, so a locked attempt reopens normally. Meaning is clear: "this attempt is closed / integrity-flagged and must not accept more answers."
- `exam_attempts.biometric_verified` — written `false` at creation, never touched again. No capture path exists anywhere.
- There is no `mfa_secret` column and no lockout table. `profiles` has only avatar/name/phone/locale/mfa_enabled.

**Auth provider** — Supabase Auth (managed backend). Forgot-password, email verification and magic link are all provider features, so these are wiring + UI, not custom token logic. Supabase also has **native TOTP MFA** (`auth.mfa.enroll/challenge/verify`, AAL2 assurance level), which means we should not store our own TOTP secret at all. `profiles.mfa_enabled` becomes a read-only mirror of the real factor state.

**Audit logging** — `recordAudit` is defined in `src/lib/admin.functions.ts` and called from **zero** call sites. `setUserRole` and `generateTranscript` write to `audit_log` inline instead. Every other mutation in the app writes to Supabase directly from the component via `supabase.from(...)`, so there is no single mutation layer to wrap today.

**Rate limiting** — one implementation, in `ai-assistant.functions.ts`: a rolling-window count over the `ai_usage` ledger read with the service role, throwing `ErrorCode.RATE_LIMITED`. That table is AI-specific (`prompt_chars`), so the pattern generalizes but the table does not.

**Sanitization** — `sanitizeTurn` in the AI function strips role tags from prompt input; it is prompt-injection defence, not HTML sanitization, and is not reusable for CMS. Rich text surfaces: `news.tsx` and public CMS pages render `body_ar/body_en` as plain JSX text (React escapes, so no XSS today), and `AssistantChat.tsx` renders Markdown via `ReactMarkdown` without `rehype-raw` (also safe today). So the real gap is **there is no guarantee** — the moment anyone adds `rehype-raw` or `dangerouslySetInnerHTML` this breaks. Fix is a centralized sanitizer plus a single Markdown renderer component, not an emergency patch.

**Where the roadmap and code disagree:** "locked" was described as ambiguous — it is not, it is the exam attempt lock. And the CMS is not currently XSS-vulnerable; sanitization here is hardening/prevention, which changes its urgency but not whether we do it.

## Step 2 — MFA made real

- New `/settings` MFA section using Supabase native TOTP: enroll → show QR + manual secret → require a 6-digit code → only then mark enrolled. Unenroll requires a code too. `profiles.mfa_enabled` is updated from the verified factor state, never set directly by the client.
- Login: after password sign-in, if the user has a verified TOTP factor and the session is not AAL2, show a challenge step before entering the app. The authenticated layout gates on assurance level so a half-finished login cannot reach protected routes.
- Exam start: if `exam.requires_mfa`, the take-exam dialog demands a fresh TOTP challenge before an attempt is created, and the server sets `mfa_verified` — the client can no longer self-assert it.
- `locked` enforced: a locked attempt cannot be reopened or accept answers (client guard plus a database rule), the student sees a "locked, contact your instructor" state, and staff get an unlock action on the attempt (audited).
- **Recovery codes:** recommended in scope — generating a set of one-time hashed codes at enrollment, shown once, redeemable in place of a TOTP code. Without them a lost phone means an admin has to strip the factor manually. Flagging rather than assuming: say the word and I drop it to Phase 2.
- **`biometric_verified`: flagged, not built.** Real biometric verification needs an explicit decision on method (WebAuthn platform authenticator vs face capture vs third-party proctoring vendor), retention, and consent under the applicable jurisdiction. I will leave the column untouched and documented as unused rather than silently shipping capture.

## Step 3 — Password / auth flows

- Forgot-password link on `/auth` → reset email with `redirectTo` a new public `/reset-password` route that sets the new password.
- Email verification on signup: stop treating `signUp()` as logged-in, show a "check your email" state, and keep confirmation on (today the flow shows a success toast and flips to sign-in, which is misleading).
- Magic-link login: included as a third tab on `/auth` (email-only, one-time link). Cheap given the provider; tell me if you'd rather not offer it.
- Turn on leaked-password protection (HIBP) for signup and password change.

## Step 4 — Audit logging as one mechanism

- Because every mutation currently calls Supabase inline from components, we introduce **one** audited mutation entry point: a small `useAuditedMutation` wrapper plus a server-side `auditedWrite` function that performs the insert/update/delete and writes the `audit_log` row in the same call. Individual call sites stop talking to `supabase.from(...).insert/update/delete` directly.
- Absence gets caught mechanically: an ESLint rule forbidding direct `.insert(`/`.update(`/`.delete(` calls on the browser Supabase client outside the audited layer, so future call sites fail lint rather than silently skipping the log.
- Scope: every insert/update/delete on user-facing data. Reads are not audited.
- Rollout list this now covers: faculties, programs, courses, academic terms, students, admissions (incl. stage/status changes), enrollments and grades, lessons/content, assignments and submissions/grading, exams, question bank, exam attempts (incl. unlock), requests and request status changes, CMS pages, notifications/broadcasts, knowledge-base entries, profiles/settings, role grants, transcripts.

## Step 5 — Rate limiting, once and centrally

- Generalize the `ai_usage` approach into one `rate_limit_events` ledger (actor, bucket key, timestamp) written with the service role, plus a single `enforceRateLimit(bucket, limit, window)` server helper. `ai-assistant.functions.ts` is migrated onto it so there is exactly one implementation.
- Applied to uploads centrally: uploads go through one server-checked path used by `FileUpload`/`storage.ts`, so knowledge-base documents, avatars, submissions and every later upload surface inherit the limit with per-user counts and total-bytes caps.
- Auth endpoints: raise/verify the provider's own email-send limits for signup, reset and magic link, plus an app-level failed-login throttle keyed on email+IP recorded in the same ledger (this is separate from `locked`, which stays exam-only).

## Step 6 — Centralized sanitization

- One `sanitizeRichText` helper (single library, DOMPurify-class allowlist: basic formatting, headings, lists, links with safe protocols; no script/style/iframe/event handlers) used on write in the CMS editor and on render.
- One shared `<RichText>` renderer wrapping ReactMarkdown with the sanitize plugin and `rehype-raw` deliberately absent, used by every rich-text surface: news list and detail, public CMS pages, knowledge-base content, assistant/AI chat output, notification and announcement bodies.
- The AI function keeps `sanitizeTurn` for prompt-injection defence — different job, stays where it is, no duplication.

## Technical details

- Supabase native MFA (`supabase.auth.mfa.*`) means no TOTP secret in our schema; QR comes from the enroll response. Assurance level is read via `getAuthenticatorAssuranceLevel()` and surfaced through `AuthContext` so the layout and exam dialog share one source of truth.
- Migrations needed: `rate_limit_events` (+ grants, RLS, service-role-only writes), `mfa_recovery_codes` (hashed, owner-scoped) if recovery codes stay in scope, an `exam_attempts` rule rejecting writes to locked attempts, and an audit-log insert path via the existing service-role function.
- `exam_attempts.mfa_verified` moves to a server function so it is set only after a verified challenge; the client insert path is removed.
- `/reset-password` is a public route; the MFA challenge screen lives inside `/auth` so it is never behind the protected layout.

## Flagged, not built

- Biometric verification (`biometric_verified`) — needs a method/consent decision first.
- Recovery codes — recommended in, say so if you want them deferred.
- Magic link — included; easy to drop.
- Backfilling `audit_log` for past mutations is impossible; the trail starts at rollout.
