import { describe, it, expect } from "vitest";
import {
  DEFAULT_ALERT_CONFIG,
  DEFAULT_ANOMALY_RULE,
  SecurityAlertTracker,
  SecurityAnomalyDetector,
  alertConfigFromEnv,
  anomalyRuleFromEnv,
  type SecurityAnomaly,
} from "@/lib/security-alerts";

const rule = { threshold: 3, windowMs: 60_000, cooldownMs: 300_000 };
const config = {
  media_denied: rule,
  realtime_subscription_denied: rule,
  realtime_payload_dropped: rule,
};

describe("security alert thresholds", () => {
  it("fires exactly on the threshold, not before", () => {
    const t = new SecurityAlertTracker(config);
    expect(t.record("media_denied", "role_required", 1_000)).toBeNull();
    expect(t.record("media_denied", "role_required", 2_000)).toBeNull();
    const alert = t.record("media_denied", "role_required", 3_000);
    expect(alert).toMatchObject({ kind: "media_denied", reason: "role_required", count: 3, threshold: 3 });
  });

  it("counts per (kind, reason) bucket independently", () => {
    const t = new SecurityAlertTracker(config);
    t.record("media_denied", "a", 1);
    t.record("media_denied", "b", 2);
    t.record("realtime_subscription_denied", "a", 3);
    expect(t.record("media_denied", "a", 4)).toBeNull();
    expect(t.record("media_denied", "a", 5)).not.toBeNull();
  });

  it("forgets hits that fall out of the window", () => {
    const t = new SecurityAlertTracker(config);
    t.record("media_denied", "r", 0);
    t.record("media_denied", "r", 1_000);
    // Both earlier hits are older than the 60s window by now.
    expect(t.record("media_denied", "r", 120_000)).toBeNull();
  });

  it("rate limits re-alerting with the cooldown", () => {
    const t = new SecurityAlertTracker(config);
    for (const at of [1, 2, 3]) t.record("realtime_payload_dropped", "row_not_readable", at);
    expect(t.record("realtime_payload_dropped", "row_not_readable", 10)).toBeNull();
    // Past the cooldown a sustained attack alerts again.
    for (const at of [400_001, 400_002]) t.record("realtime_payload_dropped", "row_not_readable", at);
    expect(t.record("realtime_payload_dropped", "row_not_readable", 400_003)).not.toBeNull();
  });

  it("reads operator overrides from the environment and ignores junk", () => {
    const c = alertConfigFromEnv({
      SECURITY_ALERT_MEDIA_THRESHOLD: "4",
      SECURITY_ALERT_REALTIME_SUB_THRESHOLD: "-2",
      SECURITY_ALERT_WINDOW_MINUTES: "5",
      SECURITY_ALERT_COOLDOWN_MINUTES: "abc",
    });
    expect(c.media_denied.threshold).toBe(4);
    expect(c.realtime_subscription_denied.threshold).toBe(
      DEFAULT_ALERT_CONFIG.realtime_subscription_denied.threshold,
    );
    expect(c.media_denied.windowMs).toBe(5 * 60_000);
    expect(c.media_denied.cooldownMs).toBe(30 * 60_000);
  });

  it("defaults are conservative but non-zero", () => {
    for (const rule of Object.values(DEFAULT_ALERT_CONFIG)) {
      expect(rule.threshold).toBeGreaterThan(0);
      expect(rule.windowMs).toBeGreaterThan(0);
      expect(rule.cooldownMs).toBeGreaterThanOrEqual(rule.windowMs);
    }
  });
});

describe("security anomaly detection", () => {
  const rule = {
    intervalMs: 60_000,
    baselineIntervals: 5,
    minBaselineIntervals: 3,
    zThreshold: 3,
    minCount: 5,
    cooldownMs: 600_000,
  };
  const min = 60_000;

  function feed(d: SecurityAnomalyDetector, slot: number, times: number) {
    let first: SecurityAnomaly | null = null;
    for (let i = 0; i < times; i += 1) {
      const a = d.record("media_denied", "r", slot * min + i);
      if (a && !first) first = a;
    }
    return first;
  }

  it("stays quiet without enough baseline intervals", () => {
    const d = new SecurityAnomalyDetector(rule);
    expect(feed(d, 0, 50)).toBeNull();
  });

  it("fires when a quiet bucket spikes far above its baseline", () => {
    const d = new SecurityAnomalyDetector(rule);
    feed(d, 1, 1);
    feed(d, 2, 1);
    feed(d, 3, 1);
    const anomaly = feed(d, 4, 12);
    expect(anomaly).toMatchObject({ kind: "media_denied", reason: "r" });
    expect(anomaly!.zScore).toBeGreaterThanOrEqual(rule.zThreshold);
  });

  it("does not fire on steady traffic", () => {
    const d = new SecurityAnomalyDetector(rule);
    for (let slot = 1; slot <= 6; slot += 1) {
      const a = feed(d, slot, 8);
      if (slot < 6) continue;
      expect(a).toBeNull();
    }
  });

  it("ignores small absolute spikes below minCount", () => {
    const d = new SecurityAnomalyDetector(rule);
    feed(d, 1, 0);
    feed(d, 2, 1);
    feed(d, 3, 1);
    expect(feed(d, 4, 4)).toBeNull();
  });

  it("rate limits repeat anomalies with the cooldown", () => {
    const d = new SecurityAnomalyDetector(rule);
    feed(d, 1, 1);
    feed(d, 2, 1);
    feed(d, 3, 1);
    expect(feed(d, 4, 12)).not.toBeNull();
    expect(feed(d, 5, 30)).toBeNull();
  });

  it("reads overrides from the environment", () => {
    const r = anomalyRuleFromEnv({
      SECURITY_ANOMALY_INTERVAL_MINUTES: "2",
      SECURITY_ANOMALY_Z: "2.5",
      SECURITY_ANOMALY_MIN_COUNT: "9",
      SECURITY_ANOMALY_BASELINE_INTERVALS: "7",
    });
    expect(r).toMatchObject({
      intervalMs: 120_000,
      zThreshold: 2.5,
      minCount: 9,
      baselineIntervals: 7,
    });
    expect(anomalyRuleFromEnv({ SECURITY_ANOMALY_Z: "junk" })).toMatchObject({
      zThreshold: DEFAULT_ANOMALY_RULE.zThreshold,
    });
  });
});
