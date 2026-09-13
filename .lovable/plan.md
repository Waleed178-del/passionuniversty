# Phase 0 — Audit report (no code changed yet)

## 1. Where the logo is rendered today

One raster file, `src/assets/piusad-logo.png` (500×499, PNG with transparency, 285 KB), imported eight times as an inline `<img>` — there is no `Logo` component.

| File | Rendered size | Notes |
|---|---|---|
| `PublicShell.tsx:105` (public header) | 40px, 44px XL | `rounded-full`, empty `alt` |
| `PublicShell.tsx:237` (public footer) | 40px | `rounded-full bg-white p-0.5` — the white circle plate |
| `faculty/FacultyHero.tsx:99` (college page) | 40px | sits in a `bg-white/95` rounded box **on top of the photo** — this is the white square the stakeholder saw |
| `layout/AppSidebar.tsx:335` | 32–40px | signed-in area |
| `routes/auth.tsx:280`, `routes/apply.tsx:178`, `routes/pending.tsx:79` | ~40–48px | page headers |
| `rag/AssistantChat.tsx:232` | ~28px | assistant avatar |

Every import requests `w=128`, so on a 2× screen anything over 64px is upscaled — that is the blur. The faculty-page instance renders at 40px inside a white plate over a blue-gradient photo.

## 2. Hero / banner sections

- Homepage `HeroSection.tsx`: **not** full-bleed. It is a `3fr / 2fr` grid — text left, a `4/5`–`4/3` image card right, admissions card below the image. Image `src/assets/hero-hybrid-learning.jpg` (eager, webp w=1200). This is exactly the "small image beside a big white text area" complaint.
- College pages `FacultyHero.tsx`: two-column grid, image capped at `h-64 … lg:h-[22rem]` beside text.
- Secondary sections (`FacultyGrid`, `NewsStrip`, pathway/scholarship blocks) are card grids already, but card imagery is not a consistent 16:9 and card heights are not equalised.

## 3. Homepage tagline

- Header sub-line: `siteHeader.tagline` = «فرع سوريا والخليج».
- H1 (`landing.hero`) = «تعليم عالمي مدمج بمعايير أكاديمية دولية».
- Sub (`landing.sub`) = «جامعة باشن الدولية، فرع سوريا والخليج. سبع كليات وأربعة مسارات دراسية، معتمدة من ASIC…».

**Confirmed duplication:** «فرع سوريا والخليج» appears in the header tagline and again inside `landing.sub`; the ASIC accreditation line also repeats in the hero trust pill, the accreditation band and the footer. Note the current copy says «باشن الدولية» while the official name you supplied is «جامعة باشن العالمية الأمريكية» — that is a naming conflict I will resolve to your string.

## 4. Entrance-exam booking surfaces

There is **no exam booking page or route** — nothing to delete. What exists is copy plus authenticated interview slots:

- `hero.examCta` = «احجز موعد امتحان الدخول» (homepage hero link — it already points to `/apply`), plus `hero.examNote`.
- «امتحان الدخول» also appears in `ar.json` pathway copy (`bachelor` guidance, `caveat`) and in admissions-info step copy (EN + AR).
- Public application entry point today is `/apply` (in sitemap, priority 0.9). There is **no** `/admission/apply` route.
- Backend: `interview_slots` (1 row), `interviews` (0 rows), server fns `listInterviewSlots`, `bookInterviewSlot`, `createInterviewSlots`, `completeInterview`, `cancelInterview`, used by `InterviewAdmin.tsx` and `ApplicantInterviews.tsx` in the signed-in admissions area. **No `exam_appointments` table exists. I will not touch any of this** — it is staff interview scheduling, out of the public scope.

## 5. Current admission form

`/apply` → `PublicApplicationForm.tsx` (account-free) → shared `ApplicationFields.tsx`; signed-in applicants get `AdmissionWizard.tsx`.

- State: local `useState` draft object, no steps, no autosave, no per-field errors — only a `draftIsComplete` gate on one submit button.
- Submit: `submitPublicApplication` server fn → `admissions` table, validated by `ApplicationDraftSchema` (zod).
- Columns written: `applicant_full_name/email/phone`, encrypted national ID, `program_id`, `term_id`, `gender`, `nationality`, `physical_address`, `emergency_contact_*`, `previous_institution`, `high_school_gpa`, `notes`, `application_no` (the reference number), `source`.

**Schema gaps for your Step 1/Step 4 requirements:**
- No `date_of_birth` column on `admissions` (age 16–70 rule has nowhere to store its input).
- No attachment path for account-free applicants: `student_documents` requires a student row, which does not exist for a lead.

## 6. Assets I do not have

- **No SVG logo, and no light/reversed monochrome variant.** The only file is a 500×499 PNG — too small for an 88px hero lockup at 3× (needs ~264px, so ≥500px is borderline) and unusable for a `srcSet` beyond 1×–2×. I will not upscale.
- All current photography is generated placeholder imagery: `hero-hybrid-learning.jpg`, `hero-building.jpg`, `campus-life.jpg`, `graduation.jpg`, `business.jpg`, `research.jpg`, `community.jpg`, `leadership.jpg`, `pattern-*.jpg`, and the seven `src/assets/faculties/*` college images. Real photography needed from the client.

---

# Proposed implementation (one phase at a time, stop after each)

**R1 — Logo:** add `src/components/common/Logo.tsx` (`variant`/`theme`/`size`, 25% clear-space padding, Arabic alt, eager in header) and route all eight instances through it; remove the white plate on the college hero and the footer circle; request the SVG/reversed variants. Files: `Logo.tsx` (new), `PublicShell.tsx`, `FacultyHero.tsx`, `AppSidebar.tsx`, `auth.tsx`, `apply.tsx`, `pending.tsx`, `AssistantChat.tsx`.

**R2 — Hero/layout:** rebuild `HeroSection.tsx` full-bleed (70vh / 55vh / 65svh), RTL-aware navy gradient overlay, one primary CTA, reduced-motion-guarded Ken Burns (CSS only, no video, no new dependency); rebuild `FacultyHero.tsx` the same way; normalise secondary cards to 16:9 with equal heights and lazy sized images.

**R3 — Copy:** new `src/lib/site-copy.ts` exporting H1 and the sub-headline you supplied; strip the duplicated branch line and ASIC repetition from `landing.sub`; keep exactly one `h1`.

**R4 — CTA rename + route:** all labels become «تقديم طلب قبول»; add `src/routes/admission.apply.tsx` as the new primary path with `/apply` kept as a permanent redirect (reverse of your wording — `/apply` is the published URL and is in the sitemap, so it must not 404); remove `hero.examCta`/`examNote` and the exam wording from public pathway copy; update sitemap. **No backend deletion.**

**R5 — Wizard:** new `src/components/admissions/ApplicationWizard.tsx` (5 steps, RTL progress, blur validation, `localStorage` draft with resume prompt, history-based back, review + consent, single-submit, full-page confirmation with `application_no`), reusing `ApplicationFields` field groups and the existing `submitPublicApplication` server fn. Two schema items need your decision before I build Steps 1 and 4: add a `date_of_birth` column, and decide whether documents upload now (needs a storage bucket + lead-scoped policy) or is deferred to after provisioning.

Out of scope and untouched: auth, RLS, edge functions, admin/LMS routes, interview scheduling, tokens (existing brand tokens only).
