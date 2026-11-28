import { z } from "zod";

/** Roles a founder may give a newly created admin account. */
export const ADMIN_ACCOUNT_ROLES = ["admin", "super_admin"] as const;

export const createAdminAccountSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(ADMIN_ACCOUNT_ROLES),
  reason: z.string().trim().min(5).max(500),
});

export type CreateAdminAccountValue = z.infer<typeof createAdminAccountSchema>;
