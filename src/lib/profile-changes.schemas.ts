import { z } from "zod";

/** Fields the workflow may ever change (mirrors `public.profile_change_field`). */
export const ProfileChangeField = z.enum(["full_name_ar", "full_name_en", "email", "phone"]);

export const CreateChangeRequestInput = z.object({
  field: ProfileChangeField,
  requestedValue: z.string().trim().min(2).max(200),
  reason: z.string().trim().max(500).optional().or(z.literal("")),
});

export const DecideChangeRequestInput = z.object({
  requestId: z.string().uuid(),
  approve: z.boolean(),
  note: z.string().trim().max(500).optional().or(z.literal("")),
});

export const CancelChangeRequestInput = z.object({
  requestId: z.string().uuid(),
});

export const ListChangeRequestsInput = z.object({
  scope: z.enum(["mine", "review"]),
  status: z.enum(["pending", "approved", "rejected", "cancelled", "all"]).default("pending"),
});

export type ProfileChangeFieldValue = z.infer<typeof ProfileChangeField>;
export type CreateChangeRequestValue = z.infer<typeof CreateChangeRequestInput>;
export type DecideChangeRequestValue = z.infer<typeof DecideChangeRequestInput>;
export type ListChangeRequestsValue = z.infer<typeof ListChangeRequestsInput>;
