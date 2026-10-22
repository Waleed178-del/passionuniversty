/**
 * Input contracts for the admissions CRM (triage dashboard + provisioning).
 *
 * An application is a lead: it carries the applicant's own identity fields, so
 * it is meaningful with no `auth.users` row and no `students` row behind it.
 * Nothing here creates a student — that only happens at provisioning time.
 */
import { z } from "zod";

/** Triage statuses an officer may set from the dashboard. */
export const TRIAGE_STATUSES = [
  "submitted",
  "under_review",
  "deferred",
  "conditional_accept",
  "final_accept",
  "rejected",
] as const;

export const TriageStatus = z.enum(TRIAGE_STATUSES);
export type TriageStatusValue = z.infer<typeof TriageStatus>;

const trimmed = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  trimmed(max)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalDate = () =>
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalNumber = (min: number, max: number) =>
  z.coerce
    .number()
    .min(min)
    .max(max)
    .optional()
    .nullable()
    .transform((v) => v ?? null);

/** Levels taken from the official electronic registration form. */
export const PriorCertificateLevel = z.enum([
  "basic_education_9",
  "general_secondary",
  "institute",
  "diploma",
  "bachelor",
  "academic_master",
  "professional_master",
  "academic_doctorate",
  "professional_doctorate",
]);

export const TargetDegreeLevel = z.enum([
  "preliminary_diploma",
  "bachelor",
  "master_qualification",
  "academic_master",
  "doctorate_qualification",
  "academic_doctorate",
]);

const optionalEnum = <T extends z.ZodTypeAny>(schema: T) =>
  schema
    .optional()
    .nullable()
    .transform((v: unknown) => (v ?? null) as z.infer<T> | null);

/** Fields the applicant (or staff) supplies. Identity lives on the application. */
export const ApplicationDraftSchema = z.object({
  applicantFullName: trimmed(150).min(3),
  firstNameAr: optionalText(80),
  firstNameEn: optionalText(80),
  lastNameAr: optionalText(80),
  lastNameEn: optionalText(80),
  fatherNameAr: optionalText(80),
  fatherNameEn: optionalText(80),
  motherNameAr: optionalText(80),
  motherNameEn: optionalText(80),
  passportNo: optionalText(40),
  priorCertificateLevel: optionalEnum(PriorCertificateLevel),
  priorCertificateIssuer: optionalText(200),
  priorCertificateCollege: optionalText(200),
  priorCertificateSpecialization: optionalText(200),
  priorCertificateDate: optionalDate(),
  priorCertificateAverage: optionalNumber(0, 100),
  targetDegreeLevel: optionalEnum(TargetDegreeLevel),
  targetFacultyId: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  targetSpecializationOther: optionalText(200),
  applicantEmail: z.string().trim().email().max(200),
  applicantPhone: trimmed(40)
    .min(7)
    .regex(/^[+()\-\s\d]+$/),
  applicantNationalId: optionalText(60),
  // Optional, additive: pre-existing leads have no date of birth at all.
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null)),
  programId: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  termId: z
    .string()
    .uuid()
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  // Applicant-facing choices are male/female/other only. Legacy rows may hold
  // no value at all, so the field stays nullable rather than defaulted.
  gender: z
    .enum(["male", "female", "other"])
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  nationality: optionalText(100),
  physicalAddress: optionalText(500),
  emergencyContactName: optionalText(150),
  emergencyContactPhone: optionalText(40),
  emergencyContactRelation: optionalText(60),
  previousInstitution: optionalText(200),
  highSchoolGpa: z.coerce
    .number()
    .min(0)
    .max(100)
    .optional()
    .nullable()
    .transform((v) => v ?? null),
  // Storage object paths inside the private `applicant-docs` bucket.
  docIdentityPath: optionalText(300),
  docCertificatePath: optionalText(300),
  docPhotoPath: optionalText(300),
  // Guardian of an under-age applicant. Kept optional on the base object so
  // partial staff edits stay valid; the age rule lives on the create schema
  // and is enforced again by the `admissions_guardian_consent` trigger.
  guardianFullName: optionalText(150),
  guardianRelation: optionalText(60),
  guardianPhone: optionalText(40),
  guardianConsent: z
    .boolean()
    .optional()
    .nullable()
    .transform((v) => v ?? false),
  // Honorary nomination: a short justification plus one portfolio object.
  nominationSummary: optionalText(2000),
  docPortfolioPath: optionalText(300),
  notes: optionalText(2000),
});
export type ApplicationDraftValue = z.infer<typeof ApplicationDraftSchema>;

/** Whole years between a birth date and a reference date. */
export function ageInYears(dateOfBirth: string, at: Date = new Date()): number {
  const dob = new Date(`${dateOfBirth}T00:00:00Z`);
  let years = at.getUTCFullYear() - dob.getUTCFullYear();
  const monthDelta = at.getUTCMonth() - dob.getUTCMonth();
  if (monthDelta < 0 || (monthDelta === 0 && at.getUTCDate() < dob.getUTCDate())) years -= 1;
  return years;
}

export function isUnderAge(dateOfBirth: string | null | undefined, at: Date = new Date()): boolean {
  if (!dateOfBirth) return false;
  return ageInYears(dateOfBirth, at) < 18;
}

/**
 * Submission contract. An applicant under 18 may only submit with a named
 * guardian, a relation, a reachable phone number and an explicit consent tick.
 */
export const ApplicationCreateSchema = ApplicationDraftSchema.superRefine((value, ctx) => {
  // Post-secondary certificates must name the college and specialization.
  const level = value.priorCertificateLevel;
  if (level && level !== "basic_education_9" && level !== "general_secondary") {
    if (!value.priorCertificateCollege)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["priorCertificateCollege"],
        message: "required",
      });
    if (!value.priorCertificateSpecialization)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["priorCertificateSpecialization"],
        message: "required",
      });
  }
  if (!isUnderAge(value.dateOfBirth)) return;
  const missing: Array<keyof typeof value> = [];
  if (!value.guardianFullName) missing.push("guardianFullName");
  if (!value.guardianRelation) missing.push("guardianRelation");
  if (!value.guardianPhone) missing.push("guardianPhone");
  if (!value.guardianConsent) missing.push("guardianConsent");
  for (const path of missing) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message: "guardian_required" });
  }
});
export type ApplicationCreateValue = z.infer<typeof ApplicationCreateSchema>;

export const ListApplicationsSchema = z.object({
  status: z.union([TriageStatus, z.literal("all")]).default("all"),
  view: z.enum(["all", "inbox", "awaiting_account"]).default("all"),
  search: trimmed(120).optional().default(""),
  sort: z.enum(["created_at", "application_no"]).default("created_at"),
  direction: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(5).max(100).default(20),
});
export type ListApplicationsValue = z.infer<typeof ListApplicationsSchema>;

export const ApplicationIdSchema = z.object({ applicationId: z.string().uuid() });

export const UpdateApplicationSchema = ApplicationIdSchema.merge(ApplicationDraftSchema.partial());
export type UpdateApplicationValue = z.infer<typeof UpdateApplicationSchema>;

export const SetStatusSchema = ApplicationIdSchema.extend({
  status: TriageStatus,
  note: optionalText(2000),
});
export type SetStatusValue = z.infer<typeof SetStatusSchema>;

/** Reviewer checklist recorded on the application by an admissions officer. */
export const SetReviewSchema = ApplicationIdSchema.extend({
  identityVerified: z.boolean(),
  documentsVerified: z.boolean(),
  reviewNotes: optionalText(2000),
});
export type SetReviewValue = z.infer<typeof SetReviewSchema>;
