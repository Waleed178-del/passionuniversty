&nbsp;

## Hard Truth first

1. **This plan is not traceable to Article 11.** It produces a bug list, not acceptance evidence. A finding that is not indexed to a contract article does nothing for the محضر قبول and does nothing for your final payment. That is the single biggest structural defect.

2. **The effort estimate is wrong by roughly an order of magnitude.** 30 pages × 12 combinations × 13 roles is not a plan, it is a wish. Executed literally it is a multi-week sweep with declining signal after the first day. The matrix must be tiered, not crossed.

3. **Creating a rejected-applicant test record is currently forbidden.** The 1 year vs 5 year retention conflict is unresolved. The moment you create that record on a real instance you create an object that policy says must be retained and your cleanup appendix says must be deleted. You would manufacture the exact contradiction you are trying to resolve.

4. **The access-control test as written is shallow.** Requesting a forbidden link only tests the UI route guard. With national ID stored unencrypted, the test that matters is a direct data-layer query using a low-privilege token. If you skip that, you have not tested security, you have tested navigation.

5. **The plan ignores QA Report v1.0.** 38 findings from August 13 exist. Starting a fresh sweep without re-verifying them means you cannot tell a new bug from an unfixed one, and you lose the ability to show Dr. Attar's side a closure trend.

6. **Testing mobile endpoints does not satisfy the mobile acceptance criterion.** No app exists. Endpoint responses are amendment evidence, not delivery evidence. Budget minutes, not hours.

---

# QA Sweep v2.0 — Acceptance-Traceable Role Coverage

## 0. Blocking gate: six decisions before any browser opens

| # | Decision | Recommendation |

|---|---|---|

| D1 | Environment: production or a seeded clone | Clone for all signed-in and write-path testing. Production read-only for public pages. Writing test data to production on a platform with audit logging and database-enforced state machines is irreversible. |

| D2 | Is dark mode in contract scope | Decide now. v1.0 already recommended removing the non-functional toggle. If it stays out, drop it from the matrix and recover roughly 40% of screen passes. |

| D3 | Mobile endpoint depth | Inventory only. One authenticated call per endpoint plus one cross-tenant refusal check. 90 minutes total, filed as amendment evidence. |

| D4 | Code freeze during the sweep | Freeze, or every finding is non-reproducible and the report is contestable. |

| D5 | Founder-only surface | Not simulated. Schedule a 60 minute scripted self-test session with you driving. Otherwise it is a declared coverage gap in the report. |

| D6 | Rejected-applicant record | Blocked until the retention conflict is closed. Test the rejection transition on the clone only. |

No testing starts until D1, D4 and D6 are answered.

## 1. Scope model: tiered, not crossed

**Tier A — full matrix.** Arabic and English, both viewports, dark mode only if D2 keeps it. Applies to money, decisions, grades, identity:

admissions decisions, gradebook and grade release, fees and invoices and on-site payment recording, exam monitoring, student record, documents and ID cards, the entire public site.

**Tier B — Arabic at 390px, English spot check at 1280px.** Everything else signed-in: enrolment, lessons and assignments, attendance, timetable, service requests, staff leave, support tickets, messaging, reports.

**Tier C — single pass, one language, desktop.** Library, alumni, surveys, announcements, the assistant.

Rationale: Arabic at phone width is where layout breaks. English at desktop is where it does not. Test where failures live.

## 2. Data safety protocol

- Every test account uses the `qa2+<role>@piu-syr.education` pattern and a `QA2` name prefix.

- Every record created carries a machine-readable marker in a dedicated field, not just a name convention.

- Notification and email dispatch is disabled or redirected to a sink before the sweep. Otherwise you fire real mail at real staff.

- Roles granted by direct `user_roles` insert are recorded as a **declared blind spot**: the role-assignment workflow itself is never exercised. Add one separate test that grants a role through the real UI path.

- Cleanup appendix becomes a **cleanup and quarantine appendix**. Anything the audit log or a state machine refuses to delete is listed as permanently quarantined, with the reason. Do not assume deletion succeeds.

## 3. Severity rubric, anchored to acceptance

| Level | Definition |

|---|---|

| S0 | Fails a named Article 11 acceptance criterion. Blocks the محضر قبول. |

| S1 | Breaks a core user journey end to end, no workaround. |

| S2 | Degrades a journey, workaround exists. |

| S3 | Cosmetic, copy, or polish. |

Severity is assigned against the contract, not against engineering taste. Anything that cannot be mapped to an article is capped at S2 by definition.

## 4. Access control, three layers

**L1 Route guard.** Request forbidden pages directly as each role.

**L2 Data layer.** Query PII-bearing tables directly with each role's token. National ID, applicant records, grades, invoices. This layer is mandatory and is the real test.

**L3 IDOR.** Substitute another user's identifier into every parameterized route and endpoint.

A pass at L1 with a fail at L2 is an S0 every time.

## 5. Evidence discipline

Every finding carries: `PIU-QA2-<AREA>-<NNN>`, build SHA, timestamp, environment, role, locale, viewport, reproduction steps, expected, observed, suspected cause, Article 11 reference or `none`.

Browser console and network error logs are captured per session and attached. You have no observability infrastructure, so the console is your only telemetry.

## 6. Regression pass against v1.0

Before new exploration, re-verify all 38 findings from `PIU_QA_Testing_Report_v1.0` and mark each Fixed, Partially Fixed, Not Fixed, or Regressed. This runs first because it is the cheapest high-value work in the sweep and it produces the closure trend you will need at acceptance review.

## 7. Deliverables

`docs/qa/QA-REPORT-2026-09-12-v2.0.md` plus:

1. **Article 11 coverage matrix.** Every acceptance item, verdict of Pass, Fail, or Not Testable with reason. This is the document Dr. Attar's side reads.

2. **v1.0 regression table.** 38 rows, four possible states.

3. **Role by role results.** Feature, expected, observed, verdict.

4. **Findings list**, sorted S0 first.

5. **Access control matrix**, three layers, per role.

6. **Localization, theme and layout defects**, with screenshots.

7. **Declared coverage gaps**: founder-only surface, role-assignment path, email deliverability, manuals, recorded walkthroughs, integrations.

8. **Cleanup and quarantine appendix.**

## 8. Exit criteria

The sweep is done when every Article 11 item has a verdict, every S0 has a reproduction and a named owner, the v1.0 regression table is complete, and the quarantine appendix is verified against the database. Not when the pages run out.

## 9. Explicitly out of scope

Fixes. ShamCash. Google Meet. Mobile app UI. Founder-only simulation. Load and performance testing. Cross-browser beyond Chromium and Safari.

## 10. Honest effort

Regression pass: half a day. Tier A: one and a half days. Tier B and C: one day. Access control three layers: half a day. Reporting: half a day. **Four days with a code freeze, assuming the gate decisions land first.** Reported in four batches, one per block, S0 findings escalated immediately rather than held for the batch.