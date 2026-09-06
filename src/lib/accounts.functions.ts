import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

const StatusInput = z.object({
  status: z.enum(["guest", "approved", "rejected"]).default("guest"),
});

const DecisionInput = z.object({
  userId: z.string().uuid(),
  approve: z.boolean(),
  role: z.enum(["student", "teacher", "trainer", "staff"]).nullish(),
  department: z.enum(["student_affairs", "examinations", "registry", "general"]).nullish(),
  reason: z.string().max(500).nullish(),
});

const ReviewInput = z.object({ note: z.string().max(500).nullish() });

function parse<T extends z.ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
  return parsed.data;
}

/** Account approval queue. Admin / super_admin only. */
export const listAccounts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => parse(StatusInput, input))
  .handler(async ({ data, context }) => {
    const { callerIsAccountAdmin, fetchAccounts } = await import("@/lib/accounts.server");
    if (!(await callerIsAccountAdmin(context.supabase, context.userId))) {
      deny(ErrorCode.FORBIDDEN, context);
    }
    try {
      return await fetchAccounts(data.status);
    } catch (error) {
      return fail(ErrorCode.INTERNAL, error);
    }
  });

/** Approve (granting the agreed role) or reject a pending account. */
export const decideAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => parse(DecisionInput, input))
  .handler(async ({ data, context }) => {
    const { callerIsAccountAdmin, applyDecision } = await import("@/lib/accounts.server");
    if (!(await callerIsAccountAdmin(context.supabase, context.userId))) {
      deny(ErrorCode.FORBIDDEN, context);
    }
    if (data.userId === context.userId) throw new Error("cannot_decide_own_account");
    try {
      return await applyDecision(context.userId, {
        userId: data.userId,
        approve: data.approve,
        role: data.role ?? null,
        department: data.department ?? null,
        reason: data.reason ?? null,
      });
    } catch (error) {
      if (
        error instanceof Error &&
        (error.message === "max_two_roles" || error.message === "not_found")
      ) {
        throw error;
      }
      return fail(ErrorCode.INTERNAL, error);
    }
  });

/** A rejected applicant asks for a second review. */
export const requestAccountReview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => parse(ReviewInput, input))
  .handler(async ({ data, context }) => {
    const { reopenOwnAccount } = await import("@/lib/accounts.server");
    try {
      return await reopenOwnAccount(context.userId, data.note ?? null);
    } catch (error) {
      return fail(ErrorCode.INTERNAL, error);
    }
  });
