# PIU VISUAL IDENTITY WAVE — REVIEW AND GO ORDER

### Addendum A to the Master Execution Plan v1.0

**Reviewed:** Lovable's "PIU Visual Identity Alignment Plan" **Against:** the official 15 page identity document, and the in flight public site overhaul **Verdict:** structurally sound, correctly scoped away from business logic, and **not safe to run as written**. Six defects and two sequencing errors below.

---

## PART I — VERDICT IN ONE LINE

Lovable understood the task. It did not read the source document critically enough to notice that **the identity document contradicts itself in three places**, and it scheduled the work in a way that collides with the site overhaul already under way.

Fix the sequencing and close the decisions below, then it is a clean go.

---

## PART II — DEFECTS IN THE SOURCE DOCUMENT

These are errors in the client's own identity guide. Lovable did not flag any of them. They must be resolved before a single component is restyled, because every one of them would otherwise be baked into the product and discovered at acceptance.

### VID-01 — Two different blues, both official


| Location               | Value     | Label                              |
| ---------------------- | --------- | ---------------------------------- |
| Page 2, color palette  | `#003366` | Deep Royal Blue                    |
| Page 12, chart palette | `#003399` | الألوان الأساسية and بيانات رئيسية |


The same document declares two primary blues. `#003399` is visibly lighter and more saturated. Lovable wrote "reconcile chart tokens with the guide's palette" without noticing there is nothing to reconcile against.

**Recommendation:** `#003366` is the brand primary and wins everywhere, including as the first chart color. Treat `#003399` as a page 12 drafting error. Document the decision so nobody re-litigates it in six months.

### VID-02 — The chart palette introduces two colors that do not exist in the brand system

Page 12 data palette: `#003399`, `#0066CC`, `#3399FF`, `#FF6600`, `#FF3333`, `#CC0000`.

`#FF6600` and `#FF3333` appear nowhere in the five token brand palette on page 2. The identity is blue, red, white, and two grays. Charts are being handed an orange.

**Recommendation:** accept the extended palette as **chart only tokens**, namespaced and never usable outside data visualisation. Replace the primary with `#003366` per VID-01. This gives you six distinguishable series without polluting the brand system. State the namespace boundary in code so it cannot leak.

### VID-03 — The institution name appears in five different forms


| Source                       | Form                                            |
| ---------------------------- | ----------------------------------------------- |
| Identity doc page 1 and 8    | جامعة باشن العالمية الأمريكية فرع سورية والخليج |
| Identity doc page 9          | جامعة باشن العالمية - فرع سورية                 |
| Identity doc page 13 footer  | جامعة باشن العالمية الأمريكية سورية             |
| Identity doc pages 14 and 15 | جامعة باشن العالمية الأمريكية الدولية فرع سورية |
| Existing codebase            | جامعة باشن الدولية                              |


The logo mark itself says **Passion International University, Syria & Gulf**.

Worse, the English line on the student card reads **"PASSION INTERNATIONAL AMERICAN INTERNATIONAL UNIVERSITY"**. The word International appears twice. That is a typographic error on a document the university intends to print and hand to every student.

**Recommendation:** D-02 from the master plan holds and hardens. `src/lib/institution.ts` stays frozen. Do not adopt any name form from the identity document. Escalate the student card English error to the client in writing today, because it is printed material and it carries their name.

### VID-04 — Footer design conflicts with the approved information architecture

Page 13 shows a footer link set: عن الجامعة، البرامج الأكاديمية، التسجيل والقبول، الأخبار والفعاليات، المكتبة الرقمية.

The site overhaul just approved a different structure, including الدرجات العلمية، سياسة القبول، and المنح.

**Recommendation:** take the footer **visual treatment** from page 13. Take the **link list** from the approved IA, never from the identity document. Same rule for the contact details on that page, which are visibly sample data including a 2024 copyright line.

### VID-05 — Two competing student card designs, neither marked as approved

Page 14 and page 15 present different layouts. Page 15 is labelled مقترح آخر, a second proposal. Page 15 also introduces two things that are not visual at all:

1. A parent university reference, `Passion International University-USA-PIUSAD | Denver CO`, and a **QR code encoding a Parent University Student ID**. That is a data field and an integration requirement, not a styling instruction.
2. A tagline, عش شغفك واستمتع.

**Recommendation:** the client picks one design. Until then the student card is restyled with tokens only and its layout is not touched. The parent university ID and QR are logged as a **new feature request outside current scope**, not absorbed into a visual identity task.

### VID-06 — The guide has no dark mode, and the brand fails in dark mode

`#003366` on a dark surface is close to unreadable, and `#CC0000` on dark fails AA for body text. The identity document is silent. Lovable's plan says "keep dark mode accessible while retaining the same blue/red identity" as if that were a free operation. It is not. It requires deriving new tints that the client has never approved.

