/** Admissions workflow server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";

function validate<T extends z.ZodTypeAny>(schema: T) {
  return (input: unknown) => {
    const parsed = schema.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data as z.infer<T>;
  };
}

const Empty = z.object({}).optional();

const SlotsInput = z.object({
  slots: z
    .array(
      z.object({
        starts_at: z.string().min(4),
        ends_at: z.string().min(4),
        mode: z.enum(["in_person", "online"]),
        location_or_url: z.string().max(500).nullish(),
      }),
    )
    .min(1)
    .max(50),
  interviewerId: z.string().uuid().nullish(),
});

const IdInput = z.object({ id: z.string().uuid() });

const CompleteInput = z.object({
  interviewId: z.string().uuid(),
  notes: z.string().max(4000).nullish(),
  result: z.enum(["pass", "fail", "inconclusive"]),
});

const DecideInput = z.object({
  admissionId: z.string().uuid(),
  decision: z.enum(["admit", "reject", "conditional"]),
  conditions: z.string().max(2000).nullish(),
  reason: z.string().max(2000).nullish(),
});

const OfferInput = z.object({
  admissionId: z.string().uuid(),
  response: z.enum(["accepted", "declined"]),
});

export const listInterviewSlots = createServerFn({ method: "GET" })
  .inputValidator(validate(Empty))
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const { listSlots } = await import("@/lib/admissions-workflow.server");
    return listSlots({ supabase: context.supabase, userId: context.userId });
  });

export const listInterviews = createServerFn({ method: "GET" })
  .inputValidator(validate(Empty))
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const mod = await import("@/lib/admissions-workflow.server");
    return mod.listInterviews({ supabase: context.supabase, userId: context.userId });
  });

export const createInterviewSlots = createServerFn({ method: "POST" })
  .inputValidator(validate(SlotsInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { createSlots } = await import("@/lib/admissions-workflow.server");
    return createSlots({ supabase: context.supabase, userId: context.userId }, data);
  });

export const deleteInterviewSlot = createServerFn({ method: "POST" })
  .inputValidator(validate(IdInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { deleteSlot } = await import("@/lib/admissions-workflow.server");
    return deleteSlot({ supabase: context.supabase, userId: context.userId }, data.id);
  });

export const bookInterviewSlot = createServerFn({ method: "POST" })
  .inputValidator(validate(IdInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { bookSlot } = await import("@/lib/admissions-workflow.server");
    return bookSlot({ supabase: context.supabase, userId: context.userId }, data.id);
  });

export const completeInterview = createServerFn({ method: "POST" })
  .inputValidator(validate(CompleteInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/admissions-workflow.server");
    return mod.completeInterview({ supabase: context.supabase, userId: context.userId }, data);
  });

export const cancelInterview = createServerFn({ method: "POST" })
  .inputValidator(validate(IdInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const mod = await import("@/lib/admissions-workflow.server");
    return mod.cancelInterview({ supabase: context.supabase, userId: context.userId }, data.id);
  });

export const decideAdmission = createServerFn({ method: "POST" })
  .inputValidator(validate(DecideInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { decide } = await import("@/lib/admissions-workflow.server");
    return decide({ supabase: context.supabase, userId: context.userId }, data);
  });

export const respondToAdmissionOffer = createServerFn({ method: "POST" })
  .inputValidator(validate(OfferInput))
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { respondToOffer } = await import("@/lib/admissions-workflow.server");
    return respondToOffer({ supabase: context.supabase, userId: context.userId }, data);
  });
