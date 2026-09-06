/** Survey server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode } from "@/lib/server-errors";
import {
  DeleteQuestionInput,
  FormIdInput,
  InviteAudienceInput,
  SaveFormInput,
  SaveQuestionInput,
  SubmitSurveyInput,
  SurveyResultsInput,
} from "@/lib/surveys.schemas";

type Mod = typeof import("@/lib/surveys.server");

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

export const listForms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["listForms"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.listForms(ctxOf(context));
  });

export const saveForm = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveFormInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["saveForm"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.saveForm(ctxOf(context), data as any);
  });

export const saveQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SaveQuestionInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["saveQuestion"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.saveQuestion(ctxOf(context), data as any);
  });

export const deleteQuestion = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(DeleteQuestionInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["deleteQuestion"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.deleteQuestion(ctxOf(context), data as any);
  });

export const inviteAudience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(InviteAudienceInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["inviteAudience"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.inviteAudience(ctxOf(context), data as any);
  });

export const myInvitations = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["myInvitations"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.myInvitations(ctxOf(context));
  });

export const surveyQuestions = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(FormIdInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["surveyQuestions"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.surveyQuestions(ctxOf(context), data as any);
  });

export const submitSurvey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SubmitSurveyInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["submitSurvey"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.submitSurvey(ctxOf(context), data as any);
  });

export const surveyResults = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(SurveyResultsInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["surveyResults"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.surveyResults(ctxOf(context), data as any);
  });

export const myFeedbackCourses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(validator(FormIdInput))
  .handler(async ({ context, data }): Promise<Awaited<ReturnType<Mod["myFeedbackCourses"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.myFeedbackCourses(ctxOf(context), data as any);
  });

export const publishedFeedbackForms = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Awaited<ReturnType<Mod["publishedFeedbackForms"]>>> => {
    const mod = await import("@/lib/surveys.server");
    return mod.publishedFeedbackForms(ctxOf(context));
  });
