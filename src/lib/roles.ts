/**
 * Role groups.
 *
 * The database is the authority (RLS + `private.has_role`); these groups exist
 * so the UI hides controls the server would refuse anyway, and so a new
 * operational sub-role is added in one place instead of scattered `hasRole`
 * chains. `staff` stays the general umbrella role: every operational sub-role
 * is additive to it, never a replacement.
 */
import type { AppRole } from "@/contexts/AuthContext";

/** Full-platform administrators. */
export const ADMIN_ROLES: AppRole[] = ["super_admin", "admin"];

/**
 * Who may approve or reject pending accounts. `admin` can decide accounts but
 * can never manage roles (that stays founder-only). Mirrors
 * `private.is_account_admin()`.
 */
export const ACCOUNT_ADMIN_ROLES: AppRole[] = ["super_admin", "admin"];

/** Staff departments and the sections each one owns in the UI. */
export const STAFF_DEPARTMENTS = [
  "student_affairs",
  "examinations",
  "registry",
  "general",
] as const;
export type StaffDepartment = (typeof STAFF_DEPARTMENTS)[number];

/** Registry / student-affairs desk: identity data, enrolment, documents. */
export const STUDENT_AFFAIRS_ROLES: AppRole[] = [
  "super_admin",
  "staff",
  "student_affairs",
  "registrar",
];

/**
 * `trainer` is a permission alias to `teacher` until the training-centre phase
 * exists. Every teacher check MUST go through this group (or
 * `private.is_teaching_staff()` in SQL): an alias that fails closed in a few
 * screens is worse than no alias at all.
 */
export const TEACHING_ROLES: AppRole[] = ["teacher", "trainer"];

/** True when the given roles include the teaching alias group. */
export const isTeachingRole = (roles: readonly string[]): boolean =>
  roles.includes("teacher") || roles.includes("trainer");

/** Exam board: exam approval, integrity review, grade release. */
export const EXAM_BOARD_ROLES: AppRole[] = ["super_admin", "staff", "exam_board"];

/** Finance desk: invoices, payments, fee schedules. */
export const FINANCE_ROLES: AppRole[] = ["super_admin", "staff", "finance_staff"];

/** Who may decide a profile data-change request. Mirrors `decide_profile_change`. */
export const PROFILE_REVIEWER_ROLES: AppRole[] = ["super_admin", "staff", "student_affairs"];

/**
 * Who may set a new password for a student account. Plain `staff` also
 * qualifies when its department is `student_affairs` (checked server-side in
 * `student-password.server.ts`, which is the real enforcement).
 */
export const STUDENT_PASSWORD_RESET_ROLES: AppRole[] = [
  "super_admin",
  "admin",
  "student_affairs",
  "registrar",
];

/**
 * Who may open the AI assistant. Any provisioned account (at least one
 * assigned role) — applicants without a role do not get access. Enforced
 * server-side by the RAG engine as well; this list is for the UI gate.
 */
export const ASSISTANT_ROLES: AppRole[] = [
  "student",
  "teacher",
  "staff",
  "trainer",
  "company",
  "super_admin",
  "registrar",
  "department_head",
  "dean",
  "student_affairs",
  "exam_board",
  "finance_staff",
  "admin",
];

/**
 * Founder accounts: the only users who may grant/revoke roles. A granted
 * `super_admin` role does NOT confer founder powers. Must stay in sync with
 * `public.is_founder()` in the database (the real enforcement).
 */
export const FOUNDER_EMAILS = new Set(["waleed.halaoua.dbxv@gmail.com", "abd1.attar@gmail.com"]);
export const isFounderEmail = (email?: string | null) =>
  !!email && FOUNDER_EMAILS.has(email.toLowerCase());

/**
 * Profile columns a generic `staff` account may only reach when its department
 * owns that area. Departmental scoping is a UI/server-side refinement on top
 * of the role checks the database already enforces.
 */
export const DEPARTMENT_SCOPES: Record<StaffDepartment, string[]> = {
  student_affairs: ["students", "admissions", "requests", "documents", "support"],
  examinations: ["exams", "grades", "attendance", "integrity"],
  registry: ["curriculum", "enrolment", "timetable", "transcripts"],
  general: ["support"],
};

/** True when a staff member's department owns the given area. */
export function departmentOwns(
  department: StaffDepartment | null | undefined,
  area: string,
): boolean {
  if (!department) return false;
  return DEPARTMENT_SCOPES[department]?.includes(area) ?? false;
}

/** Profile columns the account holder may never edit directly. */
export const LOCKED_PROFILE_FIELDS = ["full_name_ar", "full_name_en", "email", "phone"] as const;
export type LockedProfileField = (typeof LOCKED_PROFILE_FIELDS)[number];
