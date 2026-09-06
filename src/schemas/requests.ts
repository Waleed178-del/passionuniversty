import { z } from "zod";

/**
 * Student/staff service request schemas. Imported by the submission form and by
 * the request server functions, so both sides validate identically.
 */
export const requestTypes = [
  "document",
  "grade_objection",
  "grievance",
  "scholarship",
  "leave",
  "other",
] as const;

/** Leave is staff self-service, not a student service — the form hides it otherwise. */
export const staffOnlyRequestTypes = ["leave"] as const;

export const requestSubmissionSchema = z
  .object({
    type: z.enum(requestTypes),
    title: z.string().trim().min(3, "validation.titleMin").max(200, "validation.tooLong"),
    description: z.string().trim().max(4000, "validation.tooLong").optional().or(z.literal("")),
    courseId: z.string().uuid().optional().or(z.literal("")),
    // Storage object path produced by FileUpload, not a public URL.
    attachmentUrl: z.string().trim().max(500, "validation.tooLong").optional().or(z.literal("")),
    /** Leave only: inclusive first and last day, ISO date (yyyy-mm-dd). */
    leaveStart: z.string().trim().optional().or(z.literal("")),
    leaveEnd: z.string().trim().optional().or(z.literal("")),
  })
  .superRefine((v, ctx) => {
    if (v.type !== "leave") return;
    if (!v.leaveStart) {
      ctx.addIssue({ code: "custom", path: ["leaveStart"], message: "validation.required" });
    }
    if (!v.leaveEnd) {
      ctx.addIssue({ code: "custom", path: ["leaveEnd"], message: "validation.required" });
    }
    if (v.leaveStart && v.leaveEnd && v.leaveEnd < v.leaveStart) {
      ctx.addIssue({ code: "custom", path: ["leaveEnd"], message: "validation.dateRange" });
    }
  });

export type RequestSubmissionValues = z.infer<typeof requestSubmissionSchema>;


export const requestDecisionSchema = z.object({
  decision: z.enum(["approve", "reject", "return", "comment"]),
  note: z.string().trim().max(2000, "validation.tooLong").optional().or(z.literal("")),
});
export type RequestDecisionValues = z.infer<typeof requestDecisionSchema>;
