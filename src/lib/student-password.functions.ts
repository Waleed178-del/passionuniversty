/** Staff-initiated student password reset. Thin wrapper; logic lives in the .server module. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import { resetStudentPasswordSchema } from "@/lib/student-password.schemas";

export const resetStudentPasswordFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = resetStudentPasswordSchema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const { resetStudentPassword, authTimeFromClaims } =
      await import("@/lib/student-password.server");
    const { enforceRateLimit, RATE_RULES } = await import("@/lib/rate-limit.server");
    const { supabase, userId } = context;
    const correlationId = correlationIdOf(context);
    // Admin client is only loaded; it is used solely after every check passes,
    // except for the audit/notification writes which are not client-writable.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    return resetStudentPassword(
      {
        callerId: userId,
        callerAuthTime: authTimeFromClaims(context.claims),
        now: () => Date.now(),
        callerRoles: async () => {
          const { data: rows } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", userId);
          return (rows ?? []).map((r) => r.role as string);
        },
        callerDepartment: async () => {
          const { data: p } = await supabase
            .from("profiles")
            .select("department")
            .eq("id", userId)
            .maybeSingle();
          return (p?.department as string | null) ?? null;
        },
        targetOf: async (studentId) => {
          // Caller-scoped read: a caller who cannot see the student cannot target it.
          const { data: s } = await supabase
            .from("students")
            .select("user_id")
            .eq("id", studentId)
            .maybeSingle();
          if (!s?.user_id) return null;
          const { data: p } = await supabaseAdmin
            .from("profiles")
            .select("email")
            .eq("id", s.user_id)
            .maybeSingle();
          return { userId: s.user_id, email: p?.email ?? null };
        },
        rolesOf: async (uid) => {
          const { data: rows } = await supabaseAdmin
            .from("user_roles")
            .select("role")
            .eq("user_id", uid);
          return (rows ?? []).map((r) => r.role as string);
        },
        isFounder: async (uid) => {
          const { data: f, error } = await supabaseAdmin.rpc("is_founder", { _uid: uid });
          return error ? true : !!f; // fail closed
        },
        rateLimit: async (kind, subject) => {
          try {
            await enforceRateLimit(
              kind === "actor"
                ? RATE_RULES.studentPasswordResetActor
                : RATE_RULES.studentPasswordResetTarget,
              subject,
              { userId },
            );
            return true;
          } catch (e) {
            if ((e as Error).message === ErrorCode.RATE_LIMITED) return false;
            throw e;
          }
        },
        setPassword: async (uid, password) => {
          const { error } = await supabaseAdmin.auth.admin.updateUserById(uid, { password });
          if (error) fail(ErrorCode.UPSTREAM_FAILED, error, correlationId);
        },
        revokeSessions: async (uid) => {
          const { data: n, error } = await supabaseAdmin.rpc("revoke_user_sessions", {
            _user_id: uid,
          });
          if (error) fail(ErrorCode.INTERNAL, error, correlationId);
          return Number(n ?? 0);
        },
        audit: async (action, studentId, metadata) => {
          const { error } = await supabaseAdmin.from("audit_log").insert({
            actor_id: userId,
            action,
            entity: "students",
            entity_id: studentId,
            metadata: metadata as never,
            correlation_id: correlationId,
          });
          if (error) fail(ErrorCode.INTERNAL, error, correlationId);
        },
        notify: async (uid) => {
          await supabaseAdmin.from("notifications").insert({
            user_id: uid,
            source_system: "system",
            title: "تم تغيير كلمة المرور / Password changed",
            message:
              "قامت إدارة الجامعة بتغيير كلمة مرورك. إن لم تطلب ذلك فتواصل مع شؤون الطلاب. / The university administration changed your password. Contact Student Affairs if you did not request this.",
            link: "/settings",
          });
        },
      },
      data,
    );
  });
