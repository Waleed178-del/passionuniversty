# PIU Public Site Overhaul — Refined Execution Plan

**Version:** 2.0 (refinement of the Brand Manual Implementation plan)

**Decision owner:** Eng. Waleed Halawa

**Status:** Phases 0 through 4 executable. Two modules gated behind external sign-off. One factual correction applied.

---

## 0. What changed from v1, and why

The original plan is structurally sound: correct phase order, correct file inventory, correct instinct to fold the old "PIU Difference" and "Selected schools" sections into new modules instead of stacking them. The token-first sequencing in Phase 0 is the right call, it flips the base look in one change before section rework begins.

Seven things are corrected or added below. Four are risk gates. Three are gaps that would have surfaced as rework.

| # | Change | Class |

|---|---|---|

| 1 | Accreditation claims gated behind documentary sign-off | Legal risk |

| 2 | Scholarship estimator reframed from calculator to range explainer | Legal risk |

| 3 | Pathway wizard barred from making credit-transfer claims | Legal risk |

| 4 | "التسجيل متاح" beacon made data-driven, not hardcoded | Staleness risk |

| 5 | Exam-booking CTA routed to the existing interview-slot system | **Factual correction** |

| 6 | Anon-grant verification added as an explicit gate | Silent-failure risk |

| 7 | `/apply` prefill reconciled with the in-flight apply-form redesign | Collision risk |

Plus: rollback procedure, visual-regression baseline, and the honest statement that this project has no way to measure whether it worked.

---

## 1. The hard truths

**This plan publishes legal claims, and the site becomes written evidence.**

The hero trust pill, the metrics strip, the footer ASIC statement, and the accreditation band all assert regulatory status on a public page. If any claim is imprecise, expired, or worded outside what the awarding body permits, the site is the record. That liability sits with the university, but the professional exposure touches whoever built it. Modules 1, 2, 8 and the footer statement do not get built from a brief. They get built from documents.

**A scholarship estimator that outputs a percentage reads as an offer.**

An animated gauge that lands on "100%" after a prospective student moves a slider is, to that student, a promise. A fixed-text disclaimer underneath does not undo an animation. This is the single highest-risk module in the plan, higher than the accreditation band, because it is interactive and personalised. It must be rebuilt as a range explainer, not a calculator. Detail in §4.5.

**There is no way to know if this worked.**

The plan's stated purpose is conversion. The platform has no analytics, no metrics, no counters, and no alerting, this is documented as a known gap. After launch there will be no data on drop-off in the wizard, no funnel from homepage to submitted application, no measurement of whether the new hero outperforms the old one. Shipping a conversion-focused redesign into a system with zero instrumentation means every future decision about it will be opinion. Accept this consciously or fix it, but do not assume it away.

**"No database or policy changes are needed" is true, and that is exactly why it can fail silently.**

The faculty drawer relies on `programs` joined to `faculties` being anon-readable. If either grant is missing or incomplete for the anonymous role, the drawer returns an empty list with no error, no log, and no alert. This exact failure class, a missing grant silently emptying pages, has already happened once on this platform. It gets an explicit pre-flight check, §6.

---

## 2. Gate structure

Nothing in the table below is built until its gate clears. Everything else proceeds in parallel.

| Module | Gate | Blocking artefact required |

|---|---|---|

| Hero trust pill | **G1** | ASIC certificate, issue and expiry dates, exact permitted wording |

| Footer ASIC statement | **G1** | Same |

| Accreditation band (Module 8) | **G1** | Same, per accreditation claimed |

| "عرض وثيقة الاعتماد" button | **G1** | Certificate file plus written consent to publish |

| Metrics strip "ASIC UK" cell | **G1** | Same |

| Scholarship estimator (Module 5) | **G2** | Written confirmation of current published rules, plus approved disclaimer wording |

| Pathway wizard recommendation copy (Module 4) | **G3** | Registry confirmation of what may be stated about prior-credit routes |

| Sticky "التسجيل متاح" beacon | **G4** | Source of truth for whether a cycle is currently open |

