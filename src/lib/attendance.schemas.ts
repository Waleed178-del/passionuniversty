/** Validation schemas for the attendance server functions. */
import { z } from "zod";

const uuid = z.string().uuid();

export const OfferingSessionsInput = z.object({
  offeringId: uuid,
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const CreateSessionInput = z.object({
  offeringId: uuid,
  scheduledDate: z.string().min(8),
  startTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  endTime: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/),
  sessionType: z.enum(["lecture", "lab", "seminar", "tutorial", "exam"]).default("lecture"),
  roomId: uuid.nullish(),
  notes: z.string().trim().max(500).nullish(),
});

export const SessionIdInput = z.object({ sessionId: uuid });

export const SaveRollCallInput = z.object({
  sessionId: uuid,
  entries: z
    .array(
      z.object({
        studentId: uuid,
        status: z.enum(["present", "absent", "late", "excused"]),
        notes: z.string().trim().max(300).nullish(),
      }),
    )
    .min(1)
    .max(500),
});

export const CourseAttendanceReportInput = z.object({ offeringId: uuid });

export const StudentAttendanceInput = z.object({ studentId: uuid.nullish() });

export type CreateSessionInputValue = z.infer<typeof CreateSessionInput>;
export type SaveRollCallInputValue = z.infer<typeof SaveRollCallInput>;
