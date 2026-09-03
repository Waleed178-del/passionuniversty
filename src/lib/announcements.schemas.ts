/** Announcement input contracts, shared by the server functions and the UI. */
import { z } from "zod";

export const AnnouncementAudience = z.enum(["course", "all_students"]);

export const SaveAnnouncementInput = z
  .object({
    id: z.string().uuid().optional(),
    audience: AnnouncementAudience,
    courseId: z.string().uuid().nullable().optional(),
    termId: z.string().uuid().nullable().optional(),
    titleAr: z.string().trim().min(2).max(200),
    titleEn: z.string().trim().min(2).max(200),
    bodyAr: z.string().trim().min(2).max(8_000),
    bodyEn: z.string().trim().min(2).max(8_000),
    replyAllowed: z.boolean().default(false),
    /** ISO timestamps; empty means "now" / "never". */
    publishAt: z.string().datetime().optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  // A course announcement without a course would be published to nobody, and
  // the database CHECK would reject it later with an opaque error.
  .refine((v) => v.audience !== "course" || !!v.courseId, {
    path: ["courseId"],
    message: "course_required",
  });

export type SaveAnnouncementValue = z.infer<typeof SaveAnnouncementInput>;

export const ListAnnouncementsInput = z.object({
  /** "mine" = authored by me (includes scheduled); "inbox" = visible to me. */
  scope: z.enum(["mine", "inbox"]).default("inbox"),
  courseId: z.string().uuid().nullable().optional(),
  limit: z.number().int().min(1).max(100).default(50),
});

export type ListAnnouncementsValue = z.infer<typeof ListAnnouncementsInput>;

export const AnnouncementIdInput = z.object({ id: z.string().uuid() });

export const ReplyAnnouncementInput = z.object({
  id: z.string().uuid(),
  body: z.string().trim().min(1).max(4_000),
});
