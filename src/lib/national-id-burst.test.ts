/**
 * Bulk-decrypt alerting (plan §1.5).
 *
 * `recordBulkReveal` only fires when a caller declares itself bulk. The failure
 * mode that matters is the opposite one: a loop revealing a row at a time,
 * which no declaration covers. These tests pin the durable tripwire —
 * `revealNationalId` counts the actor's recent access-log rows and raises the
 * operator alert once the window exceeds `BULK_REVEAL_THRESHOLD`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const inserted: Array<Record<string, unknown>> = [];
const alerts: Array<{ key: string; detail: string; value?: number }> = [];
let logCount = 0;

vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    return {
      from: () => ({
        insert: async (row: Record<string, unknown>) => {
          inserted.push(row);
          logCount += 1;
          return { error: null };
        },
        select: () => ({
          eq: () => ({
            gte: async () => ({ count: logCount, error: null }),
          }),
        }),
      }),
      rpc: async () => ({ data: true, error: null }),
    };
  },
}));

vi.mock("@/lib/ops-jobs.server", () => ({
  raiseAlert: async (key: string, detail: string, value?: number) => {
    alerts.push({ key, detail, value });
    return true;
  },
}));

const ACTOR = "00000000-0000-4000-9000-000000000001";

let revealNationalId: typeof import("@/lib/national-id.server").revealNationalId;
let BULK_REVEAL_THRESHOLD: number;

beforeEach(async () => {
  inserted.length = 0;
  alerts.length = 0;
  logCount = 0;
  const mod = await import("@/lib/national-id.server");
  revealNationalId = mod.revealNationalId;
  BULK_REVEAL_THRESHOLD = mod.BULK_REVEAL_THRESHOLD;
});

async function reveal(n: number) {
  for (let i = 0; i < n; i += 1) {
    await revealNationalId({
      actorId: ACTOR,
      subjectKind: "student",
      subjectId: `subject-${i}`,
      purpose: "roster.print",
      sealed: null,

      correlationId: "corr-1",
    });
  }
}

describe("reveal burst tripwire", () => {
  it("stays quiet for ordinary one-off lookups", async () => {
    await reveal(BULK_REVEAL_THRESHOLD);
    expect(inserted).toHaveLength(BULK_REVEAL_THRESHOLD);
    expect(alerts).toEqual([]);
  });

  it("alerts once the actor crosses the threshold inside the window", async () => {
    await reveal(BULK_REVEAL_THRESHOLD + 1);
    expect(alerts.map((a) => a.key)).toContain("national_id.bulk_reveal");
    expect(alerts[0]!.value).toBe(BULK_REVEAL_THRESHOLD + 1);
    expect(alerts[0]!.detail).toContain(ACTOR);
  });

  it("logs every reveal regardless of whether it alerted", async () => {
    await reveal(BULK_REVEAL_THRESHOLD + 2);
    expect(inserted).toHaveLength(BULK_REVEAL_THRESHOLD + 2);
    expect(inserted.every((row) => row["subject_count"] === 1)).toBe(true);
  });
});
