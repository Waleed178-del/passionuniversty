import { z } from "zod";

/** Profile / settings form schema. */
export const profileSchema = z.object({
  full_name_ar: z.string().trim().max(120, "validation.tooLong").optional().or(z.literal("")),
  full_name_en: z.string().trim().max(120, "validation.tooLong").optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(24, "validation.tooLong")
    .regex(/^[+0-9\s()-]*$/, "validation.phone")
    .optional()
    .or(z.literal("")),
  locale: z.enum(["ar", "en"]),
});

export type ProfileValues = z.infer<typeof profileSchema>;

/** Password change (reset-password page). */
export const newPasswordSchema = z
  .object({
    password: z.string().min(8, "validation.passwordMin").max(72, "validation.passwordMax"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "validation.passwordMatch",
  });

export type NewPasswordValues = z.infer<typeof newPasswordSchema>;
