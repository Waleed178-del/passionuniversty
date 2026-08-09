/**
 * MPA server functions. Thin wrappers only — every runtime helper lives in
 * `mpa.server.ts` so server-fn splitting cannot drop a sibling declaration.
 */
import { createServerFn } from "@tanstack/react-start";
import { requireBoundSession } from "@/lib/session-binding.functions";
import { CancelInput, DecideInput, ProposeInput } from "@/lib/mpa.schemas";
import { ErrorCode } from "@/lib/server-errors";

export const proposeApproval = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = ProposeInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireBoundSession])
  .handler(async ({ data, context }) => {
    const { proposeAction } = await import("@/lib/mpa.server");
    return proposeAction(context.userId, data.actionKey, data.payload, data.reason);
  });

export const decideApproval = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = DecideInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireBoundSession])
  .handler(async ({ data, context }) => {
    const { decideAction } = await import("@/lib/mpa.server");
    return decideAction(context.userId, data.requestId, data.approve, data.note);
  });

export const cancelApproval = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const parsed = CancelInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireBoundSession])
  .handler(async ({ data, context }) => {
    const { cancelAction } = await import("@/lib/mpa.server");
    await cancelAction(context.userId, data.requestId);
    return { ok: true };
  });

export const listApprovals = createServerFn({ method: "GET" })
  .middleware([requireBoundSession])
  .handler(async ({ context }) => {
    const { listActionable } = await import("@/lib/mpa.server");
    return listActionable(context.userId);
  });
