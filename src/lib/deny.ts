/**
 * Refusals that can be traced (plan §2.6).
 *
 * A read that is refused must never look like a read that found nothing. The
 * screen shows an explicit denied state, and the reference below is the same
 * correlation id that identifies the attempt in the server log and audit trail,
 * so a user can quote it and an operator can find it.
 *
 * Every `.functions.ts` handler refuses through this helper rather than
 * `throw new Error(ErrorCode.FORBIDDEN)`; `src/lib/deny.test.ts` fails the
 * build if a bare throw comes back.
 */
import { correlationIdOf } from "@/lib/correlation";
import { ErrorCode, type ErrorCodeValue, fail } from "@/lib/server-errors";

/**
 * Throws a client-safe refusal carrying the caller's correlation id.
 *
 * @param code    stable client-facing code (`forbidden`, `unauthorized`, …)
 * @param context the server-function handler context (supplies the id)
 * @param detail  server-only reason; logged, never sent to the browser
 */
export function deny(code: ErrorCodeValue, context: unknown, detail?: unknown): never {
  fail(code, detail ?? code, correlationIdOf(context));
}

/** Shorthand for the common case: the caller lacks the required entitlement. */
export function denyForbidden(context: unknown, detail?: unknown): never {
  deny(ErrorCode.FORBIDDEN, context, detail);
}
