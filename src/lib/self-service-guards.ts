import { ErrorCode, fail } from "@/lib/server-errors";

/**
 * Pure, testable mirror of the database column guards that protect self-service
 * writes on `admissions`, `students` and `interview_slots`.
 *
 * The database triggers remain the security boundary; these helpers let the
 * server layer refuse (and audit) a tampering attempt before it reaches
 * Postgres, and let the test suite assert the invariants stay enforced.
 *
 * Keep the field lists in sync with:
 *  - protect_admission_decision_fields()
 *  - protect_student_sensitive_fields()
 *  - protect_interview_slot_fields()
 */

/** Columns an applicant may never change on their own admission row. */
export const PROTECTED_ADMISSION_FIELDS = [
  "student_id",
  "status",
  "decision",
  "decision_date",
  "decision_reason",
  "conditions",
  "offer_responded_at",
] as const;

/** Columns a student may never change on their own student row. */
export const PROTECTED_STUDENT_FIELDS = [
  "user_id",
  "student_number",
  "admission_status",
  "national_id_enc",
  "national_id_hash",
  "national_id_last4",
  "national_id_keyver",
  "phone",
  "enrolled_at",
] as const;

/** Slot columns a booking applicant may never rewrite while claiming a slot. */
export const PROTECTED_SLOT_FIELDS = [
  "interviewer_id",
  "starts_at",
  "ends_at",
  "mode",
  "location_or_url",
] as const;

type Row = Record<string, unknown>;

/**
 * Narrows a value the guards have already proven present. Any null that still
 * reaches a database call is a programming error, not a user error, so this
 * throws the stable internal code instead of writing `null` to a column.
 */
export function requireValue<T>(
  value: T | null | undefined,
  label: string,
  entityId: string,
): T {
  if (value === null || value === undefined)
    fail(ErrorCode.INTERNAL, `missing ${label} for ${entityId}`);
  return value;
}

function differs(a: unknown, b: unknown): boolean {
  if (a === b) return false;
  if (a == null && b == null) return false;
  return true;
}

/**
 * Returns the protected columns a patch would change relative to the stored
 * row. An empty array means the patch is safe for a self-service caller.
 */
export function protectedFieldViolations(
  stored: Row,
  patch: Row,
  fields: readonly string[],
): string[] {
  return fields.filter(
    (field) =>
      Object.prototype.hasOwnProperty.call(patch, field) &&
      differs(stored[field], patch[field]),
  );
}

export interface SlotLike {
  is_available?: boolean | null;
  booked_by_student_id?: string | null;
}

export type SlotClaimDecision =
  | { ok: true }
  | { ok: false; reason: "not_found" | "taken" | "no_application" };

/**
 * Decides whether `studentId` may claim `slot`. Only a free, available slot is
 * claimable, and only by an applicant that actually has a student record.
 */
export function slotClaimDecision(
  slot: SlotLike | null | undefined,
  studentId: string | null,
): SlotClaimDecision {
  if (!studentId) return { ok: false, reason: "no_application" };
  if (!slot) return { ok: false, reason: "not_found" };
  if (slot.booked_by_student_id != null) return { ok: false, reason: "taken" };
  if (slot.is_available === false) return { ok: false, reason: "taken" };
  return { ok: true };
}

export interface AdmissionLike {
  student_id?: string | null;
  decision?: string | null;
  offer_response?: string | null;
}

export type OfferResponseDecision =
  | { ok: true }
  | { ok: false; reason: "not_owner" | "no_conditional_offer" | "already_responded" };

/**
 * An applicant may answer an offer only on their own admission, only after the
 * university recorded a conditional decision, and only once.
 */
export function offerResponseDecision(
  admission: AdmissionLike | null | undefined,
  studentId: string | null,
): OfferResponseDecision {
  if (!admission || !studentId || admission.student_id !== studentId)
    return { ok: false, reason: "not_owner" };
  if (admission.decision !== "conditional") return { ok: false, reason: "no_conditional_offer" };
  if (admission.offer_response != null) return { ok: false, reason: "already_responded" };
  return { ok: true };
}
