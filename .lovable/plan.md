# Academic programmes menu, cross-links, application uploads, hero framing

Four blocks of work on the public site plus one additive backend change for document uploads.

## 1. Menu: "البرامج الأكاديمية"

- Rename the top-level menu item from "الدرجات العلمية" to "البرامج الأكاديمية" (English: Academic Programmes) everywhere it appears: header, mobile drawer, footer, page eyebrows.
- Restructure the dropdown to the supplied order, with the master and doctorate levels each showing exactly two tracks:
  1. الدبلوم التمهيدي (بديل للثانوية)
  2. البكالوريوس (الإجازة الجامعية)
  3. الماجستير — ماجستير تأهيل وتخصص، ماجستير أكاديمي
  4. الدكتوراه — دكتوراه تأهيل وتخصص، دكتوراه أكاديمية
  5. الدكتوراه الفخرية
- Remove the third standalone master card ("ماجستير التخصص") from the master page and the menu; the old link keeps working by redirecting to the qualifying-and-specialisation track so shared links do not break.
- New pages, as branded placeholders in the same style as the existing master track pages: doctorate qualifying track, academic doctorate, honorary doctorate. Each gets its own title/description for search and sharing, and appears in the sitemap.
- The dropdown keeps right-to-left alignment, hover and keyboard focus behaviour already used by the other menus.

## 2. Two-way links between programmes and colleges

- On each programme-level page (preparatory diploma, bachelor, master, doctorate) add a section of clickable college tiles: every college that actually offers that level, taken from the live programme catalogue. Colleges with nothing recorded at that level are simply not shown.
- On each college page, the existing degrees section becomes a row of clickable tags linking to the matching programme-level pages.
- Both directions read the same catalogue source, so they can never disagree.

## 3. Application form

- **Identity:** national ID and passport number are both offered; neither is individually required, but the step cannot be completed unless at least one is filled. Filling both is allowed. A clear bilingual message explains the rule.
- **Gender:** exactly three choices — ذكر / أنثى / آخر. The "prefer not to say" option is removed from the applicant form; existing records that already hold it stay readable in the staff dashboard.
- **Certificate held:** the list gains شهادة التعليم الأساسي / التاسع and الشهادة الثانوية العامة alongside the existing higher certificates.
- **Conditional fields:** choosing شهادة التعليم الأساسي / التاسع hides the college and specialisation fields (and clears any value already picked), since the preparatory diploma is a single foundational path. The same already happens when the applied-for degree is the preparatory diploma.
- **Uploads:** the read-only checklist becomes three real upload zones — ID or passport copy, high-school / ninth-grade certificate, personal photo. PDF, PNG and JPG only, 5 MB each, uploaded as-is with no re-compression. Each shows the file name, a remove button and an error message when a file is rejected. Submission is blocked until all three are attached.
- **Submission record:** the exact submission moment is stored on the application in ISO-8601 form and shown next to the chosen intake term both in the staff dashboard and in the applicant's confirmation screen.

## 4. Hero framing on wide screens

Rework the hero image container so widescreen desktops keep the surrounding scene instead of cropping to the central figures: taller scalable heights across breakpoints and a higher focal anchor, with the current mobile appearance preserved.

## Technical notes

- Navigation stays driven by `src/lib/public-nav.ts`; the new dropdown gains nested groups for the master and doctorate tracks. New routes: `degrees.phd.qualifying`, `degrees.phd.academic`, `degrees.honorary`. `degrees.master.specialisation` becomes a redirect to the qualifying track. Arabic and English strings added to `src/i18n/*.json`; no hardcoded copy in components.
- Programme↔college tiles come from a new public server function that groups `programs.degree_level` by `faculties.code`, mapped through the existing `program-filters` helpers and `FACULTY_PROFILES`. Retired colleges stay excluded.
- Form changes live in `PublicApplicationForm.tsx` and the shared `ApplicationFields.tsx`. `admissions-crm.schemas.ts` gains: gender narrowed to three values for the applicant path, two new `PriorCertificateLevel` entries (`basic_education`, `general_secondary`), and a cross-field rule requiring national ID or passport. National ID continues to be excluded from the saved local draft.
- Uploads: a new private bucket for applicant documents with an insert-only rule for visitors (no public read, no listing) and full access for admissions staff and the service role; files are namespaced by a random per-application folder. An additive migration adds a nullable `submitted_at timestamptz` plus three nullable document reference columns on `public.admissions` (or a small `admission_documents` child table with grants and staff-scoped policies, chosen at implementation time to keep the CRM query simple). No existing column is dropped or renamed and existing leads stay valid.
- File-type/size checks run client-side before upload and again on the server function that records the references.
- Hero change is presentation-only in `HeroSection.tsx` plus the existing hero styles.

## Out of scope

Auth flows, role rules, existing state machines, interview scheduling, fees, and any signed-in dashboard surface other than showing the new application fields to admissions staff.
