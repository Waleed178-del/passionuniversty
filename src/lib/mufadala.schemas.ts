import { z } from "zod";

/** Round lifecycle, mirrors `public.preference_round_status`. */
export const RoundStatus = z.enum(["draft", "open", "closed", "allocated", "published"]);

/** Submission lifecycle, mirrors `public.preference_submission_status`. */
export const SubmissionStatus = z.enum([
  "draft",
  "submitted",
  "validated",
  "under_review",
  "confirmed",
  "rejected",
]);

export const ItemOutcome = z.enum(["pending", "allocated", "waitlisted", "rejected"]);

export const UpsertRoundInput = z.object({
  id: z.string().uuid().optional(),
  termId: z.string().uuid(),
  nameAr: z.string().trim().min(2).max(160),
  nameEn: z.string().trim().min(2).max(160),
  opensAt: z.string().datetime().nullable().optional(),
  closesAt: z.string().datetime().nullable().optional(),
  minPreferences: z.number().int().min(1).max(30).default(1),
  maxPreferences: z.number().int().min(1).max(30).default(8),
  maxCredits: z.number().int().min(1).max(60).nullable().optional(),
  instructionsAr: z.string().trim().max(2000).nullable().optional(),
  instructionsEn: z.string().trim().max(2000).nullable().optional(),
});

export const SetRoundStatusInput = z.object({
  roundId: z.string().uuid(),
  status: RoundStatus,
});

export const RoundIdInput = z.object({ roundId: z.string().uuid() });

export const SavePreferencesInput = z.object({
  roundId: z.string().uuid(),
  /** Offering ids in the student's own order of preference; index 0 is rank 1. */
  offeringIds: z.array(z.string().uuid()).max(30),
});

export const DecideSubmissionInput = z.object({
  submissionId: z.string().uuid(),
  decision: z.enum(["validated", "under_review", "confirmed", "rejected"]),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const ListSubmissionsInput = z.object({
  roundId: z.string().uuid(),
  status: SubmissionStatus.or(z.literal("all")).default("all"),
});

export type RoundStatusValue = z.infer<typeof RoundStatus>;
export type SubmissionStatusValue = z.infer<typeof SubmissionStatus>;
export type ItemOutcomeValue = z.infer<typeof ItemOutcome>;
export type UpsertRoundValue = z.infer<typeof UpsertRoundInput>;
export type SetRoundStatusValue = z.infer<typeof SetRoundStatusInput>;
export type SavePreferencesValue = z.infer<typeof SavePreferencesInput>;
export type DecideSubmissionValue = z.infer<typeof DecideSubmissionInput>;
export type ListSubmissionsValue = z.infer<typeof ListSubmissionsInput>;

/** Statuses a student may still edit their list in. */
export const EDITABLE_SUBMISSION_STATUSES: SubmissionStatusValue[] = ["draft"];

export function roundIsOpen(round: {
  status: string;
  opens_at: string | null;
  closes_at: string | null;
}): boolean {
  if (round.status !== "open") return false;
  const now = Date.now();
  if (round.opens_at && new Date(round.opens_at).getTime() > now) return false;
  if (round.closes_at && new Date(round.closes_at).getTime() <= now) return false;
  return true;
}
