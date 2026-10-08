import { describe, it, expect } from "vitest";
import {
  evaluateSubscription,
  isPayloadAuthorized,
  REALTIME_TABLES,
  type RealtimeViewer,
} from "@/lib/realtime-guards";
import { CHANNEL_CONFIG } from "@/lib/realtime.config";

const viewer: RealtimeViewer = {
  userId: "me",
  conversationIds: ["c1"],
  studentIds: ["s1"],
};

describe("realtime subscription rules", () => {
  it("accepts the app's own channel configuration", () => {
    expect(evaluateSubscription({ table: "notifications", config: CHANNEL_CONFIG })).toEqual({
      allowed: true,
    });
  });

  it("only allows RLS-protected tables from the allowlist", () => {
    for (const table of REALTIME_TABLES) {
      expect(evaluateSubscription({ table }).allowed).toBe(true);
    }
    expect(evaluateSubscription({ table: "user_roles" })).toEqual({
      allowed: false,
      reason: "table_not_allowed",
    });
    expect(evaluateSubscription({ table: "audit_log" }).allowed).toBe(false);
  });

  it("refuses non-public schemas", () => {
    expect(evaluateSubscription({ table: "notifications", schema: "auth" })).toEqual({
      allowed: false,
      reason: "schema_not_allowed",
    });
  });

  it("refuses broadcast, presence and private channels", () => {
    expect(
      evaluateSubscription({
        table: "messages",
        config: { broadcast: { self: true, ack: false } },
      }),
    ).toEqual({ allowed: false, reason: "broadcast_not_allowed" });
    expect(
      evaluateSubscription({ table: "messages", config: { presence: { key: "room" } } }),
    ).toEqual({ allowed: false, reason: "presence_not_allowed" });
    expect(evaluateSubscription({ table: "messages", config: { private: true } })).toEqual({
      allowed: false,
      reason: "private_channel_not_allowed",
    });
  });

  it("the shared channel config disables client-authored transports", () => {
    expect(CHANNEL_CONFIG.broadcast).toEqual({ self: false, ack: false });
    expect(CHANNEL_CONFIG.presence).toEqual({ key: "" });
    expect(CHANNEL_CONFIG.private).toBe(false);
  });
});

describe("realtime payload authorisation", () => {
  it("drops everything for an anonymous viewer", () => {
    expect(
      isPayloadAuthorized({ userId: null }, { table: "notifications", new: { user_id: "me" } }),
    ).toBe(false);
  });

  it("delivers only rows owned by the viewer", () => {
    expect(isPayloadAuthorized(viewer, { table: "notifications", new: { user_id: "me" } })).toBe(
      true,
    );
    expect(isPayloadAuthorized(viewer, { table: "notifications", new: { user_id: "other" } })).toBe(
      false,
    );
  });

  it("scopes message rows to the viewer's conversations", () => {
    expect(isPayloadAuthorized(viewer, { table: "messages", new: { conversation_id: "c1" } })).toBe(
      true,
    );
    expect(isPayloadAuthorized(viewer, { table: "messages", new: { conversation_id: "c9" } })).toBe(
      false,
    );
  });

  it("scopes student-scoped rows to the viewer's own student records", () => {
    expect(isPayloadAuthorized(viewer, { table: "invoices", new: { student_id: "s1" } })).toBe(
      true,
    );
    expect(isPayloadAuthorized(viewer, { table: "invoices", new: { student_id: "s2" } })).toBe(
      false,
    );
  });

  it("uses the old row on deletes", () => {
    expect(
      isPayloadAuthorized(viewer, {
        table: "notifications",
        eventType: "DELETE",
        old: { user_id: "other" },
      }),
    ).toBe(false);
    expect(
      isPayloadAuthorized(viewer, {
        table: "notifications",
        eventType: "DELETE",
        old: { user_id: "me" },
      }),
    ).toBe(true);
  });

  it("drops empty payloads and lets staff see scoped rows", () => {
    expect(isPayloadAuthorized(viewer, { table: "requests", new: {} })).toBe(false);
    expect(
      isPayloadAuthorized(
        { userId: "admin", isStaff: true },
        {
          table: "invoices",
          new: { student_id: "s9" },
        },
      ),
    ).toBe(true);
  });
});
