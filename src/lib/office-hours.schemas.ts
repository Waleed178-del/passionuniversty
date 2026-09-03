/** Office-hours input contracts, shared by the server functions and the UI. */
import { z } from "zod";

export const OfficeHourMode = z.enum(["online", "in_person"]);

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const SaveTemplateInput = z
  .object({
    id: z.string().uuid().optional(),
    courseId: z.string().uuid().nullable().optional(),
    /** 0 = Sunday, matching Postgres `dow` and `Date#getDay()`. */
    weekday: z.number().int().min(0).max(6),
    startTime: z.string().regex(TIME),
    endTime: z.string().regex(TIME),
    slotMinutes: z.number().int().min(10).max(240).default(30),
    mode: OfficeHourMode.default("online"),
    locationOrUrl: z.string().trim().max(500).nullable().optional(),
    horizonDays: z.number().int().min(7).max(120).default(28),
    isActive: z.boolean().default(true),
  })
  .refine((v) => v.endTime > v.startTime, { path: ["endTime"], message: "invalid_window" });

export type SaveTemplateValue = z.infer<typeof SaveTemplateInput>;

export const SaveSlotInput = z
  .object({
    id: z.string().uuid().optional(),
    courseId: z.string().uuid().nullable().optional(),
    startsAt: z.string().datetime(),
    endsAt: z.string().datetime(),
    mode: OfficeHourMode.default("online"),
    locationOrUrl: z.string().trim().max(500).nullable().optional(),
    note: z.string().trim().max(1_000).nullable().optional(),
    isOpen: z.boolean().default(true),
  })
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), {
    path: ["endsAt"],
    message: "invalid_window",
  });

export type SaveSlotValue = z.infer<typeof SaveSlotInput>;

export const ListSlotsInput = z.object({
  /** "mine" = slots I host; "available" = open upcoming slots I may book. */
  scope: z.enum(["mine", "available"]).default("available"),
  teacherId: z.string().uuid().nullable().optional(),
  courseId: z.string().uuid().nullable().optional(),
  limit: z.number().int().min(1).max(200).default(100),
});

export type ListSlotsValue = z.infer<typeof ListSlotsInput>;

export const BookSlotInput = z.object({
  slotId: z.string().uuid(),
  topic: z.string().trim().max(500).optional(),
});

export type BookSlotValue = z.infer<typeof BookSlotInput>;

export const CancelBookingInput = z.object({
  bookingId: z.string().uuid(),
  reason: z.string().trim().max(500).optional(),
});

export type CancelBookingValue = z.infer<typeof CancelBookingInput>;

export const IdInput = z.object({ id: z.string().uuid() });
