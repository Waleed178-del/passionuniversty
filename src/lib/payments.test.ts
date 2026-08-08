import { describe, expect, it } from "vitest";
import {
  isFreshTimestamp,
  isReusable,
  mapGatewayStatus,
  outstandingOf,
  providerRefFor,
  signaturePayload,
} from "@/lib/payments";

describe("mapGatewayStatus", () => {
  it("maps every known success alias to succeeded", () => {
    for (const raw of ["paid", "PAID", " captured ", "success", "completed"]) {
      expect(mapGatewayStatus(raw)).toBe("succeeded");
    }
  });

  it("maps failures, expiries and cancellations", () => {
    expect(mapGatewayStatus("declined")).toBe("failed");
    expect(mapGatewayStatus("timeout")).toBe("expired");
    expect(mapGatewayStatus("canceled")).toBe("cancelled");
  });

  it("rejects unknown or missing statuses instead of guessing", () => {
    expect(mapGatewayStatus("weird")).toBeNull();
    expect(mapGatewayStatus(null)).toBeNull();
    expect(mapGatewayStatus("")).toBeNull();
  });
});

describe("isReusable", () => {
  const future = new Date(Date.now() + 60_000).toISOString();
  const past = new Date(Date.now() - 60_000).toISOString();

  it("re-uses a pending attempt that has not timed out", () => {
    expect(isReusable({ status: "pending", expires_at: future })).toBe(true);
  });

  it("does not re-use an expired or settled attempt", () => {
    expect(isReusable({ status: "pending", expires_at: past })).toBe(false);
    expect(isReusable({ status: "succeeded", expires_at: future })).toBe(false);
  });
});

describe("outstandingOf", () => {
  it("never reports a negative balance", () => {
    expect(outstandingOf({ total_amount: 100, paid_amount: 130 })).toBe(0);
  });

  it("rounds to cents and tolerates string numerics", () => {
    expect(outstandingOf({ total_amount: "100.4567", paid_amount: "0.4" })).toBe(100.06);
    expect(outstandingOf({})).toBe(0);
  });
});

describe("webhook signature inputs", () => {
  it("binds the timestamp into the signed payload", () => {
    expect(signaturePayload("1700000000", '{"a":1}')).toBe('1700000000.{"a":1}');
  });

  it("accepts fresh timestamps and refuses stale or bogus ones", () => {
    const now = 1_700_000_000_000;
    expect(isFreshTimestamp("1700000000", now)).toBe(true);
    expect(isFreshTimestamp("1699999000", now)).toBe(false);
    expect(isFreshTimestamp("not-a-number", now)).toBe(false);
    expect(isFreshTimestamp("-5", now)).toBe(false);
  });
});

describe("providerRefFor", () => {
  it("is deterministic per idempotency key", () => {
    const key = "3f1c0c9e-2b6a-4d0f-9d1e-8a7b6c5d4e3f";
    expect(providerRefFor(key)).toBe(providerRefFor(key));
    expect(providerRefFor(key)).toMatch(/^SC-[0-9A-F]{24}$/);
  });

  it("differs between keys", () => {
    expect(providerRefFor("3f1c0c9e-2b6a-4d0f-9d1e-8a7b6c5d4e3f")).not.toBe(
      providerRefFor("aa1c0c9e-2b6a-4d0f-9d1e-8a7b6c5d4e3f"),
    );
  });
});
