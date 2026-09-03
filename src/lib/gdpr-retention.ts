/**
 * Retention / erasure matrix (plan §1.8) — pure logic, unit-testable.
 *
 * Erasure of the government identifier is NOT unconditional. An enrolled or
 * graduated student's record is under a statutory retention obligation, and the
 * national ID is part of what makes a degree verifiable. So an erasure request
 * that conflicts with retention gets a DOCUMENTED REFUSAL — a reason and the
 * date on which erasure becomes lawful — never a silent no-op.
 *
 * Stated plainly, as the plan requires: erasure here means the ciphertext column
 * is nulled. There is one key per version, not per subject, so crypto-shredding
 * is not available in this design and no stronger guarantee is implied.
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
  /** Years the identifier must be kept after the reference date. 0 = erase now. */
  identifierYears: number;
  /** Why, in the words an auditor (or the data subject) will be given. */
  basis: string;
}

/** Reference date = the subject's last academic activity, else record creation. */
export const RETENTION_MATRIX: Record<SubjectState, RetentionRule> = {
  no_record: { identifierYears: 0, basis: "no academic record to retain" },
  applicant_pending: {
    identifierYears: 0,
    basis: "application not yet decided; withdrawal erases the identifier",
  },
  applicant_rejected: { identifierYears: 1, basis: "appeal window on the admission decision" },
  applicant_withdrawn: { identifierYears: 1, basis: "appeal window on the admission decision" },
  enrolled: { identifierYears: 10, basis: "active academic record and degree verifiability" },
  graduated: { identifierYears: 50, basis: "lifetime degree and transcript verification" },
  dismissed: { identifierYears: 10, basis: "disciplinary record and re-admission checks" },
};

/** Maps the stored admission status onto a retention state. */
export function classifySubject(input: {
  hasStudentRecord: boolean;
  admissionStatus?: string | null;
  graduated?: boolean;
  hasEnrollments?: boolean;
}): SubjectState {
  if (!input.hasStudentRecord) return "no_record";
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
  /** ISO date on which erasure becomes lawful, when retained. */
  retainedUntil?: string;
  basis: string;
}

/**
 * Decides the identifier outcome. Behavioural data (sessions, notifications,
 * AI history) is always erased and is not routed through here — only the
 * statutorily retained identifier is.
 */
export function decideIdentifierErasure(input: {
  state: SubjectState;
  referenceDate: string | Date;
  now?: Date;
}): ErasureDecision {
  const rule = RETENTION_MATRIX[input.state];
  const now = input.now ?? new Date();
  const reference = new Date(input.referenceDate);
  if (rule.identifierYears === 0 || Number.isNaN(reference.getTime())) {
    return { state: input.state, identifier: "erase", basis: rule.basis };
  }
  const until = new Date(reference);
  until.setUTCFullYear(until.getUTCFullYear() + rule.identifierYears);
  if (until.getTime() <= now.getTime()) {
    return { state: input.state, identifier: "erase", basis: rule.basis };
  }
  return {
    state: input.state,
    identifier: "retain",
    retainedUntil: until.toISOString().slice(0, 10),
    basis: rule.basis,
  };
}
