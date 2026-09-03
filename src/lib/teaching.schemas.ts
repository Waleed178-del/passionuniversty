/** Teacher self-service contracts, shared by the server functions and the UI. */
import { z } from "zod";

export const LeaveKind = z.enum(["annual", "sick", "unpaid", "conference", "other"]);

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const SubmitLeaveInput = z
  .object({
    kind: LeaveKind,
    startDate: z.string().regex(DATE),
    endDate: z.string().regex(DATE),
    reason: z.string().trim().min(3).max(2_000),
  })
  .refine((v) => v.endDate >= v.startDate, { path: ["endDate"], message: "invalid_range" });

export type SubmitLeaveValue = z.infer<typeof SubmitLeaveInput>;
