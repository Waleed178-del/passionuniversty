/**
 * National ID protection — server-only crypto (Phase 1).
 *
 * Key custody decision: application-layer AEAD (option B in the plan).
 * `NATIONAL_ID_ENC_KEY` and `NATIONAL_ID_HMAC_KEY` are project secrets read
 * inside functions — never a database GUC, which any connecting role could read
 * with `current_setting` and which travels inside a dump.
 *
 * Ciphertext is AES-256-GCM and is BOUND TO ITS ROW through the additional
 * authenticated data (the owning row's id), so a ciphertext copied from one row
 * to another fails to decrypt instead of silently impersonating an identity.
 *
 * What this does NOT defend against, stated plainly: anyone holding the service
 * role key, a compromised application server, or a Postgres superuser. Those are
 * mitigated only by the decrypt audit trail below.
 */
import {
  NATIONAL_ID_NORMALIZER_VERSION,
  isPlausibleNationalId,
  lastFour,
  normalizeNationalIdV1,
} from "@/lib/national-id";
import { ErrorCode, fail } from "@/lib/server-errors";

/**
 * Rotation (plan §1.9). The encryption key is versioned: v1 lives in
 * `NATIONAL_ID_ENC_KEY`, every later version in `NATIONAL_ID_ENC_KEY_V<n>`.
 * `NATIONAL_ID_KEY_VERSION` selects the version NEW writes use, while decryption
 * still accepts any version whose key is present — so rotation is
 * add-key → flip-version → re-encrypt in the background → retire the old key,
 * with no window in which existing rows cannot be read.
 *
 * The HMAC key is deliberately NOT versioned here: rotating it invalidates
 * `*_national_id_hash` and its unique index, which is a planned outage with an
 * index rebuild, not a background job.
 */
export function currentKeyVersion(): number {
  const raw = Number(process.env["NATIONAL_ID_KEY_VERSION"] ?? 1);
  return Number.isInteger(raw) && raw >= 1 ? raw : 1;
}

/** Kept for callers that only ever seal with the active version. */
export const NATIONAL_ID_KEY_VERSION = 1;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function keyMaterial(name: string): string {
  const raw = process.env[name];
  if (!raw || raw.length < 16) fail(ErrorCode.INTERNAL, `${name} is not configured`);
  return raw;
}

function encKeyName(version: number): string {
  return version <= 1 ? "NATIONAL_ID_ENC_KEY" : `NATIONAL_ID_ENC_KEY_V${version}`;
}

/** Separate keys, never derived from one another by truncation. */
async function aesKey(version: number = currentKeyVersion()): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(keyMaterial(encKeyName(version))),
  );
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function hmacKey(): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "raw",
    encoder.encode(keyMaterial("NATIONAL_ID_HMAC_KEY")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

function fromBase64(value: string): Uint8Array<ArrayBuffer> {
  const s = atob(value);
  const out = new Uint8Array(new ArrayBuffer(s.length));
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

/** Keyed fingerprint over the canonical form. Used ONLY for duplicate detection. */
export async function hashNationalId(rawValue: string): Promise<string> {
  const normalized = normalizeNationalIdV1(rawValue);
  if (!isPlausibleNationalId(normalized)) fail(ErrorCode.INVALID_INPUT, "national id shape");
  const signature = await crypto.subtle.sign(
    "HMAC",
    await hmacKey(),
    encoder.encode(`v${NATIONAL_ID_NORMALIZER_VERSION}:${normalized}`),
  );
  return toBase64(new Uint8Array(signature));
}

export interface SealedNationalId {
  enc: string;
  hash: string;
  last4: string;
  keyver: number;
  normalized: string;
}

/**
 * Encrypts one identifier for storage. `aad` binds the ciphertext to the row it
 * belongs to (student id, application id, …).
 */
export async function sealNationalId(rawValue: string, aad: string): Promise<SealedNationalId> {
  const normalized = normalizeNationalIdV1(rawValue);
  if (!isPlausibleNationalId(normalized)) fail(ErrorCode.INVALID_INPUT, "national id shape");
  const keyver = currentKeyVersion();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(aad) },
    await aesKey(keyver),
    encoder.encode(normalized),
  );
  return {
    enc: `v${keyver}.${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`,
    hash: await hashNationalId(normalized),
    last4: lastFour(normalized),
    keyver,
    normalized,
  };
}

/** Version tag carried by a stored ciphertext, so a rotation job can select rows. */
export function sealedKeyVersion(sealed: string): number {
  const tag = sealed.split(".")[0] ?? "";
  const parsed = Number(tag.replace(/^v/, ""));
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 0;
}

/** Reverses `sealNationalId`. Callers must go through `revealNationalId`. */
export async function openNationalId(sealed: string, aad: string): Promise<string> {
  const [version, ivPart, cipherPart] = sealed.split(".");
  const keyver = Number((version ?? "").replace(/^v/, ""));
  if (!Number.isInteger(keyver) || keyver < 1 || !ivPart || !cipherPart) {
    fail(ErrorCode.INTERNAL, "unsupported national id key version");
  }
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(ivPart), additionalData: encoder.encode(aad) },
      // Decrypt with the version the ciphertext was written under, not the
      // active one: mid-rotation both exist and neither may become unreadable.
      await aesKey(keyver),
      fromBase64(cipherPart),
    );
    return decoder.decode(plain);
  } catch (error) {
    // A failure here means the ciphertext was moved between rows or the key changed.
    fail(ErrorCode.INTERNAL, error);
  }
}

