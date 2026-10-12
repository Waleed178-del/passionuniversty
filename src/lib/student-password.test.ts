import { describe, expect, it, vi } from "vitest";
import {
  authTimeFromClaims,
  REAUTH_MAX_AGE_SECONDS,
  resetStudentPassword,
  type ResetDeps,
} from "@/lib/student-password.server";
import { resetStudentPasswordSchema } from "@/lib/student-password.schemas";

const NOW = 1_800_000_000_000;
const STUDENT_ID = "11111111-1111-4111-8111-111111111111";
const input = { studentId: STUDENT_ID, newPassword: "Secret123x", reason: "Forgot at desk" };

function deps(over: Partial<ResetDeps> & { roles?: string[]; targetRoles?: string[] } = {}) {
  const audits: Array<{ action: string; metadata: Record<string, unknown> }> = [];
  const setPassword = vi.fn(async () => undefined);
  const notify = vi.fn(async () => undefined);
  const revokeSessions = vi.fn(async () => 2);
  const d: ResetDeps = {
    callerId: "caller",
    callerAuthTime: NOW / 1000 - 60,
    now: () => NOW,
    callerRoles: async () => over.roles ?? ["student_affairs"],
    callerDepartment: async () => null,
    targetOf: async () => ({ userId: "target", email: "s@x.edu" }),
    rolesOf: async () => over.targetRoles ?? ["student"],
    isFounder: async () => false,
    rateLimit: async () => true,
    setPassword,
    revokeSessions,
    audit: async (action, _id, metadata) => {
      audits.push({ action, metadata });
    },
    notify,
    ...over,
  };
  return { d, audits, setPassword, notify, revokeSessions };
}

describe("resetStudentPassword authorisation", () => {
  it.each(["super_admin", "admin", "student_affairs", "registrar"])("allows %s", async (role) => {
    const { d, audits, setPassword, notify, revokeSessions } = deps({ roles: [role] });
    const res = await resetStudentPassword(d, input);
    expect(res.ok).toBe(true);
    expect(setPassword).toHaveBeenCalledWith("target", "Secret123x");
    expect(notify).toHaveBeenCalledWith("target");
    expect(revokeSessions).toHaveBeenCalledWith("target");
    expect(audits[0].metadata).toMatchObject({ sessions_revoked: 2 });
    expect(audits).toHaveLength(1);
    expect(audits[0].action).toBe("student.password.reset");
    expect(audits[0].metadata).toMatchObject({
      target_user_id: "target",
      reason: "Forgot at desk",
    });
    expect(JSON.stringify(audits)).not.toContain("Secret123x");
  });

  it.each([["teacher"], ["student"], ["finance_staff"], ["exam_board"], ["staff"], []])(
    "refuses %s",
    async (...roles) => {
      const { d, audits, setPassword } = deps({ roles: roles.filter(Boolean) as string[] });
      const res = await resetStudentPassword(d, input);
      expect(res).toEqual({ ok: false, reason: "forbidden_role" });
      expect(setPassword).not.toHaveBeenCalled();
      expect(audits[0].action).toBe("student.password.reset_denied");
    },
  );

  it("never signs anyone out when the reset is refused", async () => {
    const { d, revokeSessions } = deps({ roles: ["teacher"] });
    await resetStudentPassword(d, input);
    expect(revokeSessions).not.toHaveBeenCalled();
  });

  it("allows plain staff in the student-affairs department only", async () => {
    const ok = deps({ roles: ["staff"], callerDepartment: async () => "student_affairs" });
    expect((await resetStudentPassword(ok.d, input)).ok).toBe(true);
    const no = deps({ roles: ["staff"], callerDepartment: async () => "examinations" });
    expect(await resetStudentPassword(no.d, input)).toEqual({
      ok: false,
      reason: "forbidden_role",
    });
  });

  it("requires a recent sign-in", async () => {
    const stale = deps({ callerAuthTime: NOW / 1000 - REAUTH_MAX_AGE_SECONDS - 1 });
    expect(await resetStudentPassword(stale.d, input)).toEqual({
      ok: false,
      reason: "reauth_required",
    });
    const missing = deps({ callerAuthTime: null });
    expect((await resetStudentPassword(missing.d, input)).ok).toBe(false);
    expect(missing.setPassword).not.toHaveBeenCalled();
  });

  it("refuses unknown student, self, non-student, staff and founder targets", async () => {
    const cases: Array<[Partial<ResetDeps> & { targetRoles?: string[] }, string]> = [
      [{ targetOf: async () => null }, "not_found"],
      [{ targetOf: async () => ({ userId: "caller", email: null }) }, "self_target"],
      [{ targetRoles: ["teacher"] }, "not_student"],
      [{ targetRoles: ["student", "staff"] }, "privileged_target"],
      [{ targetRoles: ["student", "super_admin"] }, "privileged_target"],
      [{ isFounder: async () => true }, "privileged_target"],
    ];
    for (const [over, reason] of cases) {
      const { d, setPassword, audits } = deps(over);
      expect(await resetStudentPassword(d, input)).toEqual({ ok: false, reason });
      expect(setPassword).not.toHaveBeenCalled();
      expect(audits[0].action).toBe("student.password.reset_denied");
    }
  });

  it("never signs anyone out when the reset is refused", async () => {
    const { d, revokeSessions } = deps({ roles: ["teacher"] });
    await resetStudentPassword(d, input);
    expect(revokeSessions).not.toHaveBeenCalled();
  });

  it("stops when the rate limit is exhausted", async () => {
    const { d, setPassword } = deps({ rateLimit: async (kind) => kind !== "target" });
    expect(await resetStudentPassword(d, input)).toEqual({ ok: false, reason: "rate_limited" });
    expect(setPassword).not.toHaveBeenCalled();
  });
});

describe("input and claims", () => {
  it("validates password strength and reason", () => {
    expect(resetStudentPasswordSchema.safeParse(input).success).toBe(true);
    for (const bad of [
      { ...input, newPassword: "short1" },
      { ...input, newPassword: "onlyletters" },
      { ...input, newPassword: "12345678" },
      { ...input, newPassword: "a1".repeat(40) },
      { ...input, reason: "no" },
      { ...input, studentId: "not-a-uuid" },
    ]) {
      expect(resetStudentPasswordSchema.safeParse(bad).success).toBe(false);
    }
  });

  it("reads the latest sign-in time from amr", () => {
    expect(authTimeFromClaims({ amr: [{ timestamp: 10 }, { timestamp: 30 }] })).toBe(30);
    expect(authTimeFromClaims({})).toBeNull();
    expect(authTimeFromClaims(null)).toBeNull();
  });
});
