/**
 * Log redaction.
 *
 * Without this the observability layer would undo the national-ID work: one
 * thrown error carrying a request body writes the identifier we just encrypted
 * straight into `app_events`. Applied recursively to every value before
 * serialisation.
 */

/** Field names whose value is never logged, matched case-insensitively. */
export const REDACT_KEYS = [
  "national_id",
  "nationalid",
  "national_id_enc",
  "national_id_hash",
  "applicant_national_id",
  "password",
  "new_password",
  "token",
  "access_token",
  "refresh_token",
  "authorization",
  "apikey",
  "api_key",
  "secret",
  "otp",
  "recovery_code",
  "card_number",
];

const REDACTED = "[redacted]";

/** Bare digit runs of identifier length: a tripwire for IDs logged as strings. */
const DIGIT_TRIPWIRE = /\b\d{9,20}\b/g;

function isRedactedKey(key: string): boolean {
  const k = key.toLowerCase().replace(/[^a-z0-9_]/g, "");
  return REDACT_KEYS.some((candidate) => k === candidate || k.endsWith(candidate));
}

export function redactString(value: string): string {
  return value.replace(DIGIT_TRIPWIRE, REDACTED);
}

/** Recursively strips sensitive values. Cycles collapse to `[circular]`. */
export function redact(value: unknown, seen: Set<object> = new Set(), depth = 0): unknown {
  if (depth > 8) return "[depth]";
  if (typeof value === "string") return redactString(value);
  if (value == null || typeof value !== "object") return value;
  if (seen.has(value as object)) return "[circular]";
  seen.add(value as object);

  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redact(v, seen, depth + 1));

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
      stack: value.stack ? redactString(value.stack) : undefined,
    };
  }

  const out: Record<string, unknown> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    out[key] = isRedactedKey(key) ? REDACTED : redact(raw, seen, depth + 1);
  }
  return out;
}
