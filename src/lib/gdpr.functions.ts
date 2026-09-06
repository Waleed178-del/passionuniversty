/** GDPR server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import { correlationIdOf } from "@/lib/correlation";

/** The caller downloads their own personal-data bundle (Art. 15/20). */
export const exportMyData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const { exportOwnData } = await import("@/lib/gdpr.server");
    return exportOwnData({
      supabase: context.supabase,
      userId: context.userId,
      correlationId: correlationIdOf(context),
    });
  });

/** Files an account-erasure request into the staff approval workflow. */
export const requestAccountErasure = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = z
      .object({ note: z.string().max(1000).optional() })
      .optional()
      .safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data ?? {};
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { requestErasure } = await import("@/lib/gdpr.server");
    return requestErasure(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data.note,
    );
  });

/** Staff-only: executes an approved erasure request. */
export const executeErasureRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = z.object({ requestId: z.string().uuid() }).safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { executeErasure } = await import("@/lib/gdpr.server");
    return executeErasure(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data.requestId,
    );
  });

/**
 * Read-only: what the caller would be told if they asked for deletion today.
 * Shown on the Data Protection Office screen so the answer (including the
 * verbatim refusal wording) is visible before anything is filed.
 */
export const myRetentionOutcome = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const { ownRetentionOutcome } = await import("@/lib/gdpr.server");
    return ownRetentionOutcome({
      supabase: context.supabase,
      userId: context.userId,
      correlationId: correlationIdOf(context),
    });
  });
