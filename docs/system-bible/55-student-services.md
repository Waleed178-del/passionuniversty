# 55 — Student services: scholarships, library, alumni, surveys, offline

These five modules were built as one programme of work. They share the
platform's rules: the database is the source of truth (RLS plus triggers),
screens never re-implement a rule, and every privileged action is audited.

## Scholarships and fee waivers

- A programme defines the kind of help (`percentage`, `fixed`, `full_waiver`),
  its budget and its seat count. Seat count is the number of **active or
  approved awards** at any moment; ended, revoked and rejected awards free a
  seat again. The cap is enforced in the database, not in the screen.
- An award moves `proposed → approved → active → ended`, with `revoked` and
  `rejected` as terminal refusals. Only finance and registry roles may approve;
  the awarding officer may not approve their own proposal.
- An award applies to the student's invoice as a waiver or discount line, so
  the balance recomputation triggers handle the money — no parallel arithmetic.
- **Appeals**: a student may appeal a rejection or revocation once per award.
  An appeal is `submitted → reviewed → upheld | denied`; the decision note is
  mandatory and is retained for accreditor audit exports.

## Library

- Titles hold bibliographic data; **copies** are the lendable objects and carry
  condition (`good`, `worn`, `damaged`, `missing`, `withdrawn`).
- A loan is refused when the borrower already holds an overdue copy. The
  **overdue grace period** is counted in whole days after the due date; a copy
  is overdue from the first day after the due date, and reminders start after
  the grace period ends.
- **Lost / damaged write-off**: an incident (`lost`, `damaged`, `write_off`)
  closes the loan, marks the copy accordingly and writes an immutable audit
  row. A write-off never deletes history.
- Reservations queue in order; returning a reserved copy promotes the next
  person to `ready_for_pickup` automatically.

## Alumni

- An alumni record is created from the graduation workflow, not by hand.
- **Consent**: contact consent is stamped when given and never backdated or
  edited in place; withdrawing consent is a new state, not an erasure of the
  log. No outreach is sent to a record without active consent.
- Employment is recorded with a sector taxonomy plus employer and title;
  further study is recorded separately.
- **Outcome metrics** are computed on read, never cached, and are withheld for
  any cohort below the minimum size so an individual cannot be identified.
- Retention follows the authoritative schedule in `80-privacy-gdpr.md`.

## Surveys (questionnaires)

- Two kinds: `course_feedback` and `graduate` follow-up.
- **Anonymity is structural.** A response row carries the form, the course and
  the time — never the respondent. Whether a person answered is recorded on
  their invitation row, in a different table, so "who still owes an answer" and
  "what was said" cannot be joined. Answer rows are not readable by any
  application role; only aggregate reads exist.
- **Minimum responses**: results are withheld below the form's threshold, and
  never shown below three responses whatever the threshold says.
- A teacher may only see results for a course they teach; officers see all
  aggregates. Results aggregate by course, never pooled across a group small
  enough to identify a person.
- One response per person per form per course, enforced by a unique key on the
  invitation, not by the screen.

## Offline reading

- **Saved lessons**: a reader may save a course's written lessons to their own
  browser. Files and videos are never copied. Everything saved is cleared on
  sign out.
- **Service worker** (`public/sw.js`): only `GET` is ever served from cache.
  Any write attempted offline is refused with an explicit error, never queued —
  nobody may believe a submission went through.
- **Cache versioning**: each release uses a new cache name and deletes the
  previous ones on activation, so a stale page cannot outlive an update.
  Authentication traffic is never cached.
- A saved copy shows the date it was saved, and a saved course older than seven
  days is treated as stale and refreshed once the connection returns.
