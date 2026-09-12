# Align the site (and the AI assistant) with the FA25 Admission Guide

The uploaded FA25 admission guide is now the single source of truth. I compared it against
the live public content and found substantial mismatches — some are factual errors visible to
applicants today.

## What the audit found

**1. One college is wrong, and the codes don't match**

The guide lists seven colleges:

| Guide | Code | Site today |
|---|---|---|
| Computing and Artificial Intelligence | CCA | "Computing & AI", code CAI |
| International Business and Administration | CIBA | code IBA |
| Diplomatic and Political Relations | CPSD | **missing** |
| Media and Communication Technologies | MCT | MCT |
| Educational and Psychological Sciences | CEPS | code EPS |
| Humanities and Social Sciences | CHSS | code HSS |
| Developmental Islamic Studies | CDIS | code DIS |
| — | — | **"Tourism & Hospitality Management" — not in the guide** |

**2. Degrees, credit hours and duration are invented**

The site shows "Master of Engineering / Master of Science / Doctorate of Engineering…".
The guide awards: Preliminary Diploma (12–15 h), Professional Diploma (30 h), Specialised
Intermediate Institute (64 h), Bachelor's (120–140 h, 3 years), Professional Master's (24–30 h),
Academic Master's (8–12 h + thesis), Professional Doctorate (24–30 h), Academic Doctorate
(dissertation), Honorary Doctorate.

**3. Admission facts are missing or wrong**

- Every applicant sits a college-specific entrance exam: 1 hour, 30 multiple-choice questions,
  pass mark 60%, Arabic/English, **USD 10 per exam**.
- Language placement test is assessment-only, never a rejection reason.
- Maximum **three choices**, and one exam per choice.
- English level required at graduation: 3/6 professional track, 5/6 academic track; ICDL required.
- Required documents (6 items) and the accepted secondary-certificate types per college.

**4. Admission calendar (site currently has no real dates)**

Applications 30-12-2025 → 08-01-2026, exams from 12-01-2026, results 15-01-2026,
classes start 20-01-2026.

**5. Fees are not published at all today**

Guide fee table per degree (application 100, registration 100, per-course fee, min. 5 courses
per term, exam fee per unit, estimated term cost, full-programme cost) plus the note:
+30% bank-transfer tax, waived when instalments are paid in full.

**6. Contact and registration channels**

Guide official mobile/WhatsApp **+963 933 922 133**, email info@piu-syr.education, plus four
regional agents (Damascus/Mazzeh — Sawab +963952800014, Daraa, Homs & Hama, Aleppo, Suwayda).
The site currently shows only the Sawab number as the university's phone.

**7. Accreditation and recognition wording**

Guide: Colorado licence 20191827364 (17-10-2019), ASIC accredited June 2021, ISO 9001:2015,
INQAAHE full member (Sept 2022), US State Department attestation, Afro-Asian Universities
Union, and equivalency via UPAFA under Syrian MoHE decision 734 (08-10-2025). Also: presence
in 30+ countries, blended delivery 75% online / 25% on-site.

## Plan

**Phase 1 — Data spine**
Replace the college list with the guide's seven colleges (adds Diplomatic & Political Relations,
removes Tourism & Hospitality), fix the codes, and update the degree levels. Faculty imagery:
reuse the existing artwork for the six kept colleges and generate one image for the new
Diplomatic & Political Relations college. Redirect the old `tourism-hospitality` URL so no link
404s.

**Phase 2 — Faculty pages from the guide**
For each of the seven colleges, replace the invented copy with the guide's motto, overview,
delivery mode, language, objectives, learning outcomes, target audiences, the full
specialization table (code + Arabic + English + description), career tracks, admission
conditions per degree, entrance-exam blueprint, graduation requirements, and research centres —
Arabic and English.

**Phase 3 — Admissions, fees, calendar**
Rewrite the admissions page to the guide's real steps, exam rules, three-choice limit, document
list, and calendar dates (dated config, closed-state copy preserved). Add a published fee table
with the 30% transfer-tax note.

**Phase 4 — Contact, about, accreditations**
Publish the official mobile/WhatsApp and the four regional registration agents; correct vision,
mission, values, objectives, accreditation list, and the UPAFA equivalency statement.

**Phase 5 — AI assistant**
Load the guide as the assistant's authoritative knowledge document so answers about colleges,
fees, exams and dates come from it, and remove the older conflicting seeded content.

**Phase 6 — Verification**
Typecheck, build, and Arabic/English rendering checks of every touched page in light and dark,
plus a check that no page still shows the removed college or the invented degree names.

## Technical notes

- `src/lib/program-filters.ts` (slugs, English names, faculty codes, degree-level map),
  `src/lib/faculty-profile.ts` (codes, icons, images), `src/i18n/en.json` + `ar.json`
  (`piu.programs.*`, `piu.admissions.*`, `piu.about.*`), `src/routes/admissions-info.tsx`,
  `contact.tsx`, `about.tsx`, `accreditations.tsx`, and the faculty components.
- Catalogue rows in the database keyed by `faculties.code` need the code changes and the new
  CPSD faculty to keep the live degree/specialization join working.
- Fee amounts are published as guide reference figures, not billing logic; nothing in the
  payment module changes.
- Old faculty URL kept alive via a redirect route.

## One decision needed

Removing "Tourism & Hospitality Management" is what the guide implies, but if that college
exists with enrolled students, say so and I will keep it and mark it as not offered in FA25.
