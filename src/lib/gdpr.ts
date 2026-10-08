/**
 * GDPR / privacy primitives — pure logic shared by the server module and tests.
 *
 * Two surfaces:
 *  - Export (Art. 15/20): which tables make up a user's personal-data bundle
 *    and how each is scoped to the caller.
 *  - Erasure (Art. 17): an erasure is a `requests` row of type "other" whose
 *    metadata carries `kind: "gdpr_erasure"`; staff approve it through the
 *    normal stage chain, then `executeErasure` anonymises the identity while
 *    academic and financial records are retained (statutory retention).
 */
import { ErrorCode } from "@/lib/server-errors";

export const ERASURE_KIND = "gdpr_erasure";
/** Erasure rides the generic request workflow so stages, SLA and the queue UI apply. */
export const ERASURE_REQUEST_TYPE = "other";

/** Roles allowed to execute an approved erasure (mirrors identity-data ownership). */
export const ERASURE_EXECUTOR_ROLES = [
  "super_admin",
  "staff",
  "student_affairs",
  "registrar",
] as const;

export interface ExportSection {
  /** Key in the exported bundle. */
  key: string;
  table: string;
  /** Column compared against the caller's user id or student id. */
  ownerColumn: string;
  scope: "user" | "student";
}

/**
 * Storage-layer identifier columns. They are internal cryptographic material
 * (ciphertext, blind index, key version) and never belong in a personal-data
 * bundle: the subject is entitled to their identifier, not to our key handling.
 */
export const IDENTIFIER_STORAGE_COLUMNS = [
  "national_id_enc",
  "national_id_hash",
  "national_id_keyver",
  "applicant_national_id_enc",
  "applicant_national_id_hash",
  "applicant_national_id_keyver",
] as const;

/**
 * Replaces the storage columns of one exported row with the plaintext the
 * subject is entitled to (plan §1.5 owner-self-read rule). Pure so the shape
 * is testable without a decrypt.
 */
export function withOwnIdentifier<T extends Record<string, unknown>>(
  row: T,
  plainId: string | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const column of IDENTIFIER_STORAGE_COLUMNS) delete out[column];
  if ("national_id_enc" in row || "applicant_national_id_enc" in row) {
    out["national_id"] = plainId;
  }
  return out;
}

/**
 * The personal-data bundle, ordered. Every query runs as the caller (RLS
 * applies), so even a mistake here cannot leak another user's rows.
 */
export const EXPORT_SECTIONS: ExportSection[] = [
  { key: "profile", table: "profiles", ownerColumn: "id", scope: "user" },
  { key: "student_record", table: "students", ownerColumn: "user_id", scope: "user" },
  { key: "enrollments", table: "enrollments", ownerColumn: "student_id", scope: "student" },
  { key: "lesson_progress", table: "lesson_progress", ownerColumn: "student_id", scope: "student" },
  {
    key: "preference_submissions",
    table: "preference_submissions",
    ownerColumn: "student_id",
    scope: "student",
  },
  { key: "invoices", table: "invoices", ownerColumn: "student_id", scope: "student" },
  { key: "payment_records", table: "payment_records", ownerColumn: "student_id", scope: "student" },
  { key: "receipts", table: "receipts", ownerColumn: "student_id", scope: "student" },
  { key: "requests", table: "requests", ownerColumn: "requester_id", scope: "user" },
  {
    key: "data_change_requests",
    table: "data_change_requests",
    ownerColumn: "user_id",
    scope: "user",
  },
  { key: "support_tickets", table: "support_tickets", ownerColumn: "requester_id", scope: "user" },
  { key: "notifications", table: "notifications", ownerColumn: "user_id", scope: "user" },
  { key: "ai_usage", table: "ai_usage", ownerColumn: "user_id", scope: "user" },
  // Admission applications are personal data too: they hold the passport
  // number, guardian contact and uploaded document paths.
  { key: "applications", table: "admissions", ownerColumn: "provisioned_user_id", scope: "user" },
];

/**
 * Application columns erased with the subject. The academic record is retained
 * under the retention matrix, but the travel document number and the guardian's
 * contact details have no retention basis once the subject is erased.
 */
export function erasedApplicationColumns() {
  return {
    passport_no: null,
    guardian_full_name: null,
    guardian_relation: null,
    guardian_phone: null,
  };
}

export function buildExportFilename(now: Date = new Date()): string {
  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  return `piu-data-export-${stamp}.json`;
}

export const ERASED_NAME_AR = "مستخدم محذوف";
export const ERASED_NAME_EN = "Erased user";

/** The identity scrub applied to `profiles` on erasure. */
export function anonymizedProfile(userId: string) {
  return {
    full_name_ar: ERASED_NAME_AR,
    full_name_en: ERASED_NAME_EN,
    email: `erased-${userId}@erased.invalid`,
    phone: null,
    avatar_url: null,
  };
}

/** Storage prefixes owned by the user; objects under them are removed on erasure. */
export function erasureStorageTargets(userId: string): { bucket: string; prefix: string }[] {
  return [
    { bucket: "avatars", prefix: userId },
    { bucket: "private-docs", prefix: userId },
    { bucket: "applicant-docs", prefix: userId },
  ];
}

export interface ErasureRequestLike {
  id: string;
  requester_id: string;
  status: string;
  metadata?: Record<string, unknown> | null;
}

export function isErasureRequest(
  request: ErasureRequestLike | null | undefined,
): request is ErasureRequestLike {
  return request?.metadata?.["kind"] === ERASURE_KIND;
}

/** An erasure that is still moving through (or past) approval but not yet executed. */
export function isPendingErasure(request: ErasureRequestLike | null | undefined): boolean {
  if (!isErasureRequest(request)) return false;
  if (request.metadata?.["executed_at"]) return false;
  return ["open", "in_review", "approved"].includes(request.status);
}

/** Throws a stable ErrorCode when the request cannot drive an erasure execution. */
export function assertErasureExecutable(
  request: ErasureRequestLike | null | undefined,
): asserts request is ErasureRequestLike {
  if (!request) throw new Error(ErrorCode.NOT_FOUND);
  if (!isErasureRequest(request)) throw new Error(ErrorCode.INVALID_INPUT);
  if (request.metadata?.["executed_at"]) throw new Error(ErrorCode.INVALID_INPUT);
  if (request.status !== "approved") throw new Error(ErrorCode.FORBIDDEN);
}
