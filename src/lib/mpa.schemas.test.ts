import { describe, expect, it } from "vitest";
import {
  canDecide,
  describeAction,
  DecideInput,
  isActionable,
  MPA_ACTIONS,
  MpaPayloads,
  ProposeInput,
} from "@/lib/mpa.schemas";

const future = new Date(Date.now() + 3_600_000).toISOString();
const past = new Date(Date.now() - 3_600_000).toISOString();

describe("approval state", () => {
  it("treats a pending unexpired request as actionable", () => {
    expect(isActionable({ status: "pending", expires_at: future })).toBe(true);
  });

  it("rejects expired or already decided requests", () => {
    expect(isActionable({ status: "pending", expires_at: past })).toBe(false);
    expect(isActionable({ status: "approved", expires_at: future })).toBe(false);
    expect(isActionable({ status: "rejected", expires_at: future })).toBe(false);
    expect(isActionable({ status: "cancelled", expires_at: future })).toBe(false);
  });

  it("forbids self-approval", () => {
    const row = { status: "pending" as const, expires_at: future, initiator_id: "u1" };
    expect(canDecide(row, "u1")).toBe(false);
    expect(canDecide(row, "u2")).toBe(true);
  });

  it("forbids deciding an expired request even by another user", () => {
    expect(canDecide({ status: "pending", expires_at: past, initiator_id: "u1" }, "u2")).toBe(
      false,
    );
  });
});

describe("payload schemas", () => {
  it("covers every registered action", () => {
    for (const key of MPA_ACTIONS) expect(MpaPayloads[key]).toBeDefined();
  });

  it("bounds bulk role grants", () => {
    expect(MpaPayloads["role.bulk_grant"].safeParse({ userIds: [], role: "staff" }).success).toBe(
      false,
    );
    expect(
      MpaPayloads["role.bulk_grant"].safeParse({
        userIds: Array.from({ length: 201 }, () => crypto.randomUUID()),
        role: "staff",
      }).success,
    ).toBe(false);
    expect(
      MpaPayloads["role.bulk_grant"].safeParse({ userIds: [crypto.randomUUID()], role: "staff" })
        .success,
    ).toBe(true);
  });

  it("requires a uuid invoice", () => {
    expect(MpaPayloads["invoice.cancel"].safeParse({ invoiceId: "nope" }).success).toBe(false);
  });
});

describe("input contracts", () => {
  it("requires a substantive reason", () => {
    expect(
      ProposeInput.safeParse({ actionKey: "invoice.cancel", payload: {}, reason: "why" }).success,
    ).toBe(false);
    expect(
      ProposeInput.safeParse({
        actionKey: "invoice.cancel",
        payload: {},
        reason: "Duplicate invoice raised in error",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown actions", () => {
    expect(
      ProposeInput.safeParse({ actionKey: "drop.database", payload: {}, reason: "a".repeat(20) })
        .success,
    ).toBe(false);
  });

  it("validates decisions", () => {
    expect(DecideInput.safeParse({ requestId: crypto.randomUUID(), approve: true }).success).toBe(
      true,
    );
    expect(DecideInput.safeParse({ requestId: "x", approve: true }).success).toBe(false);
  });

  it("labels actions for display", () => {
    expect(describeAction("invoice.cancel")).toBe("Invoice cancellation");
    expect(describeAction("unknown.key")).toBe("unknown.key");
  });
});
