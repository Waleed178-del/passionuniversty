import { describe, expect, it } from "vitest";

import { ResolveLeaveTaskInput } from "@/lib/leave-schedule.schemas";
import { leaveResolutionState } from "@/lib/leave-schedule.server";

const uuid = "11111111-1111-4111-8111-111111111111";

describe("leave task contract", () => {
  it("refuses a reassignment without a substitute", () => {
    expect(ResolveLeaveTaskInput.safeParse({ taskId: uuid, action: "reassign" }).success).toBe(
      false,
    );
  });

  it("accepts a cancellation on its own — cancelling is the default", () => {
    expect(ResolveLeaveTaskInput.safeParse({ taskId: uuid, action: "cancel" }).success).toBe(true);
  });
});

describe("leave is fully processed only when nothing is pending", () => {
  const db = (rows: { status: string }[]) => ({
    from: () => ({ select: () => ({ eq: async () => ({ data: rows }) }) }),
  });

  it("stays pending while one class is unresolved", async () => {
    const state = await leaveResolutionState(
      db([{ status: "cancelled" }, { status: "pending" }]),
      uuid,
    );
    expect(state).toMatchObject({ pending: 1, resolved: 1, fullyProcessed: false });
  });

  it("is processed once every class is reassigned or cancelled", async () => {
    const state = await leaveResolutionState(
      db([{ status: "cancelled" }, { status: "reassigned" }]),
      uuid,
    );
    expect(state.fullyProcessed).toBe(true);
  });
});
