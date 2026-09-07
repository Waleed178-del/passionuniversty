/** Alumni server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode } from "@/lib/server-errors";
import {
  AlumniQueryInput,
  DecideOutreachInput,
  LogOutreachInput,
  SaveAlumnusInput,
  SaveEmploymentInput,
  SaveFurtherStudyInput,
  UpdateOwnAlumniProfileInput,
} from "@/lib/alumni.schemas";
import { z } from "zod";

type Mod = typeof import("@/lib/alumni.server");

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

export const alumniRegister = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(AlumniQueryInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["alumniRegister"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.alumniRegister(ctxOf(context), data as any);
  });

export const graduationCandidates = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(z.object({ search: z.string().trim().max(120).optional() })))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["graduationCandidates"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.graduationCandidates(ctxOf(context), data as any);
  });

export const saveAlumnus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveAlumnusInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["saveAlumnus"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.saveAlumnus(ctxOf(context), data as any);
  });

export const saveEmployment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveEmploymentInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["saveEmployment"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.saveEmployment(ctxOf(context), data as any);
  });

export const saveFurtherStudy = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveFurtherStudyInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["saveFurtherStudy"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.saveFurtherStudy(ctxOf(context), data as any);
  });

export const logOutreach = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(LogOutreachInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["logOutreach"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.logOutreach(ctxOf(context), data as any);
  });

export const outreachFor = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(z.object({ alumniId: z.string().uuid() })))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["outreachFor"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.outreachFor(ctxOf(context), data as any);
  });

export const myAlumniRecord = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myAlumniRecord"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.myAlumniRecord(ctxOf(context));
  });

export const updateOwnAlumniProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(UpdateOwnAlumniProfileInput))
  .handler(
    async ({ context, data }): Promise<Awaited<ReturnType<Mod["updateOwnAlumniProfile"]>>> => {
      const mod = await import("@/lib/alumni.server");
      return mod.updateOwnAlumniProfile(ctxOf(context), data as any);
    },
  );

export const pendingOutreach = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["pendingOutreach"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.pendingOutreach(ctxOf(context));
  });

export const decideOutreach = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DecideOutreachInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["decideOutreach"]>>> => {
    const mod = await import("@/lib/alumni.server");
    return mod.decideOutreach(ctxOf(context), data as any);
  });
