import { z } from "zod";

/**
 * Auth form schemas. Shared by the auth page and the rate-limit guard so the
 * client and the server agree on what a valid submission looks like.
 *
 * Messages are i18n keys, resolved at render time — never raw English.
 */
export const emailField = z.string().trim().min(1, "validation.required").email("validation.email");

export const passwordField = z
  .string()
  .min(8, "validation.passwordMin")
  .max(72, "validation.passwordMax");

export const signInSchema = z.object({
  email: emailField,
  password: passwordField,
});

export const signUpSchema = z.object({
  fullName: z.string().trim().min(2, "validation.nameMin").max(120, "validation.tooLong"),
  email: emailField,
  password: passwordField,
});

/** Sign-up plus the account-approval payload (requested role + staff details). */
export const staffDepartmentField = z.enum([
  "student_affairs",
  "examinations",
  "registry",
  "general",
]);

export const signUpWithRoleSchema = signUpSchema.extend({
  requestedRole: z.enum(["student", "instructor", "staff"]).default("student"),
  department: staffDepartmentField.optional(),
  employeeId: z.string().trim().max(40, "validation.tooLong").optional(),
  jobTitle: z.string().trim().max(120, "validation.tooLong").optional(),
});
export type SignUpWithRoleValues = z.infer<typeof signUpWithRoleSchema>;

export const emailOnlySchema = z.object({ email: emailField });

export type SignInValues = z.infer<typeof signInSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;
export type EmailOnlyValues = z.infer<typeof emailOnlySchema>;

/** Union used by the single auth form, which switches mode in place. */
export const authFormSchema = z.object({
  fullName: z.string().trim().max(120, "validation.tooLong").optional(),
  email: emailField,
  password: z.string().optional(),
});
export type AuthFormValues = z.infer<typeof authFormSchema>;
