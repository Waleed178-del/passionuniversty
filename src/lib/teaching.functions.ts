/** Teacher self-service server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, fail } from "@/lib/server-errors";
import { SubmitLeaveInput } from "@/lib/teaching.schemas";

type Mod = typeof import("@/lib/teaching.server");

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

export const getTeachingLoad = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["teachingLoad"]>>> => {
    const mod = await import("@/lib/teaching.server");
    return mod.teachingLoad({ supabase: context.supabase, userId: context.userId });
  });

export const listMyLeaveRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myLeaveRequests"]>>> => {
    const mod = await import("@/lib/teaching.server");
    return mod.myLeaveRequests({ supabase: context.supabase, userId: context.userId });
  });

export const submitLeaveRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SubmitLeaveInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["submitLeaveRequest"]>>> => {
    const mod = await import("@/lib/teaching.server");
    try {
      return await mod.submitLeaveRequest(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      if (message.includes(ErrorCode.FORBIDDEN)) throw error;
      if (message.includes(ErrorCode.INVALID_INPUT)) throw error;
      fail(ErrorCode.INTERNAL, error);
    }
  });
