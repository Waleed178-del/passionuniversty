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
export const ADMIN_ROLES: AppRole[] = ["super_admin"];

/** Registry / student-affairs desk: identity data, enrolment, documents. */
export const STUDENT_AFFAIRS_ROLES: AppRole[] = [
  "super_admin",
  "staff",
  "student_affairs",
  "registrar",
];

/** Exam board: exam approval, integrity review, grade release. */
export const EXAM_BOARD_ROLES: AppRole[] = ["super_admin", "staff", "exam_board"];

/** Finance desk: invoices, payments, fee schedules. */
export const FINANCE_ROLES: AppRole[] = ["super_admin", "staff", "finance_staff"];

/** Who may decide a profile data-change request. Mirrors `decide_profile_change`. */
export const PROFILE_REVIEWER_ROLES: AppRole[] = ["super_admin", "staff", "student_affairs"];

/** Profile columns the account holder may never edit directly. */
export const LOCKED_PROFILE_FIELDS = [
  "full_name_ar",
  "full_name_en",
  "email",
  "phone",
] as const;
export type LockedProfileField = (typeof LOCKED_PROFILE_FIELDS)[number];
