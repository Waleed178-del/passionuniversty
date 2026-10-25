import { z } from "zod";

export const ComponentMarksInput = z
  .object({
    enrollmentId: z.string().uuid(),
    practicalMax: z.number().finite().min(0).max(100),
    practicalScore: z.number().finite().min(0).nullable(),
    theoreticalMax: z.number().finite().min(0).max(100),
    theoreticalScore: z.number().finite().min(0).nullable(),
    released: z.boolean(),
  })
  .superRefine((value, ctx) => {
    if (value.practicalMax + value.theoreticalMax !== 100)
      ctx.addIssue({ code: "custom", message: "maxima_must_total_100" });
    if (value.practicalScore !== null && value.practicalScore > value.practicalMax)
      ctx.addIssue({ code: "custom", message: "practical_exceeds_maximum" });
    if (value.theoreticalScore !== null && value.theoreticalScore > value.theoreticalMax)
      ctx.addIssue({ code: "custom", message: "theoretical_exceeds_maximum" });
    if (value.released && componentTotal(value) === null)
      ctx.addIssue({ code: "custom", message: "incomplete_marks" });
  });
export type ComponentMarksValue = z.infer<typeof ComponentMarksInput>;
export function componentTotal(value: {
  practicalScore: number | null;
  theoreticalScore: number | null;
}) {
  if (value.practicalScore === null || value.theoreticalScore === null) return null;
  return value.practicalScore + value.theoreticalScore;
}
export function componentOutcome(total: number | null): "pass" | "fail" | null {
  return total === null ? null : total >= 60 ? "pass" : "fail";
}
