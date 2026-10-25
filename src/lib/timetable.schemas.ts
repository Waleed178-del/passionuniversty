import { z } from "zod";

const uuid = z.string().uuid();
const time = z.string().regex(/^\d{1,2}:\d{2}(:\d{2})?$/, "invalid_time");

export const TermIdInput = z.object({ termId: uuid });

export const CreateOfferingInput = z.object({
  courseId: uuid,
  termId: uuid,
  sectionNumber: z.string().trim().min(1).max(30),
  capacity: z.number().int().min(1).max(5000),
  enrollmentStatus: z.enum(["draft", "open", "closed", "waitlist", "cancelled"]),
});
export type CreateOfferingValue = z.infer<typeof CreateOfferingInput>;

export const TimetableInput = z.object({
  termId: uuid,
  roomId: uuid.nullish(),
  buildingId: uuid.nullish(),
});

export const UpsertBuildingInput = z.object({
  id: uuid.nullish(),
  code: z.string().trim().min(1).max(20),
  nameAr: z.string().trim().min(1).max(200),
  nameEn: z.string().trim().max(200).nullish(),
  address: z.string().trim().max(500).nullish(),
});

export const UpsertRoomInput = z.object({
  id: uuid.nullish(),
  buildingId: uuid.nullish(),
  roomNumber: z.string().trim().min(1).max(30),
  nameAr: z.string().trim().max(200).nullish(),
  kind: z.enum(["classroom", "lab", "auditorium", "studio", "office", "online"]),
  capacity: z.number().int().min(0).max(5000),
  isActive: z.boolean(),
  notes: z.string().trim().max(1000).nullish(),
});

export const RoomIdInput = z.object({ roomId: uuid });
export const BuildingIdInput = z.object({ buildingId: uuid });
export const ScheduleIdInput = z.object({ scheduleId: uuid });

export const UpsertScheduleInput = z
  .object({
    id: uuid.nullish(),
    offeringId: uuid,
    roomId: uuid.nullish(),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: time,
    endTime: time,
    weeksStart: z.number().int().min(1).max(60),
    weeksEnd: z.number().int().min(1).max(60),
    sessionType: z.enum(["lecture", "lab", "seminar", "tutorial", "exam"]),
    notes: z.string().trim().max(1000).nullish(),
  })
  .refine((v) => v.weeksEnd >= v.weeksStart, { message: "invalid_week_range" });

export type UpsertBuildingValue = z.infer<typeof UpsertBuildingInput>;
export type UpsertRoomValue = z.infer<typeof UpsertRoomInput>;
export type UpsertScheduleValue = z.infer<typeof UpsertScheduleInput>;
export type TimetableValue = z.infer<typeof TimetableInput>;
