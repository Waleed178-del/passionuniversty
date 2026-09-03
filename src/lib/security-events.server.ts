/**
 * Audit + metrics sink for denied permission checks.
 *
 * Denials are written to `audit_log` (durable, queryable by staff) as the
 * service role, and counted through `metric()` so the counts survive the worker
 * that observed them. Threshold and anomaly alerting is NOT done here: it runs
 * in the `security_denial_watch` ops job over the rolled-up `app_metrics`
 * series, because per-instance counting on a serverless runtime divides an
 * attack across warm isolates and quietly never reaches any threshold.
 *
 * The in-memory counters below remain only as a live "what is this worker seeing
 * right now" view for the security board; the audit rows are the source of truth.
 */
import { METRICS, metric } from "@/lib/log.server";
import type { SecurityEvent } from "@/lib/security-events.schemas";

export const SECURITY_EVENT_ACTIONS = {
  media_denied: "security.media.denied",
  realtime_subscription_denied: "security.realtime.subscription_denied",
  realtime_payload_dropped: "security.realtime.payload_dropped",
  national_id_read_denied: "security.national_id.read_denied",
} as const;

/**
 * Records a refused attempt to read a full national identifier.
 *
 * Server-side only — unlike the media/realtime events there is no client-side
 * reporting path, because the refusal is decided inside the crypto layer. It
 * shares the `security.denied` metric and the same `kind:reason` bucketing, so
 * the existing `security_denial_watch` job alerts on it with no extra wiring.
 */
export async function recordNationalIdDenial(input: {
  actorId: string | null;
  subjectKind: string;
  subjectId: string | null;
  purpose: string;
  reason: string;
  correlationId?: string | null;
}): Promise<void> {
  const action = SECURITY_EVENT_ACTIONS.national_id_read_denied;
  bump(`${action}:${input.reason}`);
  metric(METRICS.securityDenied, 1, `national_id_read_denied:${input.reason}`);
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_log").insert({
      actor_id: input.actorId,
      action,
      entity: "national_id",
      entity_id: input.subjectId,
      correlation_id: input.correlationId ?? null,
      metadata: {
        outcome: "denied",
        reason: input.reason,
        subject_kind: input.subjectKind,
        purpose: input.purpose,
      } as never,
    } as never);
  } catch {
    // Auditing must never turn a refusal into a crash; the counter still saw it.
  }
}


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

/** Per-instance live view. Alerting uses the durable series, not this. */
export function securityMetrics(): SecurityMetric[] {
  return [...counters.entries()]
    .map(([key, c]) => ({ key, ...c }))
    .sort((a, b) => b.count - a.count);
}

/** Test seam. */
export function resetSecurityMetrics() {
  counters.clear();
}

export async function recordSecurityEvent(
  event: SecurityEvent,
  actorId: string | null,
  request: SecurityRequestMeta = {},
): Promise<{ ok: true }> {
  const action = SECURITY_EVENT_ACTIONS[event.kind];
  bump(`${action}:${event.reason}`);
  // Bucketed by kind:reason so the watch job can evaluate each bucket on its
  // own rule without a metric name explosion.
  metric(METRICS.securityDenied, 1, `${event.kind}:${event.reason}`);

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
  } catch {
    // Never let auditing break the caller's flow; the counter still recorded it.
  }
  return { ok: true };
}
