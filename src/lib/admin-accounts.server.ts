/**
 * Founder-only creation of admin accounts.
 * Order: founder check → fresh sign-in → rate limit → create → role → audit.
 * Every outcome writes one audit row. The generated password is returned once
 * to the caller and never stored or logged.
 */
import { generateStudentPassword } from "@/lib/admissions-provision";
import { REAUTH_MAX_AGE_SECONDS } from "@/lib/student-password.server";
import type { CreateAdminAccountValue } from "@/lib/admin-accounts.schemas";

export type AdminCreateDenial =
  "forbidden_role" | "reauth_required" | "email_exists" | "rate_limited";

export interface AdminCreateDeps {
  callerId: string;
  callerAuthTime: number | null;
  now: () => number;
  isFounder: (userId: string) => Promise<boolean>;
  emailExists: (email: string) => Promise<boolean>;
  rateLimit: () => Promise<boolean>;
  /** Creates a confirmed, approved account; returns its id. */
  createUser: (email: string, password: string, fullName: string) => Promise<string>;
  grantRole: (userId: string, role: string) => Promise<void>;
  audit: (
    action: string,
    entityId: string | null,
    metadata: Record<string, unknown>,
  ) => Promise<void>;
  generatePassword?: () => string;
}

export type AdminCreateResult =
  | { ok: true; userId: string; email: string; password: string; role: string }
  | { ok: false; reason: AdminCreateDenial };

export async function createAdminAccount(
  deps: AdminCreateDeps,
  input: CreateAdminAccountValue,
): Promise<AdminCreateResult> {
  const base = { target_email: input.email, role: input.role };
  const deny = async (reason: AdminCreateDenial) => {
    await deps.audit("admin.account.create_denied", null, { ...base, reason });
    return { ok: false as const, reason };
  };

  if (!(await deps.isFounder(deps.callerId))) return deny("forbidden_role");
  const nowSec = Math.floor(deps.now() / 1000);
  if (deps.callerAuthTime == null || nowSec - deps.callerAuthTime > REAUTH_MAX_AGE_SECONDS) {
    return deny("reauth_required");
  }
  if (!(await deps.rateLimit())) return deny("rate_limited");
  if (await deps.emailExists(input.email)) return deny("email_exists");

  const password = (deps.generatePassword ?? generateStudentPassword)();
  const userId = await deps.createUser(input.email, password, input.fullName);
  await deps.grantRole(userId, input.role);
  await deps.audit("admin.account.created", userId, {
    ...base,
    target_user_id: userId,
    reason: input.reason,
    created_at: new Date(deps.now()).toISOString(),
  });
  return { ok: true, userId, email: input.email, password, role: input.role };
}
