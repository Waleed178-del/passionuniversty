/**
 * Thin wrapper around the demo-data seeder. Super admin only.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

export const seedDemoDataFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: roles } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    if (!(roles ?? []).some((r: { role: string }) => r.role === "super_admin")) {
      deny(ErrorCode.FORBIDDEN, context);
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { seedDemoData } = await import("@/lib/seed-demo.server");
    try {
      return await seedDemoData(supabaseAdmin as never);
    } catch (error) {
      return fail(ErrorCode.INTERNAL, error);
    }
  });
