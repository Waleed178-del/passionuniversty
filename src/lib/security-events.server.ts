/**
 * Audit + metrics sink for denied permission checks.
 *
 * Denials are written to `audit_log` (durable, queryable by staff) as the
 * service role, and counted in a per-instance metrics map so an operator can see
 * a spike without scanning the log. Counters are best-effort/in-memory: the
 * audit rows are the source of truth.
 */
import type { SecurityEvent } from "@/lib/security-events.schemas";
import {
  SecurityAlertTracker,
  SecurityAnomalyDetector,
  alertConfigFromEnv,
  anomalyRuleFromEnv,
  type SecurityAlert,
  type SecurityAnomaly,
} from "@/lib/security-alerts";

export const SECURITY_EVENT_ACTIONS = {
  media_denied: "security.media.denied",
  realtime_subscription_denied: "security.realtime.subscription_denied",
  realtime_payload_dropped: "security.realtime.payload_dropped",
} as const;

/** Audit action written when a denial bucket crosses its configured threshold. */
export const SECURITY_ALERT_ACTION = "security.alert.threshold_exceeded";

/** Audit action written when a bucket spikes far above its rolling baseline. */
export const SECURITY_ANOMALY_ACTION = "security.alert.anomaly_detected";

/** Request metadata captured alongside a denial, for the details drawer. */
export type SecurityRequestMeta = {
  ip?: string | null;
  userAgent?: string | null;
  referer?: string | null;
  requestId?: string | null;
};

type Counter = { count: number; firstSeen: string; lastSeen: string };

const counters = new Map<string, Counter>();

function bump(key: string) {
  const now = new Date().toISOString();
  const existing = counters.get(key);
  if (existing) {
    existing.count += 1;
    existing.lastSeen = now;
    return;
  }
  counters.set(key, { count: 1, firstSeen: now, lastSeen: now });
}

export type SecurityMetric = { key: string } & Counter;

export function securityMetrics(): SecurityMetric[] {
  return [...counters.entries()]
    .map(([key, c]) => ({ key, ...c }))
    .sort((a, b) => b.count - a.count);
}

/** Test seam. */
export function resetSecurityMetrics() {
  counters.clear();
  tracker.reset();
  detector.reset();
  configured = false;
}

const tracker = new SecurityAlertTracker();
const detector = new SecurityAnomalyDetector();
let configured = false;

function configure() {
  if (!configured) {
    const env = process.env as Record<string, string | undefined>;
    tracker.setConfig(alertConfigFromEnv(env));
    detector.setRule(anomalyRuleFromEnv(env));
    configured = true;
  }
}

function activeTracker() {
  configure();
  return tracker;
}

function activeDetector() {
  configure();
  return detector;
}

/**
 * Raises an operator alert: a durable audit row plus an in-app notification for
 * every super admin. Best-effort — alerting must never break the caller.
 */
async function raiseAlert(alert: SecurityAlert, admin: any) {
  const windowMinutes = Math.round(alert.windowMs / 60_000);
  const title = "Security threshold exceeded";
  const message = `${alert.count} ${SECURITY_EVENT_ACTIONS[alert.kind]} denials (${alert.reason}) in ${windowMinutes} min, threshold ${alert.threshold}.`;

  await admin.from("audit_log").insert({
    actor_id: null,
    action: SECURITY_ALERT_ACTION,
    entity: "security",
    entity_id: null,
    metadata: {
      outcome: "alert",
      kind: alert.kind,
      reason: alert.reason,
      count: alert.count,
      threshold: alert.threshold,
      windowMinutes,
      firstSeen: alert.firstSeen,
      lastSeen: alert.lastSeen,
    } as never,
  });

  const { data: admins } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("role", "super_admin");
  const rows = (admins ?? []).map((r: any) => ({
    user_id: r.user_id,
    source_system: "system",
    title,
    message,
    link: "/security-audit",
  }));
  if (rows.length > 0) await admin.from("notifications").insert(rows);
}

/**
 * Raises an anomaly alert: the live interval stands far above the bucket's own
 * rolling baseline, even if it never crossed the absolute threshold.
 */
async function raiseAnomaly(anomaly: SecurityAnomaly, admin: any) {
  const title = "Security anomaly detected";
  const message = `${anomaly.count} ${SECURITY_EVENT_ACTIONS[anomaly.kind]} denials (${anomaly.reason}) in ${anomaly.intervalMinutes} min — z=${anomaly.zScore} vs baseline mean ${anomaly.baselineMean}.`;

  await admin.from("audit_log").insert({
    actor_id: null,
    action: SECURITY_ANOMALY_ACTION,
    entity: "security",
    entity_id: null,
    metadata: {
      outcome: "alert",
      detector: "rolling_baseline_zscore",
      kind: anomaly.kind,
      reason: anomaly.reason,
      count: anomaly.count,
      baselineMean: anomaly.baselineMean,
      baselineStdDev: anomaly.baselineStdDev,
      zScore: anomaly.zScore,
      zThreshold: anomaly.zThreshold,
      intervalMinutes: anomaly.intervalMinutes,
      baselineIntervals: anomaly.baselineIntervals,
      observedAt: anomaly.observedAt,
    } as never,
  });

  const { data: admins } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("role", "super_admin");
  const rows = (admins ?? []).map((r: any) => ({
    user_id: r.user_id,
    source_system: "system",
    title,
    message,
    link: "/security-audit",
  }));
  if (rows.length > 0) await admin.from("notifications").insert(rows);
}

export async function recordSecurityEvent(
  event: SecurityEvent,
  actorId: string | null,
  request: SecurityRequestMeta = {},
): Promise<{ ok: true }> {
  const action = SECURITY_EVENT_ACTIONS[event.kind];
  bump(`${action}:${event.reason}`);
  const alert = activeTracker().record(event.kind, event.reason);
  const anomaly = activeDetector().record(event.kind, event.reason);

  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_log").insert({
      actor_id: actorId,
      action,
      entity: event.kind === "media_denied" ? "storage.objects" : "realtime",
      entity_id: null,
      metadata: {
        reason: event.reason,
        outcome: "denied",
        ...(event.kind === "media_denied"
          ? { operation: event.operation, bucket: event.bucket, path: event.path }
          : { table: event.table, channel: event.channel }),
        ...(event.rowIds && event.rowIds.length > 0 ? { rowIds: event.rowIds } : {}),
        ip: request.ip ?? null,
        userAgent: request.userAgent ?? null,
        referer: request.referer ?? null,
        requestId: request.requestId ?? null,
      } as never,
    });
    if (alert) await raiseAlert(alert, supabaseAdmin);
    if (anomaly) await raiseAnomaly(anomaly, supabaseAdmin);
  } catch {
    // Never let auditing break the caller's flow; the counter still recorded it.
  }
  return { ok: true };
}
