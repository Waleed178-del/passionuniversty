/** Proctoring overview server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

const OverviewInput = z.object({
  examId: z.string().uuid().nullish(),
  studentId: z.string().uuid().nullish(),
  severity: z.enum(["warning", "violation"]).nullish(),
  page: z.number().int().min(1).max(500).optional(),
  pageSize: z.number().int().min(5).max(100).optional(),
});

const AttemptInput = z.object({ attemptId: z.string().uuid() });

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  fail(ErrorCode.INTERNAL, error);
}

export const getProctoringOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = OverviewInput.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ context, data }) => {
    const mod = await import("@/lib/proctoring.server");
    try {
      return await mod.getProctoringOverview(
        { supabase: context.supabase, userId: context.userId },
        data,
      );
    } catch (error) {
      mapError(error, context);
    }
  });

export const getAttemptIntegrity = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = AttemptInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ context, data }) => {
    const mod = await import("@/lib/proctoring.server");
    try {
      return await mod.getAttemptIntegrity(
        { supabase: context.supabase, userId: context.userId },
        data.attemptId,
      );
    } catch (error) {
      mapError(error, context);
    }
  });