**G1 sign-off requires, per claim:** a copy of the document, its issue date, its expiry date, the verbatim wording the awarding body permits, and explicit written consent to publish the document publicly. Do not paraphrase any accreditation claim. Copy the approved wording character for character. If a document has no expiry, record that fact explicitly rather than leaving the field blank.

**Build-around, not build-block:** every gated module ships as a structurally complete component reading from a config file with empty values, exactly the pattern v1 already uses for social links. The component renders nothing when its config is empty. The moment the documents arrive, the values go into config and the module appears. Zero rework, zero waiting.

---

## 3. Phase 0 — Tokens and primitives

Unchanged from v1 in substance. Palette, typography scale, button variants `brand` / `brandRed` / `brandOutline`, input focus and invalid states, all correct as specified.

**Three additions:**

**0.1 — Token blast-radius audit (do this first, before touching anything).**

v1 retires `navy`, `gold`, and `cream` in `src/styles.css` and asserts the signed-in app is untouched. Verify that assertion rather than trusting it. Grep every usage of those three tokens across the entire codebase, not just `src/components/public/`. If any signed-in surface, dashboard, portal, admin, gradebook, references them, the retirement silently restyles authenticated pages that are explicitly out of scope. If shared usage exists, namespace the public tokens `--public-*`) instead of retiring the originals, and say so before proceeding.

**0.2 — Visual regression baseline.**

Before the first token change, capture screenshots of all public routes at three widths (360, 768, 1280) in both Arabic and English. This is the only mechanism that will catch an unintended restyle, given there is no alerting. Twelve minutes of work that prevents an entire class of "when did that break?".

**0.3 — Contrast verification as a build gate, not a Phase 4 checklist item.**

Academic Red #CC0000 on white is roughly 5.9:1, which passes for body text. #CC0000 on the #003366 footer background does not pass. v1 specifies red hover states on footer social icons. Verify every red-on-blue pair at token-definition time and define a lighter footer-safe red variant now, rather than discovering the failure during the Phase 4 audit after the footer is built.

---

## 4. Phase 2 — Homepage modules, with corrections

Modules 2, 3, 6, and 7 are approved as written in v1. No changes. The bento grid with live specialisation counts, the pathway navigator over `piu.programs.matrix`, the news editorial grid with its hide-when-empty behaviour, and the metrics strip are all well specified and low risk.

### 4.1 Hero — gated, otherwise approved

Layout, image handling, CTA pair, and `fetchPriority=high` are correct. Two conditions:

- The trust pill renders only when `public-links.ts` carries a populated accreditation entry (G1). Empty config, no pill, hero still looks complete without it. Design the hero so the pill's absence is not a visible hole.

- The generated hero image needs Arabic and English alt text authored at creation time. If it is ever moved into `media_assets` and referenced from a CMS block, the `validate_cms_blocks_media()` trigger will reject it outright without both. Author both now regardless of where it lives.

### 4.2 Sticky action anchor — beacon made honest

The bar, the IntersectionObserver trigger, and `prefers-reduced-motion` respect are all correct.

The problem is the text. "التسجيل متاح للفصل الحالي" hardcoded next to a pulsing green beacon is a factual claim about the present moment, rendered in the most attention-grabbing element on the page. The day the cycle closes, the site lies, confidently and persistently, until someone notices.

**Required:** the beacon reads its state from a single source of truth. Three acceptable options, in order of preference:

1. Derive from the admissions cycle data already surfaced on `/admissions-info`, if a machine-readable open/closed state exists there.

2. A CMS-controlled field so registry staff can flip it without a deploy.

3. A dated config entry in `public-links.ts` with an explicit `openUntil` date, after which the component renders the closed-state copy automatically.

Never a hardcoded string. Define the closed-state copy now ("التسجيل للفصل القادم يفتح قريباً" or similar) so both states exist from day one.

### 4.3 Pathway wizard — recommendation copy constrained

Three-step structure, dual-tone icons, and the `/apply?level=…&college=…` handoff are all good.

The rules table contains one item that is not a website's to say: "technical institute → accelerated Bachelor's, 2 years." That is a credit-transfer determination. It depends on the institute, the programme, the courses taken, and a registry evaluation. A prospective student who reads "two years" on the homepage and later receives a three-year determination has a legitimate grievance, and the site said it first.

