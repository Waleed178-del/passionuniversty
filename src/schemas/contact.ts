import { z } from "zod";

/**
 * Public contact form schema. Messages are i18n keys, resolved at render
 * time — never raw English (same convention as the auth schemas).
 */
export const contactSchema = z.object({
  name: z.string().trim().min(2, "validation.nameMin").max(120, "validation.tooLong"),
  email: z.string().trim().min(1, "validation.required").email("validation.email"),
  subject: z.string().trim().min(3, "validation.titleMin").max(200, "validation.tooLong"),
  message: z.string().trim().min(10, "validation.messageMin").max(5000, "validation.tooLong"),
});

export type ContactValues = z.infer<typeof contactSchema>;
