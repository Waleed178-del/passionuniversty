/** Leave → timetable resolution server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode } from "@/lib/server-errors";
import { ListLeaveTasksInput, ResolveLeaveTaskInput } from "@/lib/leave-schedule.schemas";

type Mod = typeof import("@/lib/leave-schedule.server");

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

export const listLeaveScheduleTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListLeaveTasksInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["listLeaveScheduleTasks"]>>> => {
      const mod = await import("@/lib/leave-schedule.server");
      return mod.listLeaveScheduleTasks(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    },
  );

export const resolveLeaveScheduleTask = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ResolveLeaveTaskInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["resolveLeaveScheduleTask"]>>> => {
      const mod = await import("@/lib/leave-schedule.server");
      return mod.resolveLeaveScheduleTask(
        {
          supabase: context.supabase,
          userId: context.userId,
          correlationId: correlationIdOf(context),
        },
        data,
      );
    },
  );