/**
 * Re-encrypts one ciphertext under the active key version, preserving the
 * normalised value (so the HMAC and last4 are unchanged and the unique index
 * stays valid). Returns null when the row is already current.
 */
export async function resealNationalId(
  sealed: string,
  aad: string,
): Promise<{ enc: string; keyver: number } | null> {
  const target = currentKeyVersion();
  if (sealedKeyVersion(sealed) === target) return null;
  const normalized = await openNationalId(sealed, aad);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(aad) },
    await aesKey(target),
    encoder.encode(normalized),
  );
  return {
    enc: `v${target}.${toBase64(iv)}.${toBase64(new Uint8Array(cipher))}`,
    keyver: target,
  };
}

export type NationalIdSubjectKind = "student" | "admission" | "instructor_application";

export interface RevealRequest {
  actorId: string;
  subjectKind: NationalIdSubjectKind;
  subjectId: string;
  purpose: string;
  correlationId?: string | null;
  sealed: string | null;
  /**
   * System paths that carry an identifier between rows on nobody's behalf
   * (provisioning, key rotation). They still write an access-log row; they just
   * do not need a human to hold `national_id.read_full`.
   */
  system?: boolean;
  /**
   * The auth user the record belongs to. A subject reading their own identifier
   * is a separate rule from officer access (plan §1.5) — still logged, but not
   * gated on the officer permission.
   */
  ownerUserId?: string | null;
}

/** More than this many subjects in one call raises an alert instead of silently succeeding. */
export const BULK_REVEAL_THRESHOLD = 5;

/** The permission that gates every full-identifier read (plan §1.5). */
export const NATIONAL_ID_READ_PERMISSION = {
  resource: "national_id",
  action: "read_full",
} as const;

/**
 * Answers "may this actor read a full identifier?" from `roles_permissions`
 * rather than a role list hardcoded in a handful of modules. Granting or
 * revoking the capability is then an administration action with an audit trail,
 * and it cannot drift between the screens that use it.
 */
export async function canReadFullNationalId(actorId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("has_permission", {
    _user_id: actorId,
    _resource: NATIONAL_ID_READ_PERMISSION.resource,
    _action: NATIONAL_ID_READ_PERMISSION.action,
  });
  if (error) fail(ErrorCode.INTERNAL, error);
  return data === true;
}

/**
 * The only sanctioned way to obtain a full identifier. The permission is checked
 * here rather than in each caller, and every call — allowed or refused — leaves a
 * durable record, so "who read whose ID and why" is answerable.
 */
export async function revealNationalId(req: RevealRequest): Promise<string | null> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const isOwner = !!req.ownerUserId && req.ownerUserId === req.actorId;
  if (!req.system && !isOwner && !(await canReadFullNationalId(req.actorId))) {
    const { recordNationalIdDenial } = await import("@/lib/security-events.server");
    await recordNationalIdDenial({
      actorId: req.actorId,
      subjectKind: req.subjectKind,
      subjectId: req.subjectId,
      purpose: req.purpose,
      reason: "missing_permission",
      correlationId: req.correlationId ?? null,
    });
    fail(ErrorCode.FORBIDDEN, "national_id.read_full", req.correlationId ?? null);
  }
  await supabaseAdmin.from("national_id_access_log").insert({
    actor_id: req.actorId,
    subject_kind: req.subjectKind,
    subject_id: req.subjectId,
    purpose: req.purpose,
    subject_count: 1,
    correlation_id: req.correlationId ?? null,
  });
  await noteRevealBurst(req.actorId, req.purpose, req.correlationId ?? null);
  if (!req.sealed) return null;
  return openNationalId(req.sealed, req.subjectId);
}

/** Window the burst tripwire looks back over. */
export const REVEAL_BURST_WINDOW_MS = 10 * 60_000;

/**
 * The bulk tripwire that does not depend on a caller remembering it exists.
 *
 * `recordBulkReveal` covers paths that KNOW they are bulk (an export, a print
 * run). A loop that reveals one row at a time is exactly the shape that slips
 * past such a declaration, so single reveals are also counted: more than
 * `BULK_REVEAL_THRESHOLD` reveals by one actor inside the window raises the same
 * operator alert. `raiseAlert` carries the cooldown, so a genuine long run of
 * lookups pages once, not once per row.
 */
