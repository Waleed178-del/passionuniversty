# LOVABLE — PHASE 0 APPROVED WITH CORRECTIONS. REVISED EXECUTION PLAN.

**Project:** PIU Platform, public surface fix pack, client feedback round 1.

**Status of your audit:** accepted. Two of your pushbacks were correct and are adopted. Five of your conclusions are wrong or incomplete and are corrected below.

**Rule for this phase:** the corrections in Section A override my original prompt wherever they conflict. Do not re implement the superseded version.

---

## SECTION A. CORRECTIONS TO YOUR AUDIT CONCLUSIONS

### A1. The logo is not low resolution. Your image transform is the bug.

You concluded the blur requires a new SVG asset. That is wrong. A 500 by 499 PNG renders sharp at up to roughly 165px on a 3x screen and 250px on a 2x screen. Every rendered instance in your table is between 28px and 48px. The source file is oversized for the job, not undersized.

The actual defect is that all eight imports request `w=128`. At a 44px render on a 3x device the browser needs 132px. You are serving 128px and the browser upscales by a hair, and on any instance above 43px it upscales visibly.

**Decision:** remove the hardcoded `w=128` from every logo import and let the `Logo` component request width based on its `size` prop times 3, capped at the native 500px. No new asset is required to ship R1. Verify sharpness after the change before escalating anything to the client.

The SVG request stands, but it is a parallel procurement task and is not a blocker for this phase. Log it, do not wait on it.

### A2. Do not fix the white plate on the college hero. Delete the logo from that hero.

You proposed removing the white backing box and switching to a reversed monochrome variant. That variant does not exist and would need to be commissioned.

Look at what the stakeholder actually said. They did not understand why a logo is sitting in a white square on top of a photograph. They are right. The logo is already in the site header on that same page, 40px away. The hero instance is duplication with no function.

**Decision:** remove the logo entirely from `FacultyHero.tsx`. No plate, no variant, no procurement. The hero carries the college name and the photograph. The header carries the brand. This closes the complaint and removes a dependency at the same time.

Apply the same test to the footer circle in `PublicShell.tsx:237`. If the footer already carries the university name in text, remove the `bg-white p-0.5` plate and render the logo on the footer background directly. If contrast fails against the footer background, keep a plate but make it a rounded rectangle with the 25 percent clear space rule applied, not a cramped circle.

### A3. The naming conflict is not yours to resolve. Freeze it.

You wrote that you will resolve «باشن الدولية» to my string «باشن العالمية الأمريكية». Do not. A university's registered name appearing on a public admissions surface is a legal and contractual matter, not a copy edit. Changing it on my verbal instruction inside a chat creates an acceptance dispute that lands on me.

**Decision:**

- Create `src/lib/institution.ts` exporting a single `INSTITUTION_NAME_AR` and `INSTITUTION_NAME_EN` constant. Route every rendered instance of the university name through it. That is the deliverable for this phase.

- Set the constant to the **current live value**, «جامعة باشن الدولية», unchanged.

- The name change becomes a one line edit once written confirmation arrives. Do not make that edit now.

Same treatment for the ASIC accreditation wording. Centralise it, do not rewrite it.

### A4. Your route pushback is correct and adopted. Now go further and cut the route work entirely.

You were right that `/apply` is the published, indexed, sitemap listed URL and must not 404. Good catch.

But your counter proposal still creates `admission.apply.tsx` and a redirect. That is churn with no user benefit and a new failure surface during an acceptance window.

**Decision:** no new route. `/apply` stays canonical. R4 is a pure label and copy change. Delete `hero.examCta` and `hero.examNote`, change every visible label to «تقديم طلب قبول», strip «امتحان الدخول» from public pathway and admissions info copy in both `ar.json` and the English file, leave the sitemap untouched. Zero routing changes, zero redirects.

### A5. Interview scheduling: correct to leave it, wrong to leave it silent.

Leaving `interview_slots`, `interviews`, and the staff facing components untouched is the right call and is confirmed.

However, the client cancelled the entrance exam. It is unknown whether the staff interview flow was cancelled with it or survives as a separate step. That is a question for the client, not an assumption for you.

**Decision:** take no action on interview scheduling. Add it to the open questions list in your report with the exact row counts you found. I will put it to the client in writing.

---

## SECTION B. SCOPE CUT ON R5. DOCUMENT UPLOAD IS REMOVED.

You correctly identified that account free applicants have no attachment path, because `student_documents` requires a student row that does not exist for a lead.

You asked me to choose between building a storage bucket with lead scoped policies, or deferring. I am choosing a third option, and I am flagging why.

