import { z } from "zod";

export const SURVEY_KINDS = ["course_feedback", "graduate"] as const;
export const QUESTION_KINDS = ["rating", "single_choice", "multi_choice", "text"] as const;
export type SurveyKind = (typeof SURVEY_KINDS)[number];
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/** Results stay hidden until this many responses exist — anonymity, not policy. */
export const DEFAULT_MIN_RESPONSES = 5;
export const RATING_SCALE = [1, 2, 3, 4, 5] as const;

const uuid = z.string().uuid();

export function isOpen(
  form: { is_published?: boolean | null; opens_at?: string | null; closes_at?: string | null },
  now: Date = new Date(),
): boolean {
  if (form.is_published !== true) return false;
  if (form.opens_at && new Date(form.opens_at).getTime() > now.getTime()) return false;
  if (form.closes_at && new Date(form.closes_at).getTime() < now.getTime()) return false;
  return true;
}

/** Aggregation refuses to reveal anything below the threshold. */
export function canShowResults(responseCount: number, minResponses: number): boolean {
  return responseCount >= Math.max(3, minResponses);
}

export function averageRating(ratings: readonly number[]): number | null {
  const values = ratings.filter((r) => Number.isFinite(r));
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 100) / 100;
}

export function tally(values: readonly string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const v of values) out[v] = (out[v] ?? 0) + 1;
  return out;
}

/** An answer must actually answer its question when the question is required. */
export function answerIsEmpty(a: {
  rating?: number | null;
  choices?: readonly string[] | null;
  textValue?: string | null;
}): boolean {
  if (typeof a.rating === "number") return false;
  if ((a.choices ?? []).length > 0) return false;
  if ((a.textValue ?? "").trim().length > 0) return false;
  return true;
}

export const SaveFormInput = z.object({
  id: uuid.optional(),
  kind: z.enum(SURVEY_KINDS),
  titleAr: z.string().trim().min(2).max(200),
  titleEn: z.string().trim().min(2).max(200),
  introAr: z.string().trim().max(2_000).optional(),
  introEn: z.string().trim().max(2_000).optional(),
  termId: uuid.optional(),
  opensAt: z.string().optional(),
  closesAt: z.string().optional(),
  isPublished: z.boolean().default(false),
  minResponses: z.number().int().min(3).max(100).default(DEFAULT_MIN_RESPONSES),
});

export const SaveQuestionInput = z.object({
  id: uuid.optional(),
  formId: uuid,
  ordinal: z.number().int().min(1).max(200),
  kind: z.enum(QUESTION_KINDS),
  promptAr: z.string().trim().min(2).max(500),
  promptEn: z.string().trim().min(2).max(500),
  options: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  isRequired: z.boolean().default(true),
});

export const DeleteQuestionInput = z.object({ id: uuid });

export const InviteAudienceInput = z.object({ formId: uuid });

export const SubmitSurveyInput = z.object({
  invitationId: uuid,
  answers: z
    .array(
      z.object({
        questionId: uuid,
        rating: z.number().int().min(1).max(5).optional(),
        choices: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
        textValue: z.string().trim().max(2_000).optional(),
      }),
    )
    .min(1)
    .max(200),
});

export const SurveyResultsInput = z.object({
  formId: uuid,
  courseId: uuid.optional(),
});

export const FormIdInput = z.object({ formId: uuid });
