/**
 * Stable, client-safe error codes. Server functions log the real cause and
 * throw one of these instead, so gateway bodies and Postgres messages never
 * reach the browser.
 */
export const ErrorCode = {
  UNAUTHORIZED: "unauthorized",
  FORBIDDEN: "forbidden",
  NOT_FOUND: "not_found",
  INVALID_INPUT: "invalid_input",
  RATE_LIMITED: "rate_limited",
  CREDITS_EXHAUSTED: "credits_exhausted",
  UPSTREAM_FAILED: "upstream_failed",
  INTERNAL: "internal_error",
} as const;

export type ErrorCodeValue = (typeof ErrorCode)[keyof typeof ErrorCode];

/** Throws a client-safe error while logging the full detail server-side. */
export function fail(code: ErrorCodeValue, detail?: unknown): never {
  if (detail !== undefined) {
    console.error(`[${code}]`, detail instanceof Error ? (detail.stack ?? detail.message) : detail);
  }
  throw new Error(code);
}
