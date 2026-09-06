/**
 * Retention / erasure matrix — pure logic, unit-testable.
 *
 * AUTHORITATIVE SCHEDULE (approved decision, September 2026). The periods below
 * override every earlier figure in the documentation. In particular the old
 * "rejected applicant = 1 year" figure is WRONG: admissions files and ID scans
 * carry a statutory 5-year obligation, and 5 years is the legally binding number.
 *
 * | Situation           | Retention                                        |
 * |---------------------|--------------------------------------------------|
 * | Rejected applicant  | 5 years from the final admissions decision       |
 * | Withdrawn applicant | 5 years from the withdrawal date                 |
 * | Enrolled            | enrolment + 6 years after last activity          |
 * | Graduated           | transcripts permanent; supporting records 6 years|
 * | Dismissed           | 6 years from the dismissal decision              |
 *
 * Erasure of the government identifier is therefore NOT unconditional. A request
 * that conflicts with retention gets a DOCUMENTED REFUSAL — the date or event the
 * record is held until, the basis, and the Data Protection Office contact —
 * never a silent no-op.
 *
 * Independently of the clock, erasure is refused while the record is under an
 * active legal hold, audit, complaint, litigation or regulatory investigation,
 * or while it is needed for accreditation or statutory reporting (`ActiveHold`).
 *
 * Stated plainly: erasure here means the ciphertext column is nulled. There is
 * one key per version, not per subject, so crypto-shredding is not available in
 * this design and no stronger guarantee is implied.
 *
 * Note on audit logs: `audit_log` is kept for 7 years for financial and identity
 * disputes, so it deliberately outlives the records it describes. That is
 * intentional and must not be "harmonised" with the periods above.
 */

export type SubjectState =
  | "no_record"
  | "applicant_pending"
  | "applicant_rejected"
  | "applicant_withdrawn"
  | "enrolled"
  | "graduated"
  | "dismissed";

export interface RetentionRule {
  /** Years the identifier and supporting records are kept after the reference date. 0 = erase now. */
  identifierYears: number;
  /** Why, in the words an auditor (or the data subject) will be given. */
  basis: string;
}

/** Reference date = the subject's last activity (see `LAST_ACTIVITY_COLUMNS`). */
export const RETENTION_MATRIX: Record<SubjectState, RetentionRule> = {
  no_record: { identifierYears: 0, basis: "no academic record to retain" },
  applicant_pending: {
    identifierYears: 0,
    basis: "application not yet decided; withdrawal erases the identifier",
  },
  applicant_rejected: {
    identifierYears: 5,
    basis: "statutory retention of admissions files and identity scans",
  },
  applicant_withdrawn: {
    identifierYears: 5,
    basis: "statutory retention of admissions files and identity scans",
  },
  enrolled: {
    identifierYears: 6,
    basis: "active academic record, plus six years after last academic activity",
  },
  graduated: {
    identifierYears: 6,
    basis: "supporting records for six years after graduation (transcripts are permanent)",
  },
  dismissed: {
    identifierYears: 6,
    basis: "disciplinary record and re-admission checks for six years after the decision",
  },
};

/**
 * "Last activity" is not a sentence — it is a column, per record type. These are
 * the exact columns the clock is read from, in priority order: the first
 * non-null value wins. Nothing else may be used as a reference date.
 */
export const LAST_ACTIVITY_COLUMNS = {
  /** Applicants (rejected / withdrawn): the final admissions decision. */
  admission: ["admissions.decided_at", "admissions.updated_at", "admissions.created_at"],
  /** Enrolled students: newest of these across the student's rows. */
  enrolled: [
    "enrollments.computed_at",
    "enrollments.created_at",
    "attendance_records.session_date",
    "students.updated_at",
  ],
  /** Graduates: graduation stamp, else the last change to the student row. */
  graduated: ["students.updated_at", "students.enrolled_at", "students.created_at"],
  /** Dismissal: the decision recorded on the student row. */
  dismissed: ["students.updated_at", "students.created_at"],
} as const;

/**
 * A reason the record may not be erased that has nothing to do with the clock.
 * Rows come from `public.legal_holds` where `released_at is null`.
 */
export interface ActiveHold {
  kind:
    | "legal_hold"
    | "audit"
    | "complaint"
    | "litigation"
    | "regulatory"
    | "accreditation"
    | "statutory_reporting";
  reason: string;
}