**Recommendation:** lock the public marketing surface to light mode. Keep dark mode for signed in dashboards only, with a documented derivation table of lightened tints, marked clearly as a technical derivation and not part of the approved identity. Do not ship an unapproved brand color on a public page.

---

## PART III — DEFECTS IN LOVABLE'S PLAN

### LP-01 — No asset provenance step. This is the single biggest execution risk.

The plan says "rebuild the 64px favicon from the official transparent mark". It never asks whether a transparent, high resolution source of that mark exists.

Every appearance of the logo in the 15 page document is a raster inside a PDF. If the only available source is a raster with a baked white background, then "background free" means alpha extraction from a bitmap, which on a circular mark with a red outer ring produces a white halo and jagged edges at 16px and 32px. That looks cheap in the one place a user sees your brand a hundred times a day.

**Required before any work starts:** locate and confirm a vector source, SVG or AI or EPS. If none exists, that is its own task and it must be raised to the client, not silently worked around.

### LP-02 — Favicon coverage is incomplete

A 64px favicon is not a favicon set. Required: 16, 32, 48, 180 for Apple touch, 192 and 512 for the manifest, a maskable variant, `site.webmanifest`, and a `theme-color` meta set to `#003366`. Also an Open Graph image, because every link shared on WhatsApp is currently rendering whatever the platform guesses.

### LP-03 — The white plate instruction contradicts the guide and will look wrong

Your instruction is a white plate on every visible logo. Page 4 of the guide explicitly approves the mark on royal blue and on light gray backgrounds.

A white **rectangle** floating on a `#003366` header is a visible defect. The mark is circular.

**Recommendation:** implement the plate as a **circular white plate** sized to the official safe area. It satisfies your instruction, respects the exclusion zone, and reads as intentional on any background. Confirm this before build, because it is a one line decision that is expensive to reverse across every surface.

### LP-04 — Font choice deviates from the guide without saying so

The guide names Roboto Regular for body text and sans serif for headings. It names no Arabic font. Lovable proposes keeping Cairo for Arabic.

Cairo is the right engineering call. It is also an **undocumented deviation from a client approved document**, which is exactly the kind of thing that gets raised at acceptance by someone looking for leverage.

**Recommendation:** keep Cairo, and record it as a named deviation with its justification in the phase report. Arabic body line height stays at 1.8 minimum.

### LP-05 — Icon strategy is undefined

The guide contains two incompatible icon sets. Page 7 is flat two color filled. Page 10 is two color outlined. The project almost certainly uses a monochrome line library.

Hand building thirty custom two color icons is a week of work for near zero user value.

**Recommendation:** keep the existing icon library, apply brand color pairs to it, and match the **weight and roundness** of the page 10 set. Record it as a named deviation like LP-04. Do not let this become a custom icon project.

### LP-06 — No enforcement mechanism

The plan aligns colors once. Nothing stops the next component from introducing a raw hex value.

**Recommendation:** add a lint rule banning raw hex and raw physical direction properties on the public and shared surfaces. One rule, permanently.

---

## PART IV — THE SEQUENCING ERROR, AND THE FIX

Lovable's plan step 4 sweeps every surface. Public pages, admissions, auth, dashboard modules, and the `/m` mobile screens.

**The site overhaul is mid flight.** The homepage is being rebuilt in Wave B. Four degree pages are being created in Wave C. Two policy pages in Wave D.

Running a global restyle across the same files at the same time produces three failures. Merge conflicts. Restyling components that are about to be replaced. And acceptance evidence that proves nothing, because when something breaks you cannot tell whether it was the structural change or the visual one.

### The fix: split the identity work into two waves

**Wave A.5 — Brand foundation. Runs NOW, before Wave B.**

Lovable's steps 1, 2, and 3. Tokens, the shared logo component, the favicon set, and the shared buttons, fields, and cards.

Why now: Waves B, C, and D consume these primitives. Every section of the new homepage, every degree page, and every fee card will be built from these buttons and cards. Build them once, correctly, and the rest of the project inherits it for free. Build them later and you restyle everything twice.

**Wave F — Surface sweep. Runs AFTER Wave D.**

Lovable's steps 4 and 5. The audit of local styles that bypass tokens, the dashboard and `/m` alignment, the charts, and the generated documents.

Why later: you cannot audit for style violations on pages that do not exist yet. Sweeping now guarantees a second sweep.

### Revised wave order

```
A    Skeleton              routes, nav, redirects
A.5  Brand foundation      tokens, logo, favicon, shared controls   ← identity work, part one
B    Signal                homepage rebuild
C    Substance             four degree pages
D    Policy and cleanup    admission policy, scholarships, colleges
F    Surface sweep         full product visual alignment            ← identity work, part two
E    Acceptance hardening  integrity lock, crawl, snapshots, print

```

Note that acceptance hardening moves last, after the surface sweep. Visual regression snapshots taken before the sweep would be obsolete the moment it ran.

---

## PART V — DECISION REGISTER ADDITIONS


