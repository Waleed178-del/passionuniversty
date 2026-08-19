/**
 * Browser-side reporters for denied permission checks. Fire-and-forget: a
 * reporting failure must never block or break the user's flow.
 */
import { reportSecurityEvent } from "@/lib/security-events.functions";
import type { MediaAction, MediaDenyReason } from "@/lib/media-access-guards";
import type { SubscriptionDenyReason } from "@/lib/realtime-guards";

export async function reportMediaDenied(input: {
  operation: MediaAction;
  bucket: string;
  path: string;
  reason: MediaDenyReason | string;
}) {
  try {
    await reportSecurityEvent({ data: { kind: "media_denied", ...input } });
  } catch {
    /* reporting is best-effort */
  }
}

export async function reportRealtimeDenied(
  kind: "realtime_subscription_denied" | "realtime_payload_dropped",
  input: { channel: string; table: string; reason: SubscriptionDenyReason | string },
) {
  try {
    await reportSecurityEvent({ data: { kind, ...input } });
  } catch {
    /* reporting is best-effort */
  }
}