const HOLD_WORDING: Record<ActiveHold["kind"], string> = {
  legal_hold: "an active legal hold",
  audit: "an active audit",
  complaint: "an open complaint",
  litigation: "ongoing litigation",
  regulatory: "a regulatory investigation",
  accreditation: "accreditation reporting",
  statutory_reporting: "statutory reporting",
};

/** Where a data subject is told to write. Overridable per deployment. */
export const DPO_EMAIL = "dpo@piu-syr.education";

/** Maps the stored admission status onto a retention state. */
export function classifySubject(input: {
  hasStudentRecord: boolean;
  admissionStatus?: string | null;
  graduated?: boolean;
  dismissed?: boolean;
  hasEnrollments?: boolean;
}): SubjectState {
  if (!input.hasStudentRecord) return "no_record";
  if (input.dismissed) return "dismissed";
  if (input.graduated) return "graduated";
  switch (input.admissionStatus) {
    case "rejected":
      return "applicant_rejected";
    case "deferred":
      return "applicant_withdrawn";
    case "draft":
    case "submitted":
    case "under_review":
    case "conditional_accept":
      return input.hasEnrollments ? "enrolled" : "applicant_pending";
    default:
      return "enrolled";
  }
}

export interface ErasureDecision {
  state: SubjectState;
  /** Whether the identifier may be erased now. */
  identifier: "erase" | "retain";
  /** ISO date on which erasure becomes lawful, when retained on the clock. */
  retainedUntil?: string;
  /** Set when the refusal comes from a hold rather than the clock. */
  hold?: ActiveHold;
  basis: string;
  /** Verbatim wording to show the data subject when retained. */
  message?: string;
  /** Transcripts are never erased; always true for a graduate. */
  transcriptPermanent?: boolean;
}

/** Required refusal wording. `until` is a date or a named event. */
export function refusalMessage(until: string, dpoEmail: string = DPO_EMAIL): string {
  return (
    `Your request for deletion cannot be completed because the University is required to retain ` +
    `this record until ${until} under the applicable retention policy or legal obligation. ` +
    `The record will not be used for unrelated purposes during this period unless legally required. ` +
    `You may contact the Data Protection Office at ${dpoEmail} to request correction or restriction.`
  );
}

/** Transcripts are outside the clock entirely. */
export const TRANSCRIPT_REFUSAL =
  "Academic transcripts are retained permanently to verify awards and cannot be deleted.";

/**
 * Decides the identifier outcome. Behavioural data (sessions, notifications,
 * AI history) is always erased and is not routed through here — only the
 * statutorily retained identifier is.
 */
export function decideIdentifierErasure(input: {
  state: SubjectState;
  referenceDate: string | Date;
  now?: Date;
  /** Open rows from `legal_holds`; any one of them refuses erasure. */
  holds?: ActiveHold[];
  dpoEmail?: string;
}): ErasureDecision {
  const rule = RETENTION_MATRIX[input.state];
  const now = input.now ?? new Date();
  const transcriptPermanent = input.state === "graduated" ? true : undefined;

  const hold = (input.holds ?? [])[0];
  if (hold) {
    return {
      state: input.state,
      identifier: "retain",
      hold,
      basis: `${HOLD_WORDING[hold.kind]} (${hold.reason})`,
      message: refusalMessage(
        `${HOLD_WORDING[hold.kind]} is concluded`,
        input.dpoEmail ?? DPO_EMAIL,
      ),
      transcriptPermanent,
    };
  }

  const reference = new Date(input.referenceDate);
  if (rule.identifierYears === 0 || Number.isNaN(reference.getTime())) {
    return { state: input.state, identifier: "erase", basis: rule.basis, transcriptPermanent };
  }
  const until = new Date(reference);
  until.setUTCFullYear(until.getUTCFullYear() + rule.identifierYears);
  if (until.getTime() <= now.getTime()) {
    return { state: input.state, identifier: "erase", basis: rule.basis, transcriptPermanent };
  }
  const retainedUntil = until.toISOString().slice(0, 10);
  return {
    state: input.state,
    identifier: "retain",
    retainedUntil,
    basis: rule.basis,
    message: refusalMessage(retainedUntil, input.dpoEmail ?? DPO_EMAIL),
    transcriptPermanent,
  };
}
