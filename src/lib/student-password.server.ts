/**
 * Staff-initiated student password reset.
 *
 * Authorisation is decided here, on the server, before any privileged call:
 *  1. caller holds a reset role (or is `staff` in the student-affairs department);
 *  2. caller signed in recently (fresh authentication);
 *  3. target is not the caller, holds `student`, holds no staff/admin role and
 *     is not a founder account;
 *  4. rate limits for both the caller and the target.
 * Every outcome — success or refusal — writes one audit row. The password itself
 * is never logged, stored or returned.
 *
 * Dependencies are injected so the decision logic is unit-testable.
 */
import { STUDENT_PASSWORD_RESET_ROLES } from "@/lib/roles";
import type { ResetStudentPasswordValue } from "@/lib/student-password.schemas";

/** Any of these on the target means it is not a plain student account. */
const PRIVILEGED_TARGET_ROLES = [
  "teacher",
  "trainer",
  "staff",
  "super_admin",
  "admin",
  "registrar",
  "department_head",
  "dean",
  "student_affairs",
  "exam_board",
  "finance_staff",
  "company",
];

/** Maximum age of the caller's sign-in, in seconds. */
export const REAUTH_MAX_AGE_SECONDS = 12 * 60 * 60;

export type ResetDenial =
  | "forbidden_role"
  | "reauth_required"
  | "not_found"
  | "self_target"
  | "not_student"
  | "privileged_target"
  | "rate_limited";

export interface ResetDeps {
  callerId: string;
  /** Unix seconds of the caller's most recent sign-in (from the token), if known. */
  callerAuthTime: number | null;
  now: () => number;
  callerRoles: () => Promise<string[]>;
  callerDepartment: () => Promise<string | null>;
  targetOf: (studentId: string) => Promise<{ userId: string; email: string | null } | null>;
  rolesOf: (userId: string) => Promise<string[]>;
  isFounder: (userId: string) => Promise<boolean>;
  /** Returns false when the budget is exhausted. */
  rateLimit: (kind: "actor" | "target", subject: string) => Promise<boolean>;
  setPassword: (userId: string, password: string) => Promise<void>;
  /** Signs the user out on every device; returns how many sessions ended. */
  revokeSessions: (userId: string) => Promise<number>;
  audit: (action: string, studentId: string, metadata: Record<string, unknown>) => Promise<void>;
  notify: (userId: string) => Promise<void>;
}

export type ResetResult = { ok: true; changedAt: string } | { ok: false; reason: ResetDenial };

/** Most recent sign-in time from the JWT `amr` list (falls back to none). */
export function authTimeFromClaims(claims: unknown): number | null {
  const amr = (claims as { amr?: Array<{ timestamp?: number }> } | null)?.amr;
  if (!Array.isArray(amr)) return null;
  const times = amr.map((a) => Number(a?.timestamp)).filter((n) => Number.isFinite(n) && n > 0);
  return times.length ? Math.max(...times) : null;
}

export function callerMayReset(roles: string[], department: string | null): boolean {
  if (roles.some((r) => STUDENT_PASSWORD_RESET_ROLES.includes(r as never))) return true;
  return roles.includes("staff") && department === "student_affairs";
}

export async function resetStudentPassword(
  deps: ResetDeps,
  input: ResetStudentPasswordValue,
): Promise<ResetResult> {
  const deny = async (reason: ResetDenial, extra: Record<string, unknown> = {}) => {
    await deps.audit("student.password.reset_denied", input.studentId, { reason, ...extra });
    return { ok: false as const, reason };
  };

  const [roles, department] = await Promise.all([deps.callerRoles(), deps.callerDepartment()]);
  if (!callerMayReset(roles, department)) return deny("forbidden_role");

  const nowSec = Math.floor(deps.now() / 1000);
  if (deps.callerAuthTime == null || nowSec - deps.callerAuthTime > REAUTH_MAX_AGE_SECONDS) {
    return deny("reauth_required");
  }

  const target = await deps.targetOf(input.studentId);
  if (!target) return deny("not_found");
  const meta = { target_user_id: target.userId };
  if (target.userId === deps.callerId) return deny("self_target", meta);

  const targetRoles = await deps.rolesOf(target.userId);
  if (!targetRoles.includes("student")) return deny("not_student", meta);
  if (
    targetRoles.some((r) => PRIVILEGED_TARGET_ROLES.includes(r)) ||
    (await deps.isFounder(target.userId))
  ) {
    return deny("privileged_target", meta);
  }

  if (!(await deps.rateLimit("actor", deps.callerId))) return deny("rate_limited", meta);
  if (!(await deps.rateLimit("target", target.userId))) return deny("rate_limited", meta);

  await deps.setPassword(target.userId, input.newPassword);
  const sessionsRevoked = await deps.revokeSessions(target.userId);
  const changedAt = new Date(deps.now()).toISOString();
  await deps.audit("student.password.reset", input.studentId, {
    ...meta,
    target_email: target.email,
    reason: input.reason,
    changed_at: changedAt,
    sessions_revoked: sessionsRevoked,
  });
  await deps.notify(target.userId).catch(() => undefined);
  return { ok: true, changedAt };
}
