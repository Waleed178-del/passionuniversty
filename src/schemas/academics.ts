import { z } from "zod";

/** Academic structure schemas: faculty → program → course. */
export const facultySchema = z.object({
  name_ar: z.string().trim().min(2, "validation.required").max(160, "validation.tooLong"),
  name_en: z.string().trim().min(2, "validation.required").max(160, "validation.tooLong"),
  code: z.string().trim().max(20, "validation.tooLong").optional().or(z.literal("")),
});

export const programSchema = z.object({
  faculty_id: z.string().uuid("validation.required"),
  name_ar: z.string().trim().min(2, "validation.required").max(160, "validation.tooLong"),
  name_en: z.string().trim().min(2, "validation.required").max(160, "validation.tooLong"),
  code: z.string().trim().max(20, "validation.tooLong").optional().or(z.literal("")),
  degree_level: z.string().trim().max(40, "validation.tooLong").optional().or(z.literal("")),
});

export const courseSchema = z.object({
  program_id: z.string().uuid("validation.required"),
  code: z
    .string()
    .trim()
    .min(2, "validation.required")
    .max(20, "validation.tooLong")
    .regex(/^[A-Za-z0-9-]+$/, "validation.courseCode"),
  title_ar: z.string().trim().min(2, "validation.required").max(200, "validation.tooLong"),
  title_en: z.string().trim().min(2, "validation.required").max(200, "validation.tooLong"),
  credits: z.coerce
    .number()
    .int()
    .min(0, "validation.creditsRange")
    .max(30, "validation.creditsRange"),
  description_ar: z.string().trim().max(4000, "validation.tooLong").optional().or(z.literal("")),
  description_en: z.string().trim().max(4000, "validation.tooLong").optional().or(z.literal("")),
});

export type FacultyValues = z.infer<typeof facultySchema>;
export type ProgramValues = z.infer<typeof programSchema>;
export type CourseValues = z.infer<typeof courseSchema>;
