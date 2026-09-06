/** Substitute-eligibility server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode } from "@/lib/server-errors";
import {
  SetCourseCompetenciesInput,
  SetInstructorCompetenciesInput,
  SuggestSubstitutesInput,
} from "@/lib/competencies.schemas";

type Mod = typeof import("@/lib/competencies.server");

function validator<T>(schema: { safeParse: (i: unknown) => { success: boolean; data?: T } }) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as T;
  };
}

function ctxOf(context: any) {
  return {
    supabase: context.supabase,
    userId: context.userId,
    correlationId: correlationIdOf(context),
  };
}

export const suggestSubstitutes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SuggestSubstitutesInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["suggestSubstitutes"]>>> => {
    const mod = await import("@/lib/competencies.server");
    return mod.suggestSubstitutes(ctxOf(context), data);
  });

export const competencyRegisters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["competencyRegisters"]>>> => {
    const mod = await import("@/lib/competencies.server");
    return mod.competencyRegisters(ctxOf(context));
  });

export const setInstructorCompetencies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SetInstructorCompetenciesInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["setInstructorCompetencies"]>>> => {
      const mod = await import("@/lib/competencies.server");
      return mod.setInstructorCompetencies(ctxOf(context), data);
    },
  );

export const setCourseCompetencies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SetCourseCompetenciesInput))
  .handler(
    async ({ data, context }): Promise<Awaited<ReturnType<Mod["setCourseCompetencies"]>>> => {
      const mod = await import("@/lib/competencies.server");
      return mod.setCourseCompetencies(ctxOf(context), data);
    },
  );