**Required rewording, G3.** The wizard suggests a *starting point*, it does not state a duration or a transfer outcome. Every recommendation panel carries the same structural caveat: the suggested route, followed by a plain statement that final placement, credit recognition, and duration are determined by admissions review of the applicant's file. Get the registry's approved phrasing for prior-credit routes before writing the copy.

Rules that need no gate and can be written now: no secondary certificate → Preparatory Diploma with bridging. Secondary certificate → Bachelor's. University degree → Master's or Doctorate. These are entry-route statements, not outcome promises.

### 4.4 Faculty drawer — approved, with a pre-flight

Slide-over from the inside edge in RTL, live catalogue load grouped by degree level, five-minute cache, and the "nothing is fabricated" rule on study plans and career paths are all exactly right. The restraint on fabrication is the single best line in v1.

Add: the anon-grant pre-flight from §6 must pass before this module is considered done. An empty drawer is indistinguishable from a faculty with no programmes.

### 4.5 Scholarship estimator — rebuilt as a range explainer, G2

This module as specified in v1 should not ship. Not because the rules are wrong, but because the interaction pattern converts published policy into a personalised figure. Slider plus checkboxes plus animated gauge landing on a number is the interaction language of a quote tool. Students will read it as one, and the fixed notice will not undo that.

**What ships instead:**

- **No slider, no gauge, no animated number.** Replace with a static, well-designed presentation of the published scholarship tiers, each tier stating its criteria and its range as policy text.

- **The three flags become explanatory content**, not inputs. Describe what "academic excellence", "distinguished institute", and "financial need" mean as considerations in file review, without computing anything from them.

- **Every range is labelled as policy, not as an outcome.** Approved wording required from the university (G2), of the form: these are the published ranges, the applicable amount is determined by file review and the entrance examination.

- **The CTA changes, see 4.6.**

If the university explicitly wants an interactive estimator and signs off on it in writing, with their own approved disclaimer wording, it can be revisited as a separate scoped item. It is not part of this pass. This is a deliberate reduction in scope, taken because a wrong number here costs more than the module is worth.

### 4.6 Entrance-exam CTA — factual correction

v1 states: "CTA حجز موعد امتحان القبول goes to the Contact page (no booking system exists — noted, not invented)."

**This is incorrect.** The platform has a live interview-booking system: `interview_slots` and `interviews` tables, published slots that applicants book, `bookInterviewSlot`, `completeInterview`, and `cancelInterview` in `admissions-workflow.server`, plus field-protection triggers. It is listed as Live in the feature catalogue.

**Required:** before routing this CTA to a contact form, verify whether the entrance examination is administered through this same slot mechanism. If it is, route the CTA into the real booking flow. If the entrance exam is a distinct process not covered by `interview_slots`, keep the contact-form route and document the reason in the code, so the next person does not repeat the same wrong assumption.

The instinct behind v1's line, refusing to invent a system that does not exist, is exactly right. The instinct was correct and the fact was wrong. Verify before routing.

### 4.7 Accreditation band — gated

Module 8's restyle to a light treatment is correct. The band renders only claims that have cleared G1. If only one accreditation clears, the band shows one. If none clear, the band does not render and the page reflows cleanly. Design it to survive an empty state.

---

## 5. Phase 1 and Phase 3 — approved as written

**Phase 1 shell:** removing the duplicate PIU/PIUSAD stack and the second utility bar is right, the current header carries two competing brand groups. Navigation set, red underline-slide hover, and the config-driven social icon pattern are all correct. The footer ASIC statement is subject to G1, everything else in the footer ships immediately.

**Phase 3 light-theme pass:** correct scope. One addition, `CmsBlocks.tsx` renders the five block types in schema v1.0.0 (hero, rich_text, image, list, cta). Restyle all five, and verify the CMS hero override still drives the new hero component after the redesign, since v1 commits to preserving that override. Test with a real CMS-overridden headline before calling Phase 3 done.

---

## 6. Pre-flight verification gate (new, blocking)

Run before Phase 2 modules are considered complete. Exists because this platform's documented failure mode is silent empty results from missing grants, not errors.