Document upload was not in the client's feedback. It was in my prompt. That was my scope inflation, not their request. Building public, unauthenticated file upload during an acceptance window means a new storage bucket, new RLS policy for unauthenticated writes, abuse and virus exposure, storage cost, and an orphan cleanup job. That is a multi day build defending against a threat model, added to satisfy a requirement nobody asked for.

**Decision:** Step 4 becomes a read only checklist. No upload control, no file input, no bucket, no policy.

Step 4 content:

- Heading: **المستندات المطلوبة**

- A list of the documents the applicant will need to provide.

- Closing line: **لا حاجة لرفع المستندات الآن. بعد استلام رقم طلبك سيتم التواصل معك لتحديد آلية تسليم المستندات.**

- Navigation only, nothing to validate.

Keep five steps. The checklist earns its place by setting expectations and reducing inbound questions.

### Schema decision for Step 1

Add `date_of_birth date` to `admissions`, nullable, additive migration only. No column rename, no type change, no constraint on existing rows. Add the field to `ApplicationDraftSchema` with the 16 to 70 age rule enforced in the zod schema, not only in the UI. Report the migration file before running it.

---

## SECTION C. MANDATORY CONSTRAINTS YOU MISSED

### C1. The localStorage draft must never contain the national ID.

You proposed autosaving the wizard draft to `localStorage`. The `admissions` table encrypts the national ID column. Writing that same value unencrypted into browser storage defeats the encryption at the point of entry and leaves a plaintext national ID sitting on a shared or public computer after the user walks away.

**Required:** maintain an explicit allow list of fields eligible for the draft. National ID is excluded. Any field added to the form later is excluded by default until reviewed. On the resume prompt, the national ID field renders empty and the user re enters it. State this behaviour in the resume prompt copy so it does not read as a bug.

While you are there: the existing platform already stores national ID unencrypted somewhere according to my own defect list. Report, do not fix, any unencrypted national ID read or write you encounter in the files you touch.

### C2. Accessibility defects found in your own audit and not addressed.

- `PublicShell.tsx:105` renders the header logo with an empty `alt`. Fix to `alt="شعار جامعة باشن"` sourced from the institution constant.

- Confirm exactly one `h1` per public page after the R2 rebuild, not only on the homepage.

- Each wizard step transition moves focus to the step heading. Announce step changes to screen readers with an `aria-live` region carrying «الخطوة X من 5».

### C3. Placeholder imagery is an acceptance risk, not a design note.

Every photograph on the public surface is generated placeholder material, including all seven college images. R2 rebuilds the layout to give those images 70vh of prominence. A full bleed hero makes placeholder imagery more conspicuous, not less. The layout will be correct and the client will still reject the page.

**Required:** produce a single file listing every placeholder asset path, its rendered location, and the required aspect ratio and minimum pixel dimensions for a replacement. Deliver it with Phase R2. I will send it to the client as a formal asset request.

---

## SECTION D. REVISED EXECUTION ORDER

Your proposed order is reordered by dependency and risk. Execute in this sequence, reporting and stopping after each.

| Order | Phase | Change from your plan | Blocked by |

|---|---|---|---|

| 1 | R1 Logo | No SVG needed. Fix transform width. Delete college hero logo instead of re skinning it. | Nothing |

| 2 | R4 Labels | Label and copy only. No new route, no redirect, no sitemap edit. | Nothing |

| 3 | R2 Hero and layout | As you proposed. CSS Ken Burns confirmed, no video, no new dependency. Plus the placeholder asset manifest. | Nothing |

| 4 | R5 Wizard | Five steps, Step 4 is a checklist with no upload. `date_of_birth` migration reported before running. Draft allow list excludes national ID. | Nothing |

| 5 | R3 Copy | Centralise into `institution.ts` and `site-copy.ts`. Remove the duplicated branch line and repeated ASIC mentions. Do **not** change the university name. | Client written confirmation on the registered name |

R1 and R4 are both low risk and fast. They close two of the five client complaints in the first report and buy credibility for the larger phases behind them.

---

## SECTION E. REPORTING FORMAT, NOT OPTIONAL

This work feeds a contractual acceptance record. Informal summaries are worthless to me.

After each phase deliver:

1. **Feedback traceability table.** Columns: client note number, verbatim original complaint in Arabic, engineering requirement, files changed, status as Done or Partial or Blocked, and the blocker owner if blocked.

2. **Exact file list** with line counts changed. No prose descriptions of what you "improved".

3. **Screenshots at 360px, 768px, and 1440px** for any phase with a visual change, before and after.

4. **Open questions list** carried forward. Items do not drop off it until answered in writing.

5. **Anything you decided on your own** that was not in this document, stated plainly in its own section. If you made a judgement call, I want to see it, not discover it.

Do not begin Phase R1 until you have confirmed you have read Sections A through C and listed anything in them you believe is technically wrong.

&nbsp;