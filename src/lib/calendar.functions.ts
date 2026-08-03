/** Calendar server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";

const Input = z.object({
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const getCalendar = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    const parsed = Input.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { buildCalendar } = await import("@/lib/calendar.server");
    return buildCalendar(
      { supabase: context.supabase, userId: context.userId },
      data.start,
      data.end,
    );
  });
