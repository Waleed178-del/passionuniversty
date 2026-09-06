/**
 * Validation contract for the Academic & Training Portal intake.
 * Shared verbatim by the applicant form (zod resolver) and the server function
 * that persists an application, so both sides agree on every bound.
 */
import { z } from "zod";
import { INTAKE_FILE_CATEGORIES } from "@/lib/intake-files";

export const COMPETENCY_CODES = [
  "management",
  "marketing_sales",
  "software_engineering",
  "database_systems",
  "networking_infrastructure",
] as const;
export type CompetencyCode = (typeof COMPETENCY_CODES)[number];

/** International phone: optional leading +, digits, spaces, dashes, parentheses. */
export const phoneField = z
  .string()
  .trim()
  .min(7, "validation.phone")
  .max(24, "validation.tooLong")
  .regex(/^\+?[\d\s()-]{7,24}$/, "validation.phone");

export const emailField = z
  .string()
  .trim()
  .min(1, "validation.required")
  .email("validation.email")
  .max(255, "validation.tooLong");

/**
 * National ID / passport number. Normalization (upper-case, alphanumerics only)
 * is a generated column in the database; the same shape is enforced here so a
 * value that cannot normalize is rejected before it travels.
 */
export const nationalIdField = z
  .string()
  .trim()
  .max(40, "validation.tooLong")
  .regex(/^[A-Za-z0-9][A-Za-z0-9 -]*$/, "validation.nationalId")
  // The storage layer requires at least 6 characters after normalisation, so
  // enforce the same floor here: otherwise a short id passes the form and then
  // fails server-side with no field-level guidance.
  .refine((v) => normalizeNationalId(v).length >= 6, "validation.nationalIdShort");

export function normalizeNationalId(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

export const IntakeFileDescriptorSchema = z.object({
  originalFilename: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().min(3).max(150),
  sizeBytes: z
    .number()
    .int()
    .positive()
    .max(20 * 1024 * 1024),
  storageRef: z.string().trim().min(3).max(500),
});
export type IntakeFileDescriptorValue = z.infer<typeof IntakeFileDescriptorSchema>;

export const IntakeFilesSchema = z.object(
  Object.fromEntries(
    INTAKE_FILE_CATEGORIES.map((c) => [c, z.array(IntakeFileDescriptorSchema).max(5)]),
  ) as Record<
    (typeof INTAKE_FILE_CATEGORIES)[number],
    z.ZodArray<typeof IntakeFileDescriptorSchema>
  >,
);
export type IntakeFilesValue = z.infer<typeof IntakeFilesSchema>;

/** Personal identity block, shared by both registration roles. */
export const IntakePersonalSchema = z.object({
  fullName: z.string().trim().min(3, "validation.nameMin").max(150, "validation.tooLong"),
  phone: phoneField,
  email: emailField,
  nationalId: nationalIdField,
});
export type IntakePersonalValue = z.infer<typeof IntakePersonalSchema>;

export const InstructorApplicationSchema = IntakePersonalSchema.extend({
  competencies: z
    .array(z.enum(COMPETENCY_CODES))
    .min(1, "validation.competencyRequired")
    .max(COMPETENCY_CODES.length),
  files: IntakeFilesSchema,
});
export type InstructorApplicationValue = z.infer<typeof InstructorApplicationSchema>;

export const ListIntakeInput = z.object({
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
  page: z.number().int().min(1).max(500).default(1),
  pageSize: z.number().int().min(5).max(50).default(20),
});
export type ListIntakeValue = z.infer<typeof ListIntakeInput>;

export const GetIntakeInput = z.object({ applicationId: z.string().uuid() });
export type GetIntakeValue = z.infer<typeof GetIntakeInput>;

export const DecideIntakeInput = z.object({
  applicationId: z.string().uuid(),
  approve: z.boolean(),
  note: z.string().trim().max(1000).optional().or(z.literal("")),
});
export type DecideIntakeValue = z.infer<typeof DecideIntakeInput>;

/** Wizard step ordering for the instructor form. */
export const INSTRUCTOR_STEPS = [
  { id: "personal", fields: ["fullName", "phone", "email", "nationalId"] },
  { id: "required", fields: [] },
  { id: "optional", fields: [] },
  { id: "competencies", fields: ["competencies"] },
  { id: "review", fields: [] },
] as const;
