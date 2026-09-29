import { z } from "zod";

/** CMS page editor schema. */
export const cmsPageSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "validation.required")
    .max(80, "validation.tooLong")
    .regex(/^[a-z0-9-]+$/, "validation.slug"),
  type: z.string().trim().min(1, "validation.required"),
  title_ar: z.string().trim().min(2, "validation.required").max(200, "validation.tooLong"),
  title_en: z.string().trim().min(2, "validation.required").max(200, "validation.tooLong"),
  excerpt_ar: z.string().trim().max(400, "validation.tooLong").optional().or(z.literal("")),
  excerpt_en: z.string().trim().max(400, "validation.tooLong").optional().or(z.literal("")),
  body_ar: z.string().max(50_000, "validation.tooLong").optional().or(z.literal("")),
  body_en: z.string().max(50_000, "validation.tooLong").optional().or(z.literal("")),
  featured_media_id: z.string().uuid().nullable().optional(),
  is_published: z.boolean(),
  sort_order: z.coerce.number().int().min(0).max(9999),
});

export type CmsPageValues = z.infer<typeof cmsPageSchema>;
