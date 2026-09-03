/**
 * National ID — pure helpers shared by client and server.
 *
 * The normaliser is VERSIONED (`v1`). The keyed fingerprint stored in the
 * database is computed over its output, so changing it invalidates every stored
 * hash and requires a full re-hash migration. Add `normalizeNationalIdV2`
 * instead of editing this one.
 */

const ARABIC_INDIC_START = 0x0660; // ٠..٩
const EXTENDED_ARABIC_INDIC_START = 0x06f0; // ۰..۹

/** Direction marks and zero-width characters that survive copy/paste. */
const INVISIBLE = /[\u200b-\u200f\u061c\u2066-\u2069\ufeff]/g;

/** Converts Arabic-Indic and Extended Arabic-Indic digits to ASCII. */
export function toAsciiDigits(value: string): string {
  let out = "";
  for (const ch of value) {
    const code = ch.codePointAt(0)!;
    if (code >= ARABIC_INDIC_START && code <= ARABIC_INDIC_START + 9) {
      out += String(code - ARABIC_INDIC_START);
    } else if (code >= EXTENDED_ARABIC_INDIC_START && code <= EXTENDED_ARABIC_INDIC_START + 9) {
      out += String(code - EXTENDED_ARABIC_INDIC_START);
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Canonical form used for duplicate detection. Leading zeros are preserved and
 * the value is never truncated; only separators and invisible marks are removed.
 */
export function normalizeNationalIdV1(value: string): string {
  return toAsciiDigits(value)
    .replace(INVISIBLE, "")
    .replace(/[\s\-_./\\]+/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();
}

export const NATIONAL_ID_NORMALIZER_VERSION = 1;

/** Digits/characters accepted after normalisation. */
export const NATIONAL_ID_MIN_LENGTH = 6;
export const NATIONAL_ID_MAX_LENGTH = 20;

export function isPlausibleNationalId(normalized: string): boolean {
  return (
    normalized.length >= NATIONAL_ID_MIN_LENGTH && normalized.length <= NATIONAL_ID_MAX_LENGTH
  );
}

export function lastFour(normalized: string): string {
  return normalized.slice(-4);
}

/**
 * Display form for anyone without `national_id.read_full`. Rendered from the
 * stored `last4` column so a roster page never decrypts a single row.
 */
export function maskNationalId(last4: string | null | undefined): string {
  if (!last4) return "•••••";
  return `•••••${last4}`;
}
