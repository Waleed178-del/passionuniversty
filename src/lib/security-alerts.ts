/**
 * Threshold and anomaly evaluation for denied security checks.
 *
 * This module is pure math over an already-counted series, and that shape is
 * the whole point of Phase 3.4. The previous version counted denials in
 * per-instance `Map`s: on a serverless runtime every isolate has its own
 * memory, so an attack spread over N warm workers was divided by N and a
 * threshold of 10 could sit unfired forever while the audit log filled up.
 *
 * Counting now happens durably (`metric()` -> `app_metric_increments` ->
 * `app_metrics`) and the `security_denial_watch` ops job feeds the rolled-up
 * series through the functions below. De-duplication of repeat alerts is owned
 * by `alert_state` in the ops engine, not by an in-process cooldown clock.
 */

/** The denial buckets we alert on. Keys match `SECURITY_EVENT_ACTIONS`. */
export type SecurityDenialKind =
  | "media_denied"
  | "realtime_subscription_denied"
  | "realtime_payload_dropped"
  /** Server-side only: a refused attempt to read a full national identifier. */
  | "national_id_read_denied";

export type SecurityAlertRule = {
  /** Denials of this kind within `windowMs` needed to fire. */
  threshold: number;
  windowMs: number;
};

export type SecurityAlertConfig = Record<SecurityDenialKind, SecurityAlertRule>;

export const DEFAULT_ALERT_CONFIG: SecurityAlertConfig = {
  media_denied: { threshold: 10, windowMs: 10 * 60_000 },
  realtime_subscription_denied: { threshold: 5, windowMs: 10 * 60_000 },
  realtime_payload_dropped: { threshold: 20, windowMs: 10 * 60_000 },
  // Deliberately low: nobody without the permission has a legitimate reason to
  // try even once, so a handful of attempts is already worth an operator email.
  national_id_read_denied: { threshold: 3, windowMs: 10 * 60_000 },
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
 *   SECURITY_ALERT_REALTIME_PAYLOAD_THRESHOLD, SECURITY_ALERT_WINDOW_MINUTES
 */
export function alertConfigFromEnv(
  env: Record<string, string | undefined> = {},
): SecurityAlertConfig {
  const windowMs = positiveInt(env["SECURITY_ALERT_WINDOW_MINUTES"], 10) * 60_000;
  return {
    media_denied: {
      threshold: positiveInt(
        env["SECURITY_ALERT_MEDIA_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.media_denied.threshold,
      ),
      windowMs,
    },
    realtime_subscription_denied: {
      threshold: positiveInt(
        env["SECURITY_ALERT_REALTIME_SUB_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.realtime_subscription_denied.threshold,
      ),
      windowMs,
    },
    realtime_payload_dropped: {
      threshold: positiveInt(
        env["SECURITY_ALERT_REALTIME_PAYLOAD_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.realtime_payload_dropped.threshold,
      ),
      windowMs,
    },
    national_id_read_denied: {
      threshold: positiveInt(
        env["SECURITY_ALERT_NATIONAL_ID_THRESHOLD"],
        DEFAULT_ALERT_CONFIG.national_id_read_denied.threshold,
      ),
      windowMs,
    },
  };

}

/** Back-compat alias for the old name. */
export type AlertBucketKind = SecurityDenialKind;

export type SecurityAlert = {
  kind: SecurityDenialKind;
  reason: string;
  /** Denials counted inside the window. */
  count: number;
  threshold: number;
  windowMinutes: number;
};

/**
 * Fires when the denial count inside the window reaches the absolute
 * threshold. `counts` is the rolled-up series for one (kind, reason) bucket.
 */
export function evaluateThreshold(
  kind: SecurityDenialKind,
  reason: string,
  counts: number[],
  rule: SecurityAlertRule,
): SecurityAlert | null {
  const count = counts.reduce((a, b) => a + b, 0);
  if (count < rule.threshold) return null;
  return {
    kind,
    reason,
    count,
    threshold: rule.threshold,
    windowMinutes: Math.round(rule.windowMs / 60_000),
  };
}

/* ------------------------------------------------------------------ *
 * Anomaly detection (rolling baseline / z-score)
 *
 * The fixed threshold only catches volume above an absolute line. A quiet
 * bucket that suddenly triples is just as interesting, so denials are also
 * counted into fixed-width intervals; when the newest completed interval stands
 * far above the mean of the previous ones an anomaly is raised.
 * ------------------------------------------------------------------ */

export type AnomalyRule = {
  /** Width of one counting interval. */
  intervalMs: number;
  /** Completed intervals kept as the baseline. */
  baselineIntervals: number;
  /** Minimum non-empty baseline intervals before any anomaly can fire. */
  minBaselineIntervals: number;
  /** Standard deviations above the baseline mean required to fire. */
  zThreshold: number;
  /** Absolute floor so 1 -> 3 denials in an idle system stays quiet. */
  minCount: number;
};

export const DEFAULT_ANOMALY_RULE: AnomalyRule = {
  intervalMs: 5 * 60_000,
  baselineIntervals: 12,
  minBaselineIntervals: 3,
  zThreshold: 3,
  minCount: 5,
};

/**
 * Env overrides: SECURITY_ANOMALY_INTERVAL_MINUTES, SECURITY_ANOMALY_Z,
 * SECURITY_ANOMALY_MIN_COUNT, SECURITY_ANOMALY_BASELINE_INTERVALS.
 */
export function anomalyRuleFromEnv(env: Record<string, string | undefined> = {}): AnomalyRule {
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
  kind: SecurityDenialKind;
  reason: string;
  /** Denials in the interval that tripped the detector. */
  count: number;
  baselineMean: number;
  baselineStdDev: number;
  zScore: number;
  zThreshold: number;
  intervalMinutes: number;
  baselineIntervals: number;
};

/**
 * Compares the live interval against its own baseline. `baseline` is ordered
 * oldest-first and MUST contain an entry per interval — including explicit
 * zeros for quiet intervals, otherwise a burst after silence looks normal.
 * `observedIntervals` counts the intervals actually covered by data.
 */
export function evaluateAnomaly(
  kind: SecurityDenialKind,
  reason: string,
  count: number,
  baseline: number[],
  rule: AnomalyRule,
  observedIntervals = baseline.length,
): SecurityAnomaly | null {
  if (count < rule.minCount) return null;
  // A brand new bucket has no history to be abnormal against.
  if (observedIntervals < rule.minBaselineIntervals || baseline.length === 0) return null;

  const mean = baseline.reduce((a, b) => a + b, 0) / baseline.length;
  const variance = baseline.reduce((a, b) => a + (b - mean) ** 2, 0) / baseline.length;
  const stdDev = Math.sqrt(variance);
  // A flat baseline has no spread; fall back to a Poisson-ish sqrt(mean) + 1.
  const spread = stdDev > 0 ? stdDev : Math.sqrt(Math.max(mean, 1));
  const zScore = (count - mean) / spread;
  if (zScore < rule.zThreshold) return null;

  return {
    kind,
    reason,
    count,
    baselineMean: Number(mean.toFixed(3)),
    baselineStdDev: Number(stdDev.toFixed(3)),
    zScore: Number(zScore.toFixed(3)),
    zThreshold: rule.zThreshold,
    intervalMinutes: Math.round(rule.intervalMs / 60_000),
    baselineIntervals: observedIntervals,
  };
}