- [ ] **Anonymous read verification.** In a clean session with no authentication, confirm the faculty drawer query returns rows for every one of the seven faculties. Empty result on any faculty means a grant or policy problem, not an empty catalogue. Do not ship until every faculty returns data anonymously.

- [ ] **Live count fallback.** Confirm the "7" / "69+" fallback renders when the count query fails, and that failure does not blank the metrics strip.

- [ ] **Bilingual key parity.** Every new `landing.*`, `footer.*`, `wizard.*`, `scholarship.*` key exists in both `ar.json` and `en.json`. A missing Arabic key is a visible defect on the primary-language site.

- [ ] **RTL and LTR at three widths**, including the drawer's inside-edge direction and the sticky bar's position in both directions.

- [ ] **Contrast pass on every red-on-blue and red-on-white pair**, per §0.3.

- [ ] **Visual regression diff** against the §0.2 baseline. Every intentional change explained, every unintentional one fixed.

- [ ] **Zero authenticated-surface diff.** Confirm no signed-in page changed appearance, per §0.1.

---

## 7. `/apply` reconciliation (blocking, coordination item)

v1 adds `validateSearch` for `level` and `college` to `/apply` and pre-filters `PublicApplicationForm`'s programme picker. Correct in itself, and correctly scoped as presentational prefill only.

**Collision:** `/apply` is concurrently being redesigned to remove the student/instructor role toggle, strip account-and-platform language from the applicant-facing copy, and route homepage traffic straight into the student admission form. Both changes touch the same route and the same component.

**Required:** sequence them, do not merge them blind. Whichever lands second rebases onto the first. The prefill contract, `level` and `college` search params using the same allow-lists as `/programs-info`, survives either ordering and should be stated explicitly in both plans so neither drops it.

Every homepage CTA points at the same post-redesign apply entry point. No CTA may route to a role-selection screen.

---

## 8. Rollback (new)

The plan touches every public route through a shared token layer. Define the reversal before starting.

- Phase 0 is the high-blast-radius change, one commit, independently revertable, no other phase's commits mixed into it.

- Each Phase 2 module is its own commit. A broken wizard must be removable without reverting the hero.

- The generated hero image and the removal of the old building photo go in the same commit, so reverting restores a page with a working image rather than a missing one.

- Because there is no alerting, the first 48 hours after deploy need a human check of the public routes. Name that person before deploying.

---

## 9. Sequencing

| Order | Work | Gate |

|---|---|---|

| 1 | §0.1 token audit, §0.2 baseline | none |

| 2 | Phase 0 tokens and primitives | §0.1 clear |

| 3 | Phase 1 shell (footer statement excluded) | none |

| 4 | Modules 2, 3, 6, 7 | none |

| 5 | Module 1 hero structure, pill config-empty | none |

| 6 | Module 4 wizard, entry-route rules only | G3 for prior-credit copy |

| 7 | Phase 3 light pass | none |

| 8 | Phase 4 icons, a11y, performance | none |

| 9 | §6 pre-flight | blocking |

| 10 | Modules 1 pill, 5, 8, footer statement, populated from config | G1, G2 |

Steps 1 through 9 proceed without waiting for any external document. Step 10 is a config-population exercise measured in minutes once the documents arrive.

---

## 10. Needs from the university

**Blocking for step 10 only:**

1. **Per accreditation claimed** (ASIC, and any other appearing on the site): document copy, issue date, expiry date, verbatim permitted wording, written consent to publish the document.

2. **Scholarship policy**: written confirmation of the current published tiers and criteria, plus their approved disclaimer wording for how amounts are determined.

3. **Prior-credit routes**: registry's approved phrasing for what may be stated about applicants holding a technical-institute qualification.

4. **Admissions cycle state**: the authoritative source for whether registration is currently open, per §4.2.

**Non-blocking:**

5. Social media URLs and the ASIC certificate file, for `public-links.ts`.

6. Confirmation of whether the entrance examination uses the existing interview-slot booking system, per §4.6.

---

## 11. Explicitly out of scope

ShamCash and online payments (frozen by feature flag). Google Meet and any live-session integration. Mobile application. Any change to the signed-in application. Any database schema, RLS policy, or grant change. Any new CMS block type, schema v1.0.0's five types are sufficient for this pass.