async function noteRevealBurst(
  actorId: string,
  purpose: string,
  correlationId: string | null,
): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - REVEAL_BURST_WINDOW_MS).toISOString();
  const { count } = await supabaseAdmin
    .from("national_id_access_log")
    .select("id", { count: "exact", head: true })
    .eq("actor_id", actorId)
    .gte("created_at", since);
  if ((count ?? 0) <= BULK_REVEAL_THRESHOLD) return;
  const { raiseAlert } = await import("@/lib/ops-jobs.server");
  await raiseAlert(
    "national_id.bulk_reveal",
    `${actorId} revealed ${count} identifiers in ${REVEAL_BURST_WINDOW_MS / 60_000} minutes (latest purpose "${purpose}"${correlationId ? `, correlation ${correlationId}` : ""}).`,
    count ?? 0,
  );
}


/**
 * Records a bulk reveal (export, print run) as one row with its subject count.
 * Above `BULK_REVEAL_THRESHOLD` it also raises an operator alert: a hundred
 * identifiers leaving in one export is the event nobody should have to go
 * looking for in a log.
 */
export async function recordBulkReveal(input: {
  actorId: string;
  subjectKind: NationalIdSubjectKind;
  purpose: string;
  subjectCount: number;
  correlationId?: string | null;
}): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("national_id_access_log").insert({
    actor_id: input.actorId,
    subject_kind: input.subjectKind,
    subject_id: null,
    purpose: input.purpose,
    subject_count: input.subjectCount,
    correlation_id: input.correlationId ?? null,
  });
  if (input.subjectCount > BULK_REVEAL_THRESHOLD) {
    const { raiseAlert } = await import("@/lib/ops-jobs.server");
    await raiseAlert(
      "national_id.bulk_reveal",
      `${input.actorId} revealed ${input.subjectCount} ${input.subjectKind} identifiers for "${input.purpose}".`,
      input.subjectCount,
    );
  }
}

/* ------------------------------------------------------- lookup (plan §1.6) */

/**
 * What kind of identifier lookup a staff query can support once the column is
 * encrypted (plan §1.6):
 *
 *  - `exact`  — the query normalises to a full identifier: HMAC it and hit the
 *               unique hash index. One index probe, no decryption.
 *  - `last4`  — four digits: filter on the stored `last4` column, then the
 *               operator narrows by name. Deliberately a *shortlist*, not an
 *               answer.
 *  - `none`   — anything else. Substring search over identifiers is NOT
 *               supported and is not a bug: an n-gram blind index would leak
 *               more than the plaintext this phase removed.
 */
export type NationalIdLookupMode = "exact" | "last4" | "none";

export interface NationalIdLookup {
  mode: Exclude<NationalIdLookupMode, "none">;
  /** HMAC of the normalised identifier — only set for `exact`. */
  hash?: string;
  /** Trailing four characters — only set for `last4`. */
  last4?: string;
}

/**
 * Classifies a search term without touching the database. Pure, so the search
 * layer can decide whether an identifier probe is even worth attempting before
 * it spends a permission check on it.
 */
export function classifyNationalIdQuery(rawQuery: string): NationalIdLookupMode {
  const normalized = normalizeNationalIdV1(rawQuery);
  if (isPlausibleNationalId(normalized)) return "exact";
  if (/^[0-9]{4}$/.test(normalized)) return "last4";
  return "none";
}

/**
 * Turns a search term into the filter the caller may use, or null when the
 * caller is not entitled to identifier lookup.
 *
 * Lookup is gated on the same permission as a full read, because "does this
 * identifier exist in your student body" is itself an identifier disclosure —
 * an attacker with a candidate list and an ungated exact-match endpoint has an
 * oracle. Refusals on an `exact` probe are audited; a four-digit query is
 * indistinguishable from a student-number fragment, so that one fails quiet
 * rather than filling the security board with noise.
 */
export async function resolveNationalIdLookup(input: {
  actorId: string;
  rawQuery: string;
  correlationId?: string | null;
}): Promise<NationalIdLookup | null> {
  const mode = classifyNationalIdQuery(input.rawQuery);
  if (mode === "none") return null;

  if (!(await canReadFullNationalId(input.actorId))) {
    if (mode === "exact") {
      const { recordNationalIdDenial } = await import("@/lib/security-events.server");
      await recordNationalIdDenial({
        actorId: input.actorId,
        subjectKind: "student",
        subjectId: null,
        purpose: "search.exact",
        reason: "missing_permission",
        correlationId: input.correlationId ?? null,
      });
    }
    return null;
  }

  const normalized = normalizeNationalIdV1(input.rawQuery);
  if (mode === "exact") return { mode, hash: await hashNationalId(normalized) };
  return { mode, last4: lastFour(normalized) };
}

/**
 * Records an identifier lookup. No plaintext leaves the database on this path,
 * so this is not a reveal — but "who searched for which identifier" is exactly
 * the trail that makes an ungated oracle detectable after the fact, so it is
 * logged with the same durability as a reveal.
 */
export async function recordNationalIdLookup(input: {
  actorId: string;
  mode: Exclude<NationalIdLookupMode, "none">;
  matches: number;
  correlationId?: string | null;
}): Promise<void> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("national_id_access_log").insert({
    actor_id: input.actorId,
    subject_kind: "student",
    subject_id: null,
    purpose: `search.${input.mode}`,
    subject_count: input.matches,
    correlation_id: input.correlationId ?? null,
  });
}
