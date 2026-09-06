/** Request workflow server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import { correlationIdOf } from "@/lib/correlation";

const REQUEST_TYPES = [
  "document",
  "grade_objection",
  "grievance",
  "scholarship",
  "leave",
  "other",
] as const;

const CreateInput = z.object({
  type: z.enum(REQUEST_TYPES),
  title: z.string().min(3).max(200),
  description: z.string().max(4000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const AdvanceInput = z.object({
  requestId: z.string().uuid(),
  decision: z.enum(["approve", "reject", "return", "comment"]),
  note: z.string().max(2000).optional(),
});

const AssignInput = z.object({
  requestId: z.string().uuid(),
  assigneeId: z.string().uuid().nullable(),
});

export const submitRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = CreateInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { createRequest } = await import("@/lib/requests-workflow.server");
    return createRequest(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

export const decideRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = AdvanceInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { advanceRequest } = await import("@/lib/requests-workflow.server");
    return advanceRequest(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

export const assignRequest = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = AssignInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ data, context }): Promise<any> => {
    const { reassignRequest } = await import("@/lib/requests-workflow.server");
    return reassignRequest(
      {
        supabase: context.supabase,
        userId: context.userId,
        correlationId: correlationIdOf(context),
      },
      data,
    );
  });

/** Staff-only: escalate every overdue, not-yet-escalated request to supervisors. */
export const escalateOverdueRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const { escalateOverdue } = await import("@/lib/requests-workflow.server");
    return escalateOverdue({
      supabase: context.supabase,
      userId: context.userId,
      correlationId: correlationIdOf(context),
    });
  });

export const getRequestWorkflow = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<any> => {
    const { loadWorkflowContext } = await import("@/lib/requests-workflow.server");
    return loadWorkflowContext({ supabase: context.supabase, userId: context.userId });
  });
