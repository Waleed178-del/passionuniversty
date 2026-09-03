/** Global search server function. Thin wrapper — logic lives in search.server.ts. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";

const Input = z.object({ q: z.string().min(1).max(80) });

export const globalSearch = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    const parsed = Input.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }) => {
    const { runSearch } = await import("@/lib/search.server");
    const { correlationIdOf } = await import("@/lib/correlation");
    return runSearch(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data.q,
    );

  });
