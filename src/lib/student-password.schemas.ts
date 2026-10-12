import { z } from "zod";

/** Shared by the reset dialog and the server validator. Messages are i18n keys. */
export const studentPasswordField = z
  .string()
  .min(8, "validation.passwordMin")
  .max(72, "validation.passwordMax")
  .regex(/[A-Za-z]/, "studentPassword.needsLetter")
  .regex(/[0-9]/, "studentPassword.needsDigit");

export const resetStudentPasswordSchema = z.object({
  studentId: z.string().uuid(),
  newPassword: studentPasswordField,
  reason: z.string().trim().min(5, "studentPassword.reasonMin").max(500, "validation.tooLong"),
});

export type ResetStudentPasswordValue = z.infer<typeof resetStudentPasswordSchema>;
