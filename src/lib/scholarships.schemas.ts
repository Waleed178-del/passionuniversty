/**
 * Scholarships and fee waivers — shared contracts.
 *
 * The money rule lives in the database (an award can never exceed the tuition
 * billed for the term, and totals are recomputed by the invoice triggers). This
 * module only describes what the browser may send, plus the one pure
 * calculation both sides need: what a programme is worth for a given tuition.
 */
import { z } from "zod";

export const SCHOLARSHIP_KINDS = ["percentage", "fixed", "full_waiver"] as const;
export const ScholarshipKind = z.enum(SCHOLARSHIP_KINDS);
export type ScholarshipKindValue = z.infer<typeof ScholarshipKind>;

export const AWARD_STATUSES = [
  "proposed",
  "approved",
  "active",
  "ended",
  "revoked",
  "rejected",
] as const;
export type AwardStatus = (typeof AWARD_STATUSES)[number];

export const APPEAL_WINDOW_DAYS = 14;

/** What a programme is worth against one term's tuition. Never negative. */
export function awardAmount(
  kind: ScholarshipKindValue,
  value: number,
  tuition: number,
): number {
  const safeTuition = Math.max(0, Number(tuition) || 0);
  const safeValue = Math.max(0, Number(value) || 0);
  const raw =
    kind === "full_waiver"
      ? safeTuition
      : kind === "percentage"
        ? (safeTuition * Math.min(safeValue, 100)) / 100
        : safeValue;
  return Math.round(Math.min(raw, safeTuition || raw) * 100) / 100;
}

/** True while a rejected or revoked award can still be appealed. */
export function canAppeal(
  status: AwardStatus,
  appealDeadline: string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (status !== "rejected" && status !== "revoked") return false;
  if (!appealDeadline) return false;
  return new Date(appealDeadline).getTime() > now.getTime();
}

export const SaveProgrammeInput = z.object({
  id: z.string().uuid().optional(),
  nameAr: z.string().trim().min(2).max(200),
  nameEn: z.string().trim().min(2).max(200),
  funder: z.string().trim().max(200).nullish(),
  kind: ScholarshipKind,
  value: z.coerce.number().min(0).max(1_000_000_000),
  startsOn: z.string().min(4).nullish(),
  endsOn: z.string().min(4).nullish(),
  seatsPerTerm: z.coerce.number().int().min(0).max(10_000).default(0),
  isActive: z.boolean().default(true),
  displayOrder: z.coerce.number().int().min(0).max(9999).default(0),
});
export type SaveProgrammeValue = z.infer<typeof SaveProgrammeInput>;

export const ProposeAwardInput = z.object({
  programmeId: z.string().uuid(),
  studentId: z.string().uuid(),
  termId: z.string().uuid(),
  amount: z.coerce.number().min(0).max(1_000_000_000).optional(),
  overlapReason: z.string().trim().min(10).max(1_000).optional(),
});
export type ProposeAwardValue = z.infer<typeof ProposeAwardInput>;

export const DecideAwardInput = z.object({
  awardId: z.string().uuid(),
  decision: z.enum(["approve", "reject", "revoke", "end"]),
  amount: z.coerce.number().min(0).max(1_000_000_000).optional(),
  reason: z.string().trim().max(1_000).optional(),
  overlapReason: z.string().trim().min(10).max(1_000).optional(),
});
export type DecideAwardValue = z.infer<typeof DecideAwardInput>;

export const FileAppealInput = z.object({
  awardId: z.string().uuid(),
  statement: z.string().trim().min(20).max(4_000),
  contact: z.string().trim().max(200).optional(),
});
export type FileAppealValue = z.infer<typeof FileAppealInput>;

export const DecideAppealInput = z.object({
  appealId: z.string().uuid(),
  outcome: z.enum(["upheld", "denied"]),
  reviewerNotes: z.string().trim().max(2_000).optional(),
  outcomeReason: z.string().trim().min(5).max(1_000),
});
export type DecideAppealValue = z.infer<typeof DecideAppealInput>;

export const AwardQueueInput = z.object({
  status: z.enum(AWARD_STATUSES).optional(),
  termId: z.string().uuid().optional(),
});
export type AwardQueueValue = z.infer<typeof AwardQueueInput>;
