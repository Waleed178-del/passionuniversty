import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import { securityEventSchema } from "@/lib/security-events.schemas";

/**
 * Reports a denied media permission check or a rejected realtime subscription.
 * Authenticated by design: the actor is taken from the session, never the body.
 */
export const reportSecurityEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = securityEventSchema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const { recordSecurityEvent } = await import("@/lib/security-events.server");
    return recordSecurityEvent(data, context.userId);
  });

/** Staff-only view of denial counters for the current server instance. */
export const readSecurityMetrics = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const roles = (data ?? []).map((r) => r.role as string);
    if (!roles.some((r) => ["staff", "super_admin"].includes(r))) {
      throw new Error(ErrorCode.FORBIDDEN);
    }
    const { securityMetrics } = await import("@/lib/security-events.server");
    return { metrics: securityMetrics() };
  });