| ID       | Question                                      | Recommendation                                                               | Owner  | Blocks       |
| -------- | --------------------------------------------- | ---------------------------------------------------------------------------- | ------ | ------------ |
| **D-09** | `#003366` or `#003399` as primary             | `#003366`. Page 12 is a drafting error                                       | Waleed | A.5          |
| **D-10** | Orange chart colors outside the brand palette | Accept as namespaced chart only tokens                                       | Waleed | A.5          |
| **D-11** | White plate shape on the logo                 | Circular plate at the official safe area, not a rectangle                    | Waleed | A.5          |
| **D-12** | Cairo for Arabic, not in the guide            | Keep Cairo, record as a named deviation                                      | Waleed | A.5          |
| **D-13** | Icon set strategy                             | Existing library with brand color pairs, record as a named deviation         | Waleed | A.5          |
| **D-14** | Dark mode with no approved spec               | Public surface light only. Dashboard dark with a documented derivation table | Waleed | A.5          |
| **D-15** | Which student card design is approved         | Client picks. Until then, tokens only, no layout change                      | Nesren | F            |
| **D-16** | Parent university QR and ID on the card back  | Out of current scope. Log as a separate feature request                      | Waleed | Not blocking |


---

## PART VI — GAP LEDGER ADDITIONS


| #    | Item                                              | Type     | Blocks                     | Owner                      | Status                 |
| ---- | ------------------------------------------------- | -------- | -------------------------- | -------------------------- | ---------------------- |
| G-11 | Vector source of the logo mark, SVG or AI or EPS  | Asset    | A.5, critical path         | Nesren                     | **Open, highest risk** |
| G-12 | Confirmed institution name in Arabic and English  | Content  | A.5 and everything printed | Dr. Attar's side           | Open                   |
| G-13 | Correction of the student card English name error | Content  | F                          | Nesren                     | Open                   |
| G-14 | Approved student card design, page 14 or page 15  | Decision | F                          | Nesren                     | Open                   |
| G-15 | Open Graph social share image                     | Asset    | A.5                        | Nesren or produce in house | Open                   |


---

## PART VII — GO ORDER FOR LOVABLE

> Identity plan reviewed and approved with changes. Do not run it as a single pass. Split it.
>
> **Run now, as Wave A.5, your steps 1, 2, and 3 only.** Stop after step 3. Your steps 4 and 5, the surface sweep and the charts, are deferred until the public site overhaul completes. Do not touch dashboard, `/m`, or generated documents in this wave.
>
> **Before writing any code, report the following.**
>
> 1. The exact source file you will use for the logo. State its format and resolution. If the only available source is a raster with a baked background, stop and report it rather than extracting alpha from a bitmap. A haloed favicon is not acceptable.
> 2. A list of every place the logo currently renders, with file paths.
>
> **Decisions, final.**
>
> 3. Primary blue is `#003366`. The identity document lists `#003399` on its chart page. That is a drafting error. Use `#003366` as the brand primary and as the first chart color.
> 4. The chart palette `#0066CC`, `#3399FF`, `#FF6600`, `#FF3333`, `#CC0000` is accepted as **chart only namespaced tokens**. These colors must not be reachable from any non chart component. Enforce this in code.
> 5. The white plate is **circular**, sized to the official safe area, not a rectangle. A white rectangle on the blue header is a visual defect.
> 6. Keep Cairo for Arabic. Record it in your report as a named deviation from the guide with its justification, since the guide specifies only Roboto.
> 7. Keep the existing icon library with brand color pairs. Match the weight and roundness of the outlined set on page 10 of the guide. Do not build custom icons. Record as a named deviation.
> 8. Dark mode: the public marketing surface is **light mode only**. Dark mode stays for signed in dashboards, with a documented table of derived tints marked clearly as a technical derivation, not approved identity. Never ship an unapproved brand color on a public page.
> 9. Institution name stays frozen in `src/lib/institution.ts`. The identity document contains five different name forms and an English error on the student card. Adopt none of them.
> 10. From page 13 take the footer **visual treatment only**. The link list, contact details, and copyright year come from the project, not from the guide. Those are sample data.
>
> **Add to the wave, not in your plan.**
>
> 11. A full favicon set, not a single 64px file. 16, 32, 48, 180 Apple touch, 192, 512, a maskable variant, `site.webmanifest`, and `theme-color` set to `#003366`. Favicon transparent, launcher icons may keep their required solid background.
> 12. An Open Graph and Twitter card image so shared links render correctly.
> 13. A lint rule banning raw hex values and physical `left` and `right` properties on the public and shared surfaces. Permanent, not a one time cleanup.
>
> **Exit criteria for Wave A.5.** Favicon has verified real alpha at 16 and 32px with no halo. Every visible logo renders on a circular white plate at the official safe area with no crop or distortion. Shared button, field, and card primitives exist and are the only way to build those elements. Zero raw hex on the shared surface and the lint rule is active. No dashboard, `/m`, chart, or generated document file appears in the diff.

---