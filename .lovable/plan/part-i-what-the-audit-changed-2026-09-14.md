**PIU PUBLIC SITE — MASTER EXECUTION PLAN**

---

## **PART I — WHAT THE AUDIT CHANGED**

The audit did not confirm the brief. It corrected it in three ways that materially change cost, sequence, and risk. Read these before anything else.

### **Insight 1 — This is a rewiring job, not a build job**

The homepage already contains a pillars block, a pathway navigator, a pathway wizard, a scholarship explainer, and an accreditation band. The brief asked for a features section, a degrees structure, a scholarships page, and an accreditation section. Those are the same things under different names.

**Rule for the whole project: promote and rewire before you create.** Every new section must first be checked against the reuse map in Part IV. A duplicate component on a contractual delivery is not just waste, it is a future maintenance defect and an acceptance argument.

### **Insight 2 — The real critical path is content, not code**

Lovable can finish the structural work in days. Eight content and asset items are blocked on the client. Two of them (professional master, doctorate) block a user path that the master hub page exposes by design. Code velocity is irrelevant while the content pipeline is empty.

**Consequence: the content request goes out today, in parallel with Phase 1.** Part VII contains the message, ready to send.

### **Insight 3 — One client instruction is currently impossible**

Nesren asked to strip general documents from each college page and keep only specialty specific conditions. The audit shows all seven colleges share one requirements list in piu.faculties.detail.requirements. Per college specialty conditions **do not exist as data**. Deleting the general bullets therefore leaves seven pages with an empty or near empty requirements block.

This is not a reason to refuse. It is a reason to split the task into what can ship now and what needs content.

&nbsp;

---

&nbsp;

## **PART II — DECISION REGISTER**

Nothing in Phase 1 or later moves until D-01 through D-04 are closed. D-05 to D-08 are recommendations you can approve in one pass.


