/** Dashboard server functions. Thin wrappers only — logic lives in dashboard.server.ts. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";

const Input = z.object({ role: z.string().max(40).optional() });

export const getDashboard = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    const parsed = Input.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { buildDashboard } = await import("@/lib/dashboard.server");
    return buildDashboard(
      { supabase: context.supabase, userId: context.userId },
      data.role ?? null,
    );
  });
