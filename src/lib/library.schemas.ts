import { z } from "zod";

/**
 * Loan rules live in the database triggers; these constants exist so the
 * interface can explain the same rules to people before they hit a refusal.
 */
export const LOAN_RULES = {
  student: { maxItems: 5, days: 21, maxRenewals: 2 },
  staff: { maxItems: 10, days: 42, maxRenewals: Number.POSITIVE_INFINITY },
} as const;

export const OVERDUE_GRACE_DAYS = 3;
export const HOLD_DAYS = 7;

export const COPY_CONDITIONS = [
  "good",
  "worn",
  "damaged",
  "missing",
  "withdrawn",
] as const;
export type CopyCondition = (typeof COPY_CONDITIONS)[number];

export const LENDABLE_CONDITIONS: readonly CopyCondition[] = ["good", "worn"];

export const INCIDENT_TYPES = ["lost", "damaged", "write_off"] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Overdue is always derived from the dates, never stored on the row. */
export function isOverdue(dueOn: string, now: Date = new Date()): boolean {
  return daysOverdue(dueOn, now) > OVERDUE_GRACE_DAYS;
}

export function daysOverdue(dueOn: string, now: Date = new Date()): number {
  const due = new Date(`${dueOn}T00:00:00Z`).getTime();
  const diff = Math.floor((now.getTime() - due) / DAY_MS);
  return diff > 0 ? diff : 0;
}

export function canRenew(input: {
  status: string;
  dueOn: string;
  renewals: number;
  reservationsWaiting: number;
  isStaff: boolean;
  now?: Date;
}): boolean {
  const rules = input.isStaff ? LOAN_RULES.staff : LOAN_RULES.student;
  if (input.status !== "active") return false;
  if (input.reservationsWaiting > 0) return false;
  if (input.renewals >= rules.maxRenewals) return false;
  const due = new Date(`${input.dueOn}T00:00:00Z`).getTime();
  return (input.now ?? new Date()).getTime() <= due;
}

const uuid = z.string().uuid();

export const SaveTitleInput = z.object({
  id: uuid.optional(),
  titleAr: z.string().trim().min(2).max(300),
  titleEn: z.string().trim().min(2).max(300),
  author: z.string().trim().max(200).optional(),
  isbn: z.string().trim().max(32).optional(),
  subject: z.string().trim().max(120).optional(),
  language: z.string().trim().min(2).max(20).default("ar"),
  shelfLocation: z.string().trim().max(60).optional(),
});

export const SaveCopyInput = z.object({
  id: uuid.optional(),
  titleId: uuid,
  barcode: z.string().trim().min(3).max(64),
  condition: z.enum(COPY_CONDITIONS).default("good"),
});

export const SearchCatalogueInput = z.object({
  search: z.string().trim().max(120).optional(),
  subject: z.string().trim().max(120).optional(),
  availableOnly: z.boolean().optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(20),
});

export const LendInput = z.object({
  barcode: z.string().trim().min(3).max(64),
  borrowerId: uuid,
});

export const ReturnInput = z.object({ barcode: z.string().trim().min(3).max(64) });

export const RenewInput = z.object({ loanId: uuid });

export const ReserveInput = z.object({ titleId: uuid });

export const CancelReservationInput = z.object({ reservationId: uuid });

export const ReportIncidentInput = z.object({
  copyId: uuid,
  incidentType: z.enum(INCIDENT_TYPES),
  description: z.string().trim().min(5).max(1_000),
  borrowerId: uuid.optional(),
});

export type SaveTitleInputType = z.infer<typeof SaveTitleInput>;
export type SaveCopyInputType = z.infer<typeof SaveCopyInput>;
