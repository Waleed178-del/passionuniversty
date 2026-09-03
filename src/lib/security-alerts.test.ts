import { describe, it, expect } from "vitest";
import {
  DEFAULT_ALERT_CONFIG,
  DEFAULT_ANOMALY_RULE,
  alertConfigFromEnv,
  anomalyRuleFromEnv,
  evaluateAnomaly,
  evaluateThreshold,
} from "@/lib/security-alerts";

const rule = { threshold: 3, windowMs: 60_000 };

describe("security alert thresholds", () => {
  it("fires exactly on the threshold, not before", () => {
    expect(evaluateThreshold("media_denied", "role_required", [1, 1], rule)).toBeNull();
    expect(evaluateThreshold("media_denied", "role_required", [1, 1, 1], rule)).toMatchObject({
      kind: "media_denied",
      reason: "role_required",
      count: 3,
      threshold: 3,
      windowMinutes: 1,
    });
  });

  it("sums the whole window rather than a single interval", () => {
    expect(evaluateThreshold("realtime_payload_dropped", "r", [2, 0, 2], rule)).toMatchObject({
      count: 4,
    });
  });

  it("stays quiet on an empty series", () => {
    expect(evaluateThreshold("media_denied", "r", [], rule)).toBeNull();
    expect(evaluateThreshold("media_denied", "r", [0, 0], rule)).toBeNull();
  });

  it("reads operator overrides from the environment and ignores junk", () => {
    const c = alertConfigFromEnv({
      SECURITY_ALERT_MEDIA_THRESHOLD: "4",
      SECURITY_ALERT_REALTIME_SUB_THRESHOLD: "-2",
      SECURITY_ALERT_WINDOW_MINUTES: "5",
    });
    expect(c.media_denied.threshold).toBe(4);
    // Negative is junk: the documented default stands.
    expect(c.realtime_subscription_denied.threshold).toBe(
      DEFAULT_ALERT_CONFIG.realtime_subscription_denied.threshold,
    );
    expect(c.media_denied.windowMs).toBe(5 * 60_000);
  });
});

describe("security anomaly detection", () => {
  const anomaly = { ...DEFAULT_ANOMALY_RULE, minCount: 5, baselineIntervals: 4, zThreshold: 3 };

  it("fires when the live interval stands far above its baseline", () => {
    const found = evaluateAnomaly("media_denied", "not_owner", 20, [1, 1, 2, 1], anomaly);
    expect(found).toMatchObject({ kind: "media_denied", count: 20, zThreshold: 3 });
    expect(found!.zScore).toBeGreaterThan(3);
  });

  it("keeps quiet below the absolute floor even on a huge relative jump", () => {
    expect(evaluateAnomaly("media_denied", "r", 4, [0, 0, 0, 0], anomaly)).toBeNull();
  });

  it("needs enough observed baseline intervals to judge anything", () => {
    expect(evaluateAnomaly("media_denied", "r", 50, [0, 0, 0, 1], anomaly, 2)).toBeNull();
  });

  it("does not fire when the level is simply steady", () => {
    expect(evaluateAnomaly("media_denied", "r", 10, [9, 10, 11, 10], anomaly)).toBeNull();
  });

  it("uses a Poisson-ish spread when the baseline is perfectly flat", () => {
    // stdDev is 0 here; without the fallback every non-zero count would be an
    // infinite z-score and every quiet bucket would alert on first use.
    const found = evaluateAnomaly("media_denied", "r", 6, [0, 0, 0, 0], anomaly);
    expect(found).toMatchObject({ baselineStdDev: 0 });
    expect(found!.zScore).toBe(6);
  });

  it("reads operator overrides from the environment and ignores junk", () => {
    const r = anomalyRuleFromEnv({
      SECURITY_ANOMALY_INTERVAL_MINUTES: "10",
      SECURITY_ANOMALY_MIN_COUNT: "8",
      SECURITY_ANOMALY_Z: "2.5",
    });
    expect(r).toMatchObject({ intervalMs: 10 * 60_000, minCount: 8, zThreshold: 2.5 });
    expect(anomalyRuleFromEnv({ SECURITY_ANOMALY_Z: "junk" })).toMatchObject({
      zThreshold: DEFAULT_ANOMALY_RULE.zThreshold,
    });
  });
});
