import { describe, expect, it } from "vitest";

import {
  ALERT_ACK_DEADLINE_MS,
  resolveAlertRouting,
  shouldEscalate,
} from "@/lib/ops-alert-routing";

describe("alert routing", () => {
  it("refuses to send before the group address exists", () => {
    const r = resolveAlertRouting({});
    expect(r.deliver).toBe(false);
    if (!r.deliver) expect(r.reason).toBe("no_group_address");
  });

  it("refuses a group with only one confirmed member", () => {
    const r = resolveAlertRouting({
      groupAddress: "ops-alerts@piu-syr.education",
      groupMembers: ["only.one@piu-syr.education"],
    });
    expect(r.deliver).toBe(false);
    if (!r.deliver) expect(r.reason).toBe("group_too_small");
  });

  it("delivers to the single group address once two members are named", () => {
    const r = resolveAlertRouting({
      groupAddress: " Ops-Alerts@piu-syr.education ",
      groupMembers: ["a@piu-syr.education", "b@piu-syr.education", "b@piu-syr.education"],
      escalationAddress: "cto@piu-syr.education",
    });
    expect(r).toMatchObject({
      deliver: true,
      to: "ops-alerts@piu-syr.education",
      memberCount: 2,
      escalationAddress: "cto@piu-syr.education",
    });
  });

  it("rejects a malformed group address rather than mailing nowhere", () => {
    const r = resolveAlertRouting({
      groupAddress: "not-an-email",
      groupMembers: ["a@b.co", "c@d.co"],
    });
    expect(r.deliver).toBe(false);
    if (!r.deliver) expect(r.reason).toBe("invalid_group_address");
  });
});

describe("escalation after four unacknowledged hours", () => {
  const fired = new Date("2026-09-06T00:00:00Z");
  const later = (ms: number) => new Date(fired.getTime() + ms);

  it("stays quiet inside the window", () => {
    expect(shouldEscalate({ firedAt: fired, now: later(ALERT_ACK_DEADLINE_MS - 1) })).toBe(false);
  });

  it("escalates an unacknowledged alert once the window passes", () => {
    expect(shouldEscalate({ firedAt: fired, now: later(ALERT_ACK_DEADLINE_MS + 1) })).toBe(true);
  });

  it("does not escalate an acknowledged alert", () => {
    expect(
      shouldEscalate({
        firedAt: fired,
        acknowledgedAt: later(60_000),
        now: later(ALERT_ACK_DEADLINE_MS + 1),
      }),
    ).toBe(false);
  });

  it("escalates only once per fire", () => {
    expect(
      shouldEscalate({
        firedAt: fired,
        escalatedAt: later(ALERT_ACK_DEADLINE_MS + 10),
        now: later(ALERT_ACK_DEADLINE_MS + 60_000),
      }),
    ).toBe(false);
  });

  it("escalates again after a fresh fire", () => {
    expect(
      shouldEscalate({
        firedAt: later(2 * ALERT_ACK_DEADLINE_MS),
        acknowledgedAt: later(60_000),
        escalatedAt: later(ALERT_ACK_DEADLINE_MS + 10),
        now: later(3 * ALERT_ACK_DEADLINE_MS + 1),
      }),
    ).toBe(true);
  });
});
