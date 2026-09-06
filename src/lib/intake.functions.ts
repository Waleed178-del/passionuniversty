/** Intake server functions. Thin wrappers only — logic lives in intake.server.ts. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";
import {
  DecideIntakeInput,
  GetIntakeInput,
  InstructorApplicationSchema,
  ListIntakeInput,
} from "@/lib/intake.schemas";

function mapError(error: unknown, context?: unknown): never {
  const message = error instanceof Error ? error.message : "";
  if (message === "forbidden") deny(ErrorCode.FORBIDDEN, context);
  if (message === "not_found") throw new Error(ErrorCode.NOT_FOUND);
  if (
    message === "duplicate_national_id" ||
    message === "already_submitted" ||
    message === "already_decided" ||
    message.startsWith("file_")
  ) {
    throw new Error(message);
  }
  fail(ErrorCode.INTERNAL, error);
}

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

type Mod = typeof import("@/lib/intake.server");

export const submitInstructorApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(InstructorApplicationSchema))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["submitInstructorApplication"]>>> => {
      const mod = await import("@/lib/intake.server");
      try {
        return await mod.submitInstructorApplication(
          { supabase: context.supabase, userId: context.userId },
          data,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const getMyInstructorApplication = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myInstructorApplication"]>>> => {
    const mod = await import("@/lib/intake.server");
    try {
      return await mod.myInstructorApplication({
        supabase: context.supabase,
        userId: context.userId,
      });
    } catch (error) {
      mapError(error, context);
    }
  });

export const listInstructorApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ListIntakeInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["listInstructorApplications"]>>> => {
      const mod = await import("@/lib/intake.server");
      try {
        return await mod.listInstructorApplications(
          { supabase: context.supabase, userId: context.userId },
          data,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const getInstructorApplication = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(GetIntakeInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["getInstructorApplication"]>>> => {
      const mod = await import("@/lib/intake.server");
      try {
        return await mod.getInstructorApplication(
          { supabase: context.supabase, userId: context.userId },
          data,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const decideInstructorApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DecideIntakeInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["decideInstructorApplication"]>>> => {
      const mod = await import("@/lib/intake.server");
      try {
        return await mod.decideInstructorApplication(
          { supabase: context.supabase, userId: context.userId },
          data,
        );
      } catch (error) {
        mapError(error, context);
      }
    },
  );

export const amIIntakeReviewer = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<boolean> => {
    const mod = await import("@/lib/intake.server");
    return mod.isIntakeReviewer({ supabase: context.supabase, userId: context.userId });
  });
