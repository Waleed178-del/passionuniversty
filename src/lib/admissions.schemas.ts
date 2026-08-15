/**
 * Validation contract for the comprehensive admissions identity payload.
 * Shared by the applicant wizard (client-side, via the zod resolver) and by any
 * server function that persists an application, so both sides agree on limits.
 */
import { z } from "zod";
import { ErrorCode } from "@/lib/server-errors";

export const AdmissionGender = z.enum(["male", "female", "other", "undisclosed"]);

const phone = z
  .string()
  .trim()
  .min(7, "validation.phone")
  .max(40, "validation.tooLong")
  .regex(/^[+()\-\s\d]+$/, "validation.phone");

/** Every field the applicant must supply before an application is complete. */
export const ComprehensiveAdmissionSchema = z.object({
  programId: z.string().uuid("validation.selectOption"),
  termId: z.string().uuid("validation.selectOption"),
  gender: AdmissionGender,
  nationality: z.string().trim().min(2, "validation.nationalityMin").max(100, "validation.tooLong"),
  physicalAddress: z
    .string()
    .trim()
    .min(10, "validation.addressMin")
    .max(500, "validation.tooLong"),
  emergencyContactName: z
    .string()
    .trim()
    .min(3, "validation.nameMin")
    .max(150, "validation.tooLong"),
  emergencyContactPhone: phone,
  emergencyContactRelation: z
    .string()
    .trim()
    .min(2, "validation.relationMin")
    .max(60, "validation.tooLong"),
  previousInstitution: z
    .string()
    .trim()
    .min(2, "validation.institutionMin")
    .max(200, "validation.tooLong"),
  highSchoolGpa: z.coerce.number().min(0, "validation.gpaRange").max(100, "validation.gpaRange"),
  notes: z.string().trim().max(2000, "validation.tooLong").optional().or(z.literal("")),
});

/** Mandatory documentary evidence: exactly these two storage references. */
export const AdmissionDocumentsSchema = z.object({
  idDocument: z.string().trim().min(1, "validation.documentRequired"),
  lastCertification: z.string().trim().min(1, "validation.documentRequired"),
});


export const AdmissionApplicationSchema =
  ComprehensiveAdmissionSchema.merge(AdmissionDocumentsSchema);

export type ComprehensiveAdmissionValue = z.infer<typeof ComprehensiveAdmissionSchema>;
export type AdmissionDocumentsValue = z.infer<typeof AdmissionDocumentsSchema>;
export type AdmissionApplicationValue = z.infer<typeof AdmissionApplicationSchema>;

/**
 * Parses input against a schema and surfaces only the mapped client-safe code,
 * never raw zod/Postgres text.
 */
export function parseAdmissionInput<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    console.error("[admissions.invalid_input]", parsed.error.flatten());
    throw new Error(ErrorCode.INVALID_INPUT);
  }
  return parsed.data as z.infer<T>;
}

/** Field ordering used by the applicant wizard steps. */
export const ADMISSION_WIZARD_STEPS = [
  { id: "program", fields: ["programId", "termId"] },
  { id: "biographic", fields: ["gender", "nationality", "physicalAddress"] },
  {
    id: "emergency",
    fields: ["emergencyContactName", "emergencyContactPhone", "emergencyContactRelation"],
  },
  { id: "academic", fields: ["previousInstitution", "highSchoolGpa", "notes"] },
  { id: "documents", fields: ["idDocument", "lastCertification"] },
] as const satisfies ReadonlyArray<{
  id: string;
  fields: ReadonlyArray<keyof AdmissionApplicationValue>;
}>;
