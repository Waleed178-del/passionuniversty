import { describe, it, expect, beforeEach, vi } from "vitest";
import { securityEventSchema } from "@/lib/security-events.schemas";

const writes: { table: string; row: Record<string, unknown> }[] = [];
/** Audit rows only; denials also append a metric increment on the same client. */
const inserted = {
  get length() {
    return audit().length;
  },
} as never;
const audit = () => writes.filter((w) => w.table === "audit_log").map((w) => w.row);

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => ({
      insert: (row: Record<string, unknown>) => {
        writes.push({ table, row });
        return Promise.resolve({ error: null });
      },
    }),
  },
}));

const load = () => import("@/lib/security-events.server");

describe("security event contract", () => {
  it("accepts media and realtime denials", () => {
    expect(
      securityEventSchema.safeParse({
        kind: "media_denied",
        operation: "insert",
        bucket: "media",
        path: "cms/a.png",
        reason: "role_required",
      }).success,
    ).toBe(true);
    expect(
      securityEventSchema.safeParse({
        kind: "realtime_subscription_denied",
        channel: "rt-dashboard",
        table: "audit_log",
        reason: "table_not_allowed",
      }).success,
    ).toBe(true);
  });

  it("rejects unknown kinds and malformed payloads", () => {
    expect(securityEventSchema.safeParse({ kind: "whatever" }).success).toBe(false);
    expect(
      securityEventSchema.safeParse({
        kind: "media_denied",
        operation: "drop_table",
        bucket: "media",
        path: "cms/a",
        reason: "x",
      }).success,
    ).toBe(false);
  });
});

describe("denial audit + metrics", () => {
  beforeEach(async () => {
    writes.length = 0;
    const { resetSecurityMetrics } = await load();
    resetSecurityMetrics();
  });

  it("writes an audit row for a denied media check", async () => {
    const { recordSecurityEvent } = await load();
    await recordSecurityEvent(
      {
        kind: "media_denied",
        operation: "update",
        bucket: "media",
        path: "course/x/y.pdf",
        reason: "not_owner",
      },
      "user-1",
    );
    expect(audit()).toHaveLength(1);
    expect(audit()[0]!).toMatchObject({
      actor_id: "user-1",
      action: "security.media.denied",
      entity: "storage.objects",
    });
    expect(audit()[0]!["metadata"]).toMatchObject({ reason: "not_owner", outcome: "denied" });
  });

  it("counts repeated denials per reason", async () => {
    const { recordSecurityEvent, securityMetrics } = await load();
    for (let i = 0; i < 3; i += 1) {
      await recordSecurityEvent(
        {
          kind: "realtime_subscription_denied",
          channel: "rt-dashboard",
          table: "audit_log",
          reason: "table_not_allowed",
        },
        "user-2",
      );
    }
    await recordSecurityEvent(
      {
        kind: "realtime_payload_dropped",
        channel: "messages:1",
        table: "messages",
        reason: "conversation_scope_mismatch",
      },
      "user-2",
    );

    const metrics = securityMetrics();
    expect(metrics[0]).toMatchObject({
      key: "security.realtime.subscription_denied:table_not_allowed",
      count: 3,
    });
    expect(metrics.map((m) => m.key)).toContain(
      "security.realtime.payload_dropped:conversation_scope_mismatch",
    );
  });
});
