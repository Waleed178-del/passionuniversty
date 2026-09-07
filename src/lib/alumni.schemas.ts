import { z } from "zod";

export const OUTREACH_CHANNELS = ["email", "phone", "event", "survey", "other"] as const;
export type OutreachChannel = (typeof OUTREACH_CHANNELS)[number];

const uuid = z.string().uuid();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date");

/** Consent is the gate on every outreach action; the database refuses too. */
export function canContact(alumnus: { contact_consent?: boolean | null }): boolean {
  return alumnus.contact_consent === true;
}

/** A graduate has at most one open job — the one with no end date. */
export function currentEmployment<T extends { ended_on?: string | null; started_on: string }>(
  jobs: readonly T[],
): T | null {
  const open = jobs.filter((j) => !j.ended_on);
  if (open.length > 0) {
    return [...open].sort((a, b) => b.started_on.localeCompare(a.started_on))[0]!;
  }
  return null;
}

/**
 * Employment rate = graduates with any recorded job (current or past) or
 * further study, over the graduates counted. Never rounded up.
 */
export function outcomeRate(input: { withOutcome: number; total: number }): number {
  if (input.total <= 0) return 0;
  return Math.round((input.withOutcome / input.total) * 1000) / 10;
}

export const SaveAlumnusInput = z.object({
  id: uuid.optional(),
  studentId: uuid,
  graduationYear: z.number().int().min(1950).max(2100),
  programId: uuid.optional(),
  contactEmail: z.string().trim().email().max(200).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  city: z.string().trim().max(120).optional(),
  country: z.string().trim().max(120).optional(),
  linkedinUrl: z.string().trim().url().max(300).optional(),
  contactConsent: z.boolean().default(false),
  notes: z.string().trim().max(2_000).optional(),
});

export const AlumniQueryInput = z.object({
  search: z.string().trim().max(120).optional(),
  graduationYear: z.number().int().min(1950).max(2100).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(20),
});

export const SaveEmploymentInput = z
  .object({
    id: uuid.optional(),
    alumniId: uuid,
    employer: z.string().trim().min(2).max(200),
    jobTitle: z.string().trim().min(2).max(200),
    sector: z.string().trim().max(120).optional(),
    country: z.string().trim().max(120).optional(),
    relatedToStudy: z.boolean().default(true),
    startedOn: isoDate,
    endedOn: isoDate.optional(),
  })
  .refine((v) => !v.endedOn || v.endedOn >= v.startedOn, {
    message: "endedBeforeStarted",
    path: ["endedOn"],
  });

export const SaveFurtherStudyInput = z
  .object({
    id: uuid.optional(),
    alumniId: uuid,
    institution: z.string().trim().min(2).max(200),
    qualification: z.string().trim().min(2).max(200),
    field: z.string().trim().max(120).optional(),
    startedOn: isoDate,
    endedOn: isoDate.optional(),
  })
  .refine((v) => !v.endedOn || v.endedOn >= v.startedOn, {
    message: "endedBeforeStarted",
    path: ["endedOn"],
  });

export const LogOutreachInput = z.object({
  alumniId: uuid,
  channel: z.enum(OUTREACH_CHANNELS),
  summary: z.string().trim().min(5).max(1_000),
  response: z.string().trim().max(1_000).optional(),
});

export const UpdateOwnAlumniProfileInput = z.object({
  contactEmail: z.string().trim().email().max(200).optional(),
  contactPhone: z.string().trim().max(40).optional(),
  city: z.string().trim().max(120).optional(),
  country: z.string().trim().max(120).optional(),
  linkedinUrl: z.string().trim().url().max(300).optional(),
  contactConsent: z.boolean(),
});

export const OUTREACH_STATUSES = ["pending", "approved", "rejected"] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

/** A decision needs an approver who is not the requester. */
export function canDecideOutreach(input: {
  requestedBy?: string | null;
  approverId: string;
  status?: string | null;
}): boolean {
  return input.status === "pending" && input.requestedBy !== input.approverId;
}

export const DecideOutreachInput = z.object({
  id: uuid,
  approve: z.boolean(),
  note: z.string().trim().max(1_000).optional(),
});
