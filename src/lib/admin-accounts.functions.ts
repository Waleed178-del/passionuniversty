/** Founder-only admin account creation. Logic lives in admin-accounts.server. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import { createAdminAccountSchema } from "@/lib/admin-accounts.schemas";

export const createAdminAccountFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = createAdminAccountSchema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const { createAdminAccount } = await import("@/lib/admin-accounts.server");
    const { authTimeFromClaims } = await import("@/lib/student-password.server");
    const { enforceRateLimit, RATE_RULES } = await import("@/lib/rate-limit.server");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { userId } = context;
    const correlationId = correlationIdOf(context);

    return createAdminAccount(
      {
        callerId: userId,
        callerAuthTime: authTimeFromClaims(context.claims),
        now: () => Date.now(),
        isFounder: async (uid) => {
          const { data: f, error } = await supabaseAdmin.rpc("is_founder", { _uid: uid });
          return error ? false : !!f; // fail closed
        },
        emailExists: async (email) => {
          const { data: p } = await supabaseAdmin
            .from("profiles")
            .select("id")
            .ilike("email", email)
            .maybeSingle();
          return !!p;
        },
        rateLimit: async () => {
          try {
            await enforceRateLimit(RATE_RULES.adminAccountCreate, userId, { userId });
            return true;
          } catch (e) {
            if ((e as Error).message === ErrorCode.RATE_LIMITED) return false;
            throw e;
          }
        },
        createUser: async (email, password, fullName) => {
          const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
            email,
            password,
            email_confirm: true,
            user_metadata: { full_name_en: fullName, requested_role: "staff" },
          });
          if (error || !created.user) fail(ErrorCode.UPSTREAM_FAILED, error, correlationId);
          const id = created.user!.id;
          const { error: pErr } = await supabaseAdmin
            .from("profiles")
            .update({ account_status: "approved", full_name_en: fullName })
            .eq("id", id);
          if (pErr) fail(ErrorCode.INTERNAL, pErr, correlationId);
          return id;
        },
        grantRole: async (uid, role) => {
          const { error } = await supabaseAdmin
            .from("user_roles")
            .insert({ user_id: uid, role: role as never });
          if (error) fail(ErrorCode.INTERNAL, error, correlationId);
        },
        audit: async (action, entityId, metadata) => {
          const { error } = await supabaseAdmin.from("audit_log").insert({
            actor_id: userId,
            action,
            entity: "profiles",
            entity_id: entityId,
            metadata: metadata as never,
            correlation_id: correlationId,
          });
          if (error) fail(ErrorCode.INTERNAL, error, correlationId);
        },
      },
      data,
    );
  });
