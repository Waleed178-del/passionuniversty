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

/** Separates the stable code from the correlation id inside a thrown message. */
const CORRELATION_SEPARATOR = "|";

/**
 * Throws a client-safe error while logging the full detail server-side.
 *
 * When a correlation id is supplied it travels with the code, so the screen can
 * show the user the same id that identifies the denial in the audit log. That is
 * the difference between "this list is empty" and "you were refused, and here is
 * the reference an operator can look up".
 */
export function fail(code: ErrorCodeValue, detail?: unknown, correlationId?: string | null): never {
  if (detail !== undefined) {
    console.error(`[${code}]`, detail instanceof Error ? (detail.stack ?? detail.message) : detail);
  }
  throw new Error(correlationId ? `${code}${CORRELATION_SEPARATOR}${correlationId}` : code);
}

/**
 * Reads a thrown server-function error back into `{ code, correlationId }`.
 * Anything unrecognised is reported as `internal_error` rather than echoed, so
 * a raw Postgres or gateway message can never surface in the UI.
 */
export function parseServerError(error: unknown): {
  code: ErrorCodeValue;
  correlationId: string | null;
} {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const [code, correlationId] = raw.split(CORRELATION_SEPARATOR);
  const known = Object.values(ErrorCode).find((c) => c === code);
  return { code: known ?? ErrorCode.INTERNAL, correlationId: correlationId?.trim() || null };
}


/**
 * True for a refusal — the caller was denied, as opposed to a read that simply
 * found nothing or a transport failure. Screens escalate these to the route
 * error boundary instead of rendering an empty list (plan §2.6).
 */
export function isDenial(error: unknown): boolean {
  const { code } = parseServerError(error);
  return code === ErrorCode.FORBIDDEN || code === ErrorCode.UNAUTHORIZED;
}
