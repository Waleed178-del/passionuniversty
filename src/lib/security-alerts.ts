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
