import { describe, it, expect } from "vitest";
import {
  evaluateSubscription,
  isPayloadAuthorized,
  partitionAuthorizedPayloads,
  type ChangePayload,
  type RealtimeViewer,
} from "@/lib/realtime-guards";
import { CHANNEL_CONFIG } from "@/lib/realtime.config";

const viewer: RealtimeViewer = { userId: "me", conversationIds: ["c1"], studentIds: ["s1"] };

describe("realtime edge cases", () => {
  it("re-evaluates on every resubscribe rather than trusting a prior allow", () => {
    // Same channel, torn down and re-established with a tampered config: the
    // second attempt must be judged on its own merits.
    const first = evaluateSubscription({ table: "messages", config: CHANNEL_CONFIG });
    const second = evaluateSubscription({
      table: "messages",
      config: { ...CHANNEL_CONFIG, broadcast: { self: true } },
    });
    expect(first).toEqual({ allowed: true });
    expect(second).toEqual({ allowed: false, reason: "broadcast_not_allowed" });
  });

  it("is idempotent across repeated subscribe attempts", () => {
    const results = Array.from({ length: 5 }, () =>
      evaluateSubscription({ table: "notifications", config: CHANNEL_CONFIG }),
    );
    expect(new Set(results.map((r) => JSON.stringify(r))).size).toBe(1);
  });

  it("drops rows the viewer lost access to after a permission change", () => {
    const row: ChangePayload = {
      table: "messages",
      eventType: "INSERT",
      new: { id: "m1", conversation_id: "c1", sender_id: "other" },
    };
    expect(isPayloadAuthorized(viewer, row)).toBe(true);
    // The viewer was removed from the conversation; a channel refresh rebuilds
    // the viewer snapshot and the same payload is now unauthorized.
    const refreshed: RealtimeViewer = { ...viewer, conversationIds: [] };
    expect(isPayloadAuthorized(refreshed, row)).toBe(false);
  });

  it("grants rows the viewer just gained access to without a resubscribe", () => {
    const row: ChangePayload = { table: "messages", new: { conversation_id: "c2" } };
    expect(isPayloadAuthorized(viewer, row)).toBe(false);
    expect(isPayloadAuthorized({ ...viewer, conversationIds: ["c1", "c2"] }, row)).toBe(true);
  });

  it("revoked staff elevation stops blanket delivery immediately", () => {
    const row: ChangePayload = { table: "requests", new: { student_id: "s-other" } };
    expect(isPayloadAuthorized({ userId: "me", isStaff: true }, row)).toBe(true);
    expect(isPayloadAuthorized({ userId: "me", isStaff: false }, row)).toBe(false);
  });

  it("a signed-out viewer receives nothing, even for previously owned rows", () => {
    const row: ChangePayload = { table: "notifications", new: { user_id: "me" } };
    expect(isPayloadAuthorized({ userId: null }, row)).toBe(false);
  });

  it("splits a mixed batch instead of dropping or leaking the whole thing", () => {
    const batch: ChangePayload[] = [
      { table: "notifications", new: { id: "n1", user_id: "me" } },
      { table: "notifications", new: { id: "n2", user_id: "someone-else" } },
      { table: "messages", new: { id: "m1", conversation_id: "c1" } },
      { table: "messages", new: { id: "m2", conversation_id: "c9" } },
      { table: "requests", new: { id: "r1", student_id: "s1" } },
      { table: "requests", new: { id: "r2", student_id: "s2" } },
    ];
    const { authorized, dropped } = partitionAuthorizedPayloads(viewer, batch);
    expect(authorized.map((p) => (p.new as any).id)).toEqual(["n1", "m1", "r1"]);
    expect(dropped.map((p) => (p.new as any).id)).toEqual(["n2", "m2", "r2"]);
  });

  it("a DELETE payload is judged on its old row", () => {
    const del: ChangePayload = {
      table: "notifications",
      eventType: "DELETE",
      new: null,
      old: { id: "n1", user_id: "someone-else" },
    };
    expect(isPayloadAuthorized(viewer, del)).toBe(false);
    expect(
      isPayloadAuthorized(viewer, { ...del, old: { id: "n2", user_id: "me" } }),
    ).toBe(true);
  });

  it("an empty payload (RLS-masked row) is never rendered", () => {
    const { authorized, dropped } = partitionAuthorizedPayloads(viewer, [
      { table: "messages", new: {} },
      { table: "messages", new: null, old: null },
    ]);
    expect(authorized).toHaveLength(0);
    expect(dropped).toHaveLength(2);
  });

  it("an empty batch is a no-op", () => {
    expect(partitionAuthorizedPayloads(viewer, [])).toEqual({ authorized: [], dropped: [] });
  });
});
