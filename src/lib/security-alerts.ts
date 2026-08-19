/**
 * Threshold alerting for denied security checks.
 *
 * Pure, dependency-free sliding-window counting so it can be unit tested and
 * reused on either side of the wire. `security-events.server.ts` feeds every
 * denial in and raises an operator alert when a bucket crosses its threshold
 * inside the window. Re-alerting is rate limited by `cooldownMs` so a sustained
 * attack produces a readable trail instead of one row per request.
 */

export type SecurityAlertRule = {
  /** Denials of this kind within `windowMs` needed to fire. */
  threshold: number;
  windowMs: number;
  /** Minimum gap between two alerts for the same bucket. */
  cooldownMs: number;
};

export type SecurityAlertConfig = {
  media_denied: SecurityAlertRule;
  realtime_subscription_denied: SecurityAlertRule;
  realtime_payload_dropped: SecurityAlertRule;
};

export const DEFAULT_ALERT_CONFIG: SecurityAlertConfig = {
  media_denied: { threshold: 10, windowMs: 10 * 60_000, cooldownMs: 30 * 60_000 },
  realtime_subscription_denied: { threshold: 5, windowMs: 10 * 60_000, cooldownMs: 30 * 60_000 },
  realtime_payload_dropped: { threshold: 20, windowMs: 10 * 60_000, cooldownMs: 30 * 60_000 },
};

function positiveInt(raw: string | undefined, fallback: number): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

/**
 * Reads operator overrides from the environment. Every value is optional; an
 * unset or malformed variable keeps the documented default.
 *
 *   SECURITY_ALERT_MEDIA_THRESHOLD, SECURITY_ALERT_REALTIME_SUB_THRESHOLD,
 *   SECURITY_ALERT_REALTIME_PAYLOAD_THRESHOLD,
 *   SECURITY_ALERT_WINDOW_MINUTES, SECURITY_ALERT_COOLDOWN_MINUTES
 */
