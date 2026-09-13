/**
 * Data classification register (plan §0.1, Phase 0 exit gate).
 *
 * The plan's register lived in prose, which meant a new column carrying health
 * or contact data could appear without anyone noticing it had never been
 * classified. This module makes the register executable: every column of every
 * public table is classified, and `src/lib/data-classification.test.ts` fails
 * the build when a column matching a Restricted pattern is added without a
 * decision, or when a registered column disappears (stale register).
 *
 * Classes, and what each one actually buys:
 *
 *  - `restricted`   — encrypted at rest with per-read audit (national ID today).
 *  - `confidential` — RLS-scoped, never exposed to `anon`, reads audited where a
 *                     staff role can see other people's rows.
 *  - `internal`     — RLS-scoped only (names, emails, student numbers, academic
 *                     structure).
 *
 * Nothing here enforces access on its own; it is the inventory the enforcement
 * layers are checked against.
 */

export type DataClass = "restricted" | "confidential" | "internal";

/** `table.column` keys. */
export type ColumnKey = `${string}.${string}`;

/**
 * Column-name patterns that indicate Restricted data. A match must be listed in
 * `RESTRICTED` or `CLASSIFIED_ELSEWHERE`, otherwise the guard test fails: an
 * unclassified health or identifier column is exactly the case the plan's
 * Phase 0 audit was meant to catch before it ships.
 */
export const RESTRICTED_PATTERNS: RegExp[] = [
  /accommodat/i,
  /medical/i,
  /health/i,
  /disabilit/i,
  /allerg/i,
  /diagnos/i,
  /blood_type/i,
  /national_id/i,
  /passport/i,
];

/**
 * Restricted columns and their treatment. The national-ID trio is the sealed
 * form (`*_enc`), the blind index (`*_hash`), the masking tail (`*_last4`) and
 * the key version — the plaintext columns were dropped in Phase 1.7.
 */
export const RESTRICTED: Record<ColumnKey, string> = {
  "students.national_id_enc": "AES-GCM sealed, row-bound; read only through revealNationalId",
  "students.national_id_hash": "HMAC blind index; uniqueness and exact search only",
  "students.national_id_last4": "masking tail; renders •••••1234 without decrypting",
  "students.national_id_keyver": "key version for online rotation",
  "admissions.applicant_national_id_enc": "AES-GCM sealed, row-bound",
  "admissions.applicant_national_id_hash": "HMAC blind index",
  "admissions.applicant_national_id_last4": "masking tail",
  "admissions.applicant_national_id_keyver": "key version",
  "admissions.passport_no":
    "travel-document number from the registration form; officer-only reads, never shown publicly and never used as an identifier",
  "instructor_applications.national_id_enc": "AES-GCM sealed, row-bound",
  "instructor_applications.national_id_hash": "HMAC blind index",
  "instructor_applications.national_id_last4": "masking tail",
  "instructor_applications.national_id_keyver": "key version",
  "national_id_registry.national_id_hash": "HMAC blind index; registry holds no plaintext",
};

/**
 * Columns whose names trip a Restricted pattern but are not themselves personal
 * data — audit plumbing and access bookkeeping about the identifier, not the
 * identifier. Listed so the guard stays a real signal rather than noise.
 */
export const CLASSIFIED_ELSEWHERE: ColumnKey[] = [
  "national_id_access_log.subject_kind",
  "national_id_access_log.subject_id",
  "national_id_access_log.purpose",
  "national_id_access_log.actor_id",
  "national_id_access_log.correlation_id",
  "national_id_access_log.created_at",
  "national_id_access_log.id",
  "national_id_registry.id",
  "national_id_registry.created_at",
  "national_id_registry.student_id",
  "national_id_registry.normalizer_version",
];

/**
 * Confidential columns: RLS-scoped, `anon` never reaches them, and a staff read
 * of somebody else's row lands in `audit_log`. Not encrypted — the plan makes
 * that an explicit priority call (§0), not an omission.
 */
export const CONFIDENTIAL: Record<ColumnKey, string> = {
  "profiles.phone": "contact detail; owner or staff with a profile read",
  "admissions.applicant_phone": "applicant contact detail",
  "admissions.physical_address": "applicant address",
  "admissions.emergency_contact_name": "third-party contact detail",
  "admissions.emergency_contact_phone": "third-party contact detail",
  "admissions.emergency_contact_relation": "third-party relationship",
  "admissions.gender": "special-category-adjacent; collected for reporting only",
  "admissions.nationality": "special-category-adjacent",
  "students.nationality": "special-category-adjacent",
  "instructor_applications.phone": "applicant contact detail",
};

/** Column-name patterns treated as Confidential wherever they appear. */
export const CONFIDENTIAL_PATTERNS: RegExp[] = [
  /(^|_)phone$/i,
  /(^|_)address$/i,
  /emergency_contact/i,
  /(^|_)(dob|date_of_birth|birth_date)$/i,
  /nationality/i,
  /(^|_)gender$/i,
];

/** Tables that are physical estate, not people — `buildings.address` is a place. */
const NON_PERSONAL_TABLES = new Set(["buildings", "rooms", "campuses"]);

/**
 * Pure classifier. Deliberately name-based: it must be able to judge a column
 * that no code reads yet, which is the case the guard test exists for.
 */
export function classifyColumn(table: string, column: string): DataClass {
  const key = `${table}.${column}` as ColumnKey;
  if (key in RESTRICTED) return "restricted";
  if (CLASSIFIED_ELSEWHERE.includes(key)) return "internal";
  if (RESTRICTED_PATTERNS.some((p) => p.test(column))) return "restricted";
  if (key in CONFIDENTIAL) return "confidential";
  if (NON_PERSONAL_TABLES.has(table)) return "internal";
  if (CONFIDENTIAL_PATTERNS.some((p) => p.test(column))) return "confidential";
  return "internal";
}