|          |                                                                                                                                                                                                                        |                                                                                                                                                                                                                                                                                                                                                                                                                                                |                                                   |              |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------ |
| **ID**   | **Question**                                                                                                                                                                                                           | **Recommendation**                                                                                                                                                                                                                                                                                                                                                                                                                             | **Owner**                                         | **Blocks**   |
| **D-01** | The روزنامة Nesren praised does not exist on the admissions page                                                                                                                                                       | **Do not build a new calendar.** She was looking at the existing cycle card and the duration table. Confirm in one sentence with her, then keep that component untouched and stop calling it a calendar. Building a real academic calendar means publishing dates the registrar has not approved, which is new contractual surface for zero client value.                                                                                      | Nesren                                            | Phase 4      |
| **D-02** | Two institution names live in parallel: جامعة باشن الدولية in code, جامعة باشن العالمية الأمريكية فرع سوريا والخليج in the content sheets                                                                              | **Do not change the institutional name.** Keep src/lib/institution.ts frozen. The long form appears only inside the Bachelor intro paragraph, where the client wrote it as prose, not as a label. This resolves the conflict at zero risk. A real name change is an accreditation and contract level act and needs written confirmation from Dr. Attar's side, never a developer decision.                                                     | Waleed, then Dr. Attar if a change is ever wanted | Phase 3      |
| **D-03** | Current page states a 60% competency exam pass mark and age based Bachelor durations. New sheets say 3 years and an entrance exam with no stated cut-off                                                               | **Split the conflict.** The new positioning block wins on messaging because the client approved it. The 60% figure is **silent, not contradicted**, so keep it inside the steps detail unless the registrar removes it in writing. The age based duration table **does contradict** the approved 3 years and must be reconciled or removed. Two different durations on the same page is the kind of defect that surfaces in acceptance review. | Nesren + registrar                                | Phase 4      |
| **D-04** | Academic Master arithmetic does not reconcile. 1350 per semester and 5400 total implies four semesters. Duration says one and a half years minimum. Credit hours stated as 8 to 12 against 120 to 140 for the Bachelor | **Hold the fees card on /degrees/master/academic until the registrar confirms.** Everything else on that page can ship. Publishing a total a student cannot reach at the stated minimum duration is a consumer complaint and a refund argument.                                                                                                                                                                                                | Nesren + registrar                                | Phase 3 exit |
| **D-05** | Content lives in src/i18n/*.json with CMS overrides. The brief specifies a typed src/content/[degrees.ar](http://degrees.ar).ts                                                                                        | **Approve the typed module for degree sheets only.** The sheets are structured records, not UI strings, and a typed module is diffable against the client PDF. Everything else stays in i18n. Register an English mirror stub so the bilingual layer does not break. Accept deliberately that two content systems now exist and document the boundary.                                                                                         | Waleed                                            | Phase 3      |
| **D-06** | Scholarship gating SCHOLARSHIP_POLICY.approved                                                                                                                                                                         | **Keep it in force.** The new page ships behind the same gate. Ungated scholarship claims are a legal statement, not marketing copy.                                                                                                                                                                                                                                                                                                           | Waleed                                            | Phase 4      |
| **D-07** | College requirements are one shared list, per college conditions do not exist                                                                                                                                          | **Two step.** Step one ships now: strip general documents from the shared list and add the link to /admission-policy. Step two waits for seven specialty condition sets from the colleges.                                                                                                                                                                                                                                                     | Waleed now, Nesren for content                    | Phase 5      |
| **D-08** | /accreditations route already exists, and the brief asks for a new accreditation homepage section                                                                                                                      | **The homepage section is a teaser that links to /accreditations.** Do not duplicate the content. Promote the existing accreditation band into the new position rather than building a second one.                                                                                                                                                                                                                                             | Waleed                                            | Phase 2      |


&nbsp;

---

&nbsp;

## **PART III — THE GAP LEDGER**

Track this table in every phase report. A phase cannot be declared complete while an item it depends on is open.


|       |                                                  |               |                   |                |                           |
| ----- | ------------------------------------------------ | ------------- | ----------------- | -------------- | ------------------------- |
| **#** | **Item**                                         | **Type**      | **Blocks**        | **Owner**      | **Status**                |
| G-01  | Blended learning hero image                      | Asset         | Phase 2 hero      | Nesren         | Open                      |
| G-02  | Accreditation body logos                         | Asset         | Phase 2 section 3 | Nesren         | Open                      |
| G-03  | Accreditation section body copy                  | Content       | Phase 2 section 3 | Nesren         | Open                      |
| G-04  | Five ما يميز الجامعة card descriptions           | Content       | Phase 2 section 4 | Nesren         | Open                      |
| G-05  | ماجستير التأهيل والتخصص full content sheet       | Content       | Phase 3 route     | Nesren         | Open, exposed to visitors |
| G-06  | الدكتوراه full content sheet                     | Content       | Phase 3 route     | Nesren         | Open, exposed to visitors |
| G-07  | Scholarship page body and announcement text      | Content       | Phase 4           | Nesren         | Open                      |
| G-08  | Seven per college specialty admission conditions | Content       | Phase 5 step two  | Nesren + deans | Open                      |
| G-09  | Academic Master fee and duration confirmation    | Data          | Phase 3 exit      | Registrar      | Open, see D-04            |
| G-10  | Confirmation of the روزنامة element              | Clarification | Phase 4           | Nesren         | Open, see D-01            |


**Escalation rule.** Any item still open seven days after the request is raised to Dr. Attar's side in writing with its acceptance impact stated. Silence on a content gap becomes a schedule defense at acceptance, not a surprise.

&nbsp;

---

&nbsp;

## **PART IV — REUSE MAP**

Lovable must fill in file paths and verdicts in the Phase 2 report before writing any new component.


|                        |                                      |                                                                                                                             |
| ---------------------- | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| **Existing component** | **New role**                         | **Action**                                                                                                                  |
| Hero                   | Hero, section 1                      | Rewire. New tagline, animation, logo scale, placeholder image, welcome text relocated                                       |
| Metrics strip          | Stats strip, section 2               | Reorder only. مدمج first, ٧ كليات second. Kill the trailing whitespace gap                                                  |
| Accreditation band     | Section 3 ثقة أكاديمية تتجاوز الحدود | **Promote and move up.** Restyle with the map background and logo rail. Links to /accreditations. Do not build a second one |
| Pillars, four cards    | Section 4 ما يميز الجامعة            | Extend from four cards to the five approved cards. Card 2 links to /admission-policy                                        |
| Pathway navigator      | /degrees overview page               | Evaluate for reuse. If it already visualises paths, move it or mirror it instead of building a new overview                 |
| Pathway wizard         | Admission policy support             | Evaluate. It may already implement the اختر تخصصك وقدّم الملف flow                                                          |
| Scholarship explainer  | /scholarships page body              | Promote into the new route. Homepage keeps a teaser only                                                                    |
| CMS block layer        | All new sections                     | Confirm whether new sections must be CMS overridable or hardcoded. Answer this in the Phase 2 report                        |


&nbsp;

---

&nbsp;

## **PART V — WAVE SCHEDULE**

Waves are the scheduling layer. Lovable's phase numbers stay exactly as they are so nothing drifts between the two documents.

### **Wave A — Skeleton (Lovable Phase 1)**

Starts immediately. Depends on no client content.

Nested nav type, الدرجات العلمية dropdown, المنح entry, rename to سياسة القبول, permanent redirect from /admissions-info, eight route shells, sitemap entries.

**Entry:** Phase 0 accepted. **Exit:** zero 404s, dropdown keyboard and RTL correct, old URL redirects with a 301 equivalent, sitemap regenerated, every shell renders a branded placeholder rather than an error.

### **Wave B — Signal (Lovable Phase 2)**

Runs in parallel with the content request. Ships with placeholders where G-01 to G-04 are open.

**Entry:** D-08 approved, reuse map filled in. **Exit:** section order exact, whitespace defect gone, logo sharp at 1x and 2x, tagline animates and respects reduced motion, no nested interactive elements, contrast AA over the map background, every placeholder registered in the gap ledger.

**Do not present Wave B to the client as finished.** Present it as structurally complete and content pending, with the gap ledger attached. That framing protects the schedule.

### **Wave C — Substance (Lovable Phase 3)**

The highest value wave. Four approved content sheets become four live pages.

**Entry:** D-02 and D-05 approved. **Exit:** every Arabic string passes a literal diff against the brief, quick facts card pins to the inline start on desktop and collapses on mobile, fees render as financial cards, the master hub forks with equal weight, the two unapproved pages show a dignified content pending state, D-04 resolved or the Academic Master fee card held back.

### **Wave D — Policy and cleanup (Lovable Phases 4 and 5)**

**Entry:** D-01, D-03, D-06, D-07 closed. **Exit:** documents list rendered from one shared module in all three locations, announcement banner renders nothing when empty, zero occurrences of the removed general document strings on any college route, zero occurrences of الدبلوم التمهيدي inside any college page, per college before and after diff delivered.

### **Wave E — Acceptance hardening (new, not in the original brief)**

This wave does not exist in Lovable's plan. Add it. It is what converts a finished site into a signed محضر قبول.

1. **Content integrity lock.** A test that diffs [degrees.ar](http://degrees.ar).ts against a committed snapshot of the client approved sheets. Any silent edit to approved academic or financial copy fails the build. Cheap to write, and it ends the entire category of "who changed the fee" disputes.
2. **Link and route sweep.** Automated crawl of every public route asserting zero 404s and zero dead CTAs.
3. **RTL visual snapshot set** at 360, 768, 1280, 1920 across all new pages.
4. **Redirect and SEO integrity.** Old admissions URL, canonical tags, hreflang for the ar and en pair, sitemap correctness.
5. **Print stylesheet for degree pages.** Each degree page maps one to one onto the sheet the admissions staff already send to applicants by hand. A print view turns every page into a shareable one pager at near zero cost and removes a daily manual task for the client. High leverage, add it.
6. **Conversion events on the master fork.** Instrument the two CTAs on /degrees/master. Within weeks the client learns which track applicants actually want. It costs one line per button and it gives you a data point no competitor delivery will have.
7. **Acceptance walkthrough recording** of the public surface, filed against Article 11.

&nbsp;

---

&nbsp;

## **PART VI — RISK REGISTER**


|        |                                                                       |                              |            |                                                                                                      |
| ------ | --------------------------------------------------------------------- | ---------------------------- | ---------- | ---------------------------------------------------------------------------------------------------- |
| **ID** | **Risk**                                                              | **Likelihood**               | **Impact** | **Control**                                                                                          |
| R-01   | Content gaps stall Waves B to D and consume the schedule              | High                         | High       | Request sent today, seven day escalation rule, gap ledger in every report                            |
| R-02   | Master hub exposes two dead end forks to real visitors                | High if G-05 stays open      | Medium     | Dignified content pending state, and the fork does not ship live until at least one side is complete |
| R-03   | Published fee or duration figures do not reconcile                    | Confirmed on Academic Master | High       | D-04 hold, content integrity lock in Wave E                                                          |
| R-04   | Institution name inconsistency reaches printed or accredited material | Medium                       | High       | D-02 freeze, name changes only on written confirmation                                               |
| R-05   | Duplicate components created because reuse was skipped                | Medium                       | Medium     | Reuse map is a Phase 2 entry condition                                                               |
| R-06   | Two content systems diverge over time                                 | Medium                       | Medium     | Documented boundary, degrees module is sheets only                                                   |
| R-07   | College pages ship with empty requirements after the strip            | High if done in one step     | Medium     | D-07 two step approach, link line added in step one                                                  |
| R-08   | Scope creep from "while you are in there" client requests             | High                         | High       | Every new request enters the decision register with a wave assignment. Nothing is absorbed silently  |


&nbsp;

---

&nbsp;

## **PART VII — READY TO SEND**

### **VII.A — Go order for Lovable, Phase 1**

Phase 0 audit accepted. Decisions below are final for now. Proceed with Phase 1 only, then stop.

1. Institution name is frozen. Keep src/lib/institution.ts unchanged. The long form appears only inside the Bachelor intro paragraph as prose.
2. Approved: typed src/content/[degrees.ar](http://degrees.ar).ts for the four degree sheets only. Everything else stays in i18n. Create an English mirror stub.
3. Scholarship gating stays in force.
4. The homepage accreditation section is a teaser linking to the existing /accreditations route. Promote and move the existing accreditation band. Do not build a second one.
5. Calendar, pass mark, and Academic Master fees are pending client answers. Do not touch them in Phase 1.

Additionally, before Phase 2 begins, deliver a reuse verdict table for these existing components: pillars block, pathway navigator, pathway wizard, scholarship explainer, accreditation band. For each one state promote, rewire, or retire, with the file path and the reason. Do not create any new component that duplicates an existing one.

Also state in the Phase 1 report whether new sections must remain CMS overridable.

  


&nbsp;

---

&nbsp;

## **PART VIII — ACCEPTANCE TRACEABILITY**

Every wave exit report is filed against the acceptance criteria, not against a task list. The finish line is the محضر قبول, not a green build.


|          |                                                                                                  |
| -------- | ------------------------------------------------------------------------------------------------ |
| **Wave** | **Evidence filed**                                                                               |
| A        | Route map, redirect proof, sitemap diff                                                          |
| B        | Section order screenshots at four breakpoints, accessibility score before and after, gap ledger  |
| C        | Literal string diff against the four client sheets, fee card screenshots, content pending states |
| D        | Per college before and after bullet diff, shared module import proof                             |
| E        | Crawl report, RTL snapshot set, print view samples, recorded walkthrough                         |


Anything the client asked for that was not built appears in the report as a named gap with an owner. Nothing disappears quietly. At acceptance the record shows every request either delivered or blocked on the client, with dates.

  