export function alertConfigFromEnv(
  env: Record<string, string | undefined> = {},
): SecurityAlertConfig {
  const windowMs = positiveInt(env["SECURITY_ALERT_WINDOW_MINUTES"], 10) * 60_000;
  const cooldownMs = positiveInt(env["SECURITY_ALERT_COOLDOWN_MINUTES"], 30) * 60_000;
  return {
    media_denied: {
      threshold: positiveInt(
        env["SECURITY_ALERT_MEDIA_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.media_denied.threshold,
      ),
      windowMs,
      cooldownMs,
    },
    realtime_subscription_denied: {
      threshold: positiveInt(
        env["SECURITY_ALERT_REALTIME_SUB_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.realtime_subscription_denied.threshold,
      ),
      windowMs,
      cooldownMs,
    },
    realtime_payload_dropped: {
      threshold: positiveInt(
        env["SECURITY_ALERT_REALTIME_PAYLOAD_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.realtime_payload_dropped.threshold,
      ),
      windowMs,
      cooldownMs,
    },
  };
}

export type AlertBucketKind = keyof SecurityAlertConfig;

export type SecurityAlert = {
  kind: AlertBucketKind;
  reason: string;
  /** Denials counted inside the window at the moment of firing. */
  count: number;
  threshold: number;
  windowMs: number;
  firstSeen: string;
  lastSeen: string;
};

/**
 * In-memory sliding window per (kind, reason) bucket. Instance-local by design:
 * the audit log is the durable record, this only decides when to shout.
 */
export class SecurityAlertTracker {
  private hits = new Map<string, number[]>();
  private lastAlertAt = new Map<string, number>();

  constructor(private config: SecurityAlertConfig = DEFAULT_ALERT_CONFIG) {}

  setConfig(config: SecurityAlertConfig) {
    this.config = config;
  }

  reset() {
    this.hits.clear();
    this.lastAlertAt.clear();
  }

  /** Records one denial; returns an alert when the bucket just crossed. */
  record(kind: AlertBucketKind, reason: string, now = Date.now()): SecurityAlert | null {
    const rule = this.config[kind];
    const key = `${kind}:${reason}`;
    const cutoff = now - rule.windowMs;
    const times = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    times.push(now);
    this.hits.set(key, times);

    if (times.length < rule.threshold) return null;
    const last = this.lastAlertAt.get(key);
    if (last !== undefined && now - last < rule.cooldownMs) return null;
    this.lastAlertAt.set(key, now);

    return {
      kind,
      reason,
      count: times.length,
      threshold: rule.threshold,
      windowMs: rule.windowMs,
      firstSeen: new Date(times[0]!).toISOString(),
      lastSeen: new Date(now).toISOString(),
    };
  }
}

/* ------------------------------------------------------------------ *
 * Anomaly detection (rolling baseline / z-score)
 *
 * The fixed threshold only catches volume above an absolute line. A quiet
 * bucket that suddenly triples is just as interesting, so every denial is also
 * counted into fixed-width intervals; when the interval in progress stands far
 * above the mean of the previous completed intervals (z-score over their
 * standard deviation) an anomaly is raised. Pure and instance-local, exactly
 * like the threshold tracker.
 * ------------------------------------------------------------------ */

export type AnomalyRule = {
  /** Width of one counting interval. */
  intervalMs: number;
  /** Completed intervals kept as the baseline. */
  baselineIntervals: number;
  /** Minimum completed intervals before any anomaly can fire. */
  minBaselineIntervals: number;
  /** Standard deviations above the baseline mean required to fire. */
  zThreshold: number;
  /** Absolute floor so 1 -> 3 denials in an idle system stays quiet. */
  minCount: number;
  cooldownMs: number;
};

export const DEFAULT_ANOMALY_RULE: AnomalyRule = {
  intervalMs: 5 * 60_000,
  baselineIntervals: 12,
  minBaselineIntervals: 3,
  zThreshold: 3,
  minCount: 5,
  cooldownMs: 30 * 60_000,
};

/**
 * Env overrides: SECURITY_ANOMALY_INTERVAL_MINUTES, SECURITY_ANOMALY_Z,
 * SECURITY_ANOMALY_MIN_COUNT, SECURITY_ANOMALY_BASELINE_INTERVALS.
 */
export function anomalyRuleFromEnv(
  env: Record<string, string | undefined> = {},
): AnomalyRule {
  const z = Number(env["SECURITY_ANOMALY_Z"]);
  return {
    ...DEFAULT_ANOMALY_RULE,
    intervalMs:
      positiveInt(
        env["SECURITY_ANOMALY_INTERVAL_MINUTES"],
        DEFAULT_ANOMALY_RULE.intervalMs / 60_000,
      ) * 60_000,
    baselineIntervals: positiveInt(
      env["SECURITY_ANOMALY_BASELINE_INTERVALS"],
      DEFAULT_ANOMALY_RULE.baselineIntervals,
    ),
    zThreshold: Number.isFinite(z) && z > 0 ? z : DEFAULT_ANOMALY_RULE.zThreshold,
    minCount: positiveInt(env["SECURITY_ANOMALY_MIN_COUNT"], DEFAULT_ANOMALY_RULE.minCount),
  };
}

export type SecurityAnomaly = {
  kind: AlertBucketKind;
  reason: string;
  /** Denials in the interval that tripped the detector. */
  count: number;
  baselineMean: number;
  baselineStdDev: number;
  zScore: number;
  zThreshold: number;
  intervalMinutes: number;
  baselineIntervals: number;
  observedAt: string;
};

type BucketState = {
  /** Interval index -> denial count, oldest pruned. */
  counts: Map<number, number>;
  lastAnomalyAt?: number;
};

export class SecurityAnomalyDetector {
  private buckets = new Map<string, BucketState>();

  constructor(private rule: AnomalyRule = DEFAULT_ANOMALY_RULE) {}

  setRule(rule: AnomalyRule) {
    this.rule = rule;
  }

  reset() {
    this.buckets.clear();
  }

  /** Records one denial; returns an anomaly when the live interval spikes. */
  record(kind: AlertBucketKind, reason: string, now = Date.now()): SecurityAnomaly | null {
    const { intervalMs, baselineIntervals, minBaselineIntervals, zThreshold, minCount, cooldownMs } =
      this.rule;
    const key = `${kind}:${reason}`;
    const state = this.buckets.get(key) ?? { counts: new Map<number, number>() };
    this.buckets.set(key, state);

    const slot = Math.floor(now / intervalMs);
    state.counts.set(slot, (state.counts.get(slot) ?? 0) + 1);
    // Keep the live interval plus the baseline window.
    for (const s of [...state.counts.keys()]) {
      if (s < slot - baselineIntervals) state.counts.delete(s);
    }

    const count = state.counts.get(slot)!;
    if (count < minCount) return null;

    const baseline: number[] = [];
    let seen = 0;
    for (let s = slot - baselineIntervals; s < slot; s += 1) {
      const value = state.counts.get(s);
      if (value !== undefined) seen += 1;
      baseline.push(value ?? 0);
    }
    // Only trust a baseline built from intervals we actually observed; a brand
    // new bucket has no history to be abnormal against.
    if (seen < minBaselineIntervals) return null;
    const observed = baseline.length;

    const mean = baseline.reduce((a, b) => a + b, 0) / observed;
    const variance = baseline.reduce((a, b) => a + (b - mean) ** 2, 0) / observed;
    const stdDev = Math.sqrt(variance);
    // A flat baseline has no spread; fall back to a Poisson-ish sqrt(mean) + 1.
    const spread = stdDev > 0 ? stdDev : Math.sqrt(Math.max(mean, 1));
    const zScore = (count - mean) / spread;
    if (zScore < zThreshold) return null;

    if (state.lastAnomalyAt !== undefined && now - state.lastAnomalyAt < cooldownMs) return null;
    state.lastAnomalyAt = now;

    return {
      kind,
      reason,
      count,
      baselineMean: Number(mean.toFixed(3)),
      baselineStdDev: Number(stdDev.toFixed(3)),
      zScore: Number(zScore.toFixed(3)),
      zThreshold,
      intervalMinutes: Math.round(intervalMs / 60_000),
      baselineIntervals: seen,
      observedAt: new Date(now).toISOString(),
    };
  }
}
