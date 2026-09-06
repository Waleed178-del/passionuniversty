/** Leave → timetable resolution contracts, shared by the server and the UI. */
import { z } from "zod";

export const LeaveTaskAction = z.enum(["reassign", "cancel"]);

export const ResolveLeaveTaskInput = z
  .object({
    taskId: z.string().uuid(),
    action: LeaveTaskAction,
    /** Required for `reassign`: the substitute who will take the class. */
    substituteInstructorId: z.string().uuid().optional(),
    note: z.string().trim().max(1_000).optional(),
    /**
     * Only way to assign someone the eligibility model does not endorse. A
     * written reason is mandatory so the exception is visible in the audit log.
     */
    overrideReason: z.string().trim().min(10).max(1_000).optional(),
  })
  .refine((v) => v.action !== "reassign" || !!v.substituteInstructorId, {
    path: ["substituteInstructorId"],
    message: "substitute_required",
  });

export type ResolveLeaveTaskValue = z.infer<typeof ResolveLeaveTaskInput>;

export const ListLeaveTasksInput = z.object({
  requestId: z.string().uuid().optional(),
  /** Only tasks still needing a decision. */
  pendingOnly: z.boolean().optional(),
});
export type ListLeaveTasksValue = z.infer<typeof ListLeaveTasksInput>;
