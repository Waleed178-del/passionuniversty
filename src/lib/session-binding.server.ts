/**
 * Server-only side of session binding: hashing, persistence, and audit writes.
 * Uses Web Crypto only (`crypto.subtle`) because the runtime is a Cloudflare
 * Worker, not Node.
 */
import { ErrorCode, fail } from "@/lib/server-errors";
import {
  clientIpFrom,
  driftDecision,
  ipPrefixOf,
  tierForRoles,
  userAgentFrom,
  STEP_UP_REQUIRED,
  type SessionTier,
} from "@/lib/session-binding";

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface RequestFingerprint {
  tokenHash: string;
  uaHash: string;
  ipPrefix: string;
}

/** Derives the fingerprint of the incoming request. */
export async function fingerprintRequest(
  headers: Headers,
  token: string,
): Promise<RequestFingerprint> {
  const [tokenHash, uaHash] = await Promise.all([
    sha256Hex(token),
    sha256Hex(userAgentFrom(headers)),
  ]);
  return { tokenHash, uaHash, ipPrefix: ipPrefixOf(clientIpFrom(headers)) };
}

async function tierOf(userId: string): Promise<SessionTier> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("user_roles").select("role").eq("user_id", userId);
  return tierForRoles((data ?? []).map((r: { role: string }) => r.role));
}

async function logAnomaly(
  userId: string,
  action: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("audit_log").insert({
    actor_id: userId,
    action,
    entity: "session_fingerprints",
    entity_id: null,
    metadata: metadata as never,
  });
}

/**
 * Registers the fingerprint on first sight and verifies it afterwards.
 * Throws a mapped `ErrorCode` (never raw detail) when the session is not
 * trustworthy for the caller's privilege tier.
 */
export async function assertBoundSession(
  userId: string,
  fingerprint: RequestFingerprint,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: stored, error } = await supabaseAdmin
    .from("session_fingerprints")
    .select("id, ua_hash, ip_prefix, status")
    .eq("token_hash", fingerprint.tokenHash)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);

  if (!stored) {
    const { error: insertError } = await supabaseAdmin.from("session_fingerprints").insert({
      user_id: userId,
      token_hash: fingerprint.tokenHash,
      ua_hash: fingerprint.uaHash,
      ip_prefix: fingerprint.ipPrefix,
      status: "active",
    });
    // A concurrent request may have registered the same session first; that is
    // not an anomaly, so only a real failure is surfaced.
    if (insertError && insertError.code !== "23505") fail(ErrorCode.INTERNAL, insertError);
    return;
  }

  const decision = driftDecision(stored, fingerprint, await tierOf(userId));

  if (decision.outcome === "revoke") {
    await supabaseAdmin
      .from("session_fingerprints")
      .update({ status: "revoked" })
      .eq("id", stored.id);
    await logAnomaly(userId, "session.revoked", { reason: decision.reason });
    throw new Error(ErrorCode.UNAUTHORIZED);
  }

  if (decision.outcome === "step_up") {
    if (stored.status !== "step_up_required") {
      await supabaseAdmin
        .from("session_fingerprints")
        .update({ status: "step_up_required" })
        .eq("id", stored.id);
      await logAnomaly(userId, "session.step_up_required", { reason: decision.reason });
    }
    throw new Error(STEP_UP_REQUIRED);
  }

  await supabaseAdmin
    .from("session_fingerprints")
    .update({
      last_seen_at: new Date().toISOString(),
      ...(decision.refreshIp ? { ip_prefix: fingerprint.ipPrefix } : {}),
    })
    .eq("id", stored.id);
}

/**
 * Re-binds a session to its current network after the user proved possession of
 * their TOTP factor (Supabase raised the session to AAL2).
 */
export async function rebindSession(
  userId: string,
  fingerprint: RequestFingerprint,
  aal: string,
): Promise<{ ok: true }> {
  if (aal !== "aal2") throw new Error(ErrorCode.FORBIDDEN);

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: stored, error } = await supabaseAdmin
    .from("session_fingerprints")
    .select("id, ua_hash, status")
    .eq("token_hash", fingerprint.tokenHash)
    .maybeSingle();
  if (error) fail(ErrorCode.INTERNAL, error);
  if (!stored || stored.status === "revoked") throw new Error(ErrorCode.UNAUTHORIZED);
  // A different browser cannot buy its way back in with a TOTP code.
  if (stored.ua_hash !== fingerprint.uaHash) throw new Error(ErrorCode.UNAUTHORIZED);

  const { error: updateError } = await supabaseAdmin
    .from("session_fingerprints")
    .update({
      ip_prefix: fingerprint.ipPrefix,
      status: "active",
      last_seen_at: new Date().toISOString(),
    })
    .eq("id", stored.id);
  if (updateError) fail(ErrorCode.INTERNAL, updateError);

  await logAnomaly(userId, "session.step_up_verified", { ip_prefix: fingerprint.ipPrefix });
  return { ok: true };
}
