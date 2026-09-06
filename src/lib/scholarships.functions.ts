/** Scholarship server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode } from "@/lib/server-errors";
import {
  AwardQueueInput,
  DecideAppealInput,
  DecideAwardInput,
  FileAppealInput,
  ProposeAwardInput,
  SaveProgrammeInput,
} from "@/lib/scholarships.schemas";

type Mod = typeof import("@/lib/scholarships.server");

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

export const listProgrammes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["listProgrammes"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.listProgrammes(ctxOf(context));
  });

export const saveProgramme = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveProgrammeInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["saveProgramme"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.saveProgramme(ctxOf(context), data);
  });

export const awardQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(AwardQueueInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["awardQueue"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.awardQueue(ctxOf(context), data);
  });

export const proposeAward = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(ProposeAwardInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["proposeAward"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.proposeAward(ctxOf(context), data);
  });

export const decideAward = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DecideAwardInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["decideAward"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.decideAward(ctxOf(context), data);
  });

export const myScholarships = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myScholarships"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.myScholarships(ctxOf(context));
  });

export const fileAppeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(FileAppealInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["fileAppeal"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.fileAppeal(ctxOf(context), data);
  });

export const appealQueue = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["appealQueue"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.appealQueue(ctxOf(context));
  });

export const decideAppeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DecideAppealInput))
  .handler(async ({ data, context }): Promise<Awaited<ReturnType<Mod["decideAppeal"]>>> => {
    const mod = await import("@/lib/scholarships.server");
    return mod.decideAppeal(ctxOf(context), data);
  });
