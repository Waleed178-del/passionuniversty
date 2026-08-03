import { z } from "zod";

/**
 * Student/staff service request schemas. Imported by the submission form and by
 * the request server functions, so both sides validate identically.
 */
export const requestTypes = [
  "document",
  "enrollment",
  "grade_appeal",
  "financial",
  "technical",
  "other",
] as const;

export const requestSubmissionSchema = z.object({
  type: z.enum(requestTypes),
  title: z.string().trim().min(3, "validation.titleMin").max(200, "validation.tooLong"),
  description: z.string().trim().max(4000, "validation.tooLong").optional().or(z.literal("")),
  courseId: z.string().uuid().optional().or(z.literal("")),
  attachmentUrl: z.string().trim().url("validation.url").optional().or(z.literal("")),
});

export type RequestSubmissionValues = z.infer<typeof requestSubmissionSchema>;

export const requestDecisionSchema = z.object({
  decision: z.enum(["approve", "reject", "return", "comment"]),
  note: z.string().trim().max(2000, "validation.tooLong").optional().or(z.literal("")),
});
export type RequestDecisionValues = z.infer<typeof requestDecisionSchema>;
