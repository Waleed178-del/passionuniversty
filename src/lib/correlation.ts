/**
 * Correlation IDs: one id per server-function call, generated at the edge
 * (the browser middleware), carried to the server as a header, stamped onto
 * server-side error logs and audit rows, and surfaced in the error UI so a
 * user-reported failure can be traced end to end.
 */
import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

const STORAGE_KEY = "piu.lastCorrelationId";

export function newCorrelationId(): string {
  return typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `cid-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Remembers the most recent id so error boundaries can display it. */
export function rememberCorrelationId(id: string): void {
  try {
    if (typeof window !== "undefined") window.sessionStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* storage may be unavailable (private mode); the id still reaches the server */
  }
}

export function lastCorrelationId(): string | null {
  try {
    return typeof window !== "undefined" ? window.sessionStorage.getItem(STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

/**
 * Global function middleware (registered in src/start.ts). The client half
 * mints and attaches the id; the server half logs any failure under it and
 * exposes it to handlers via `context.correlationId` for audit metadata.
 */
export const correlationMiddleware = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const id = newCorrelationId();
    rememberCorrelationId(id);
    return next({ headers: { "x-correlation-id": id } });
  })
  .server(async ({ next }) => {
    const id = getRequest().headers.get("x-correlation-id") ?? newCorrelationId();
    try {
      return await next({ context: { correlationId: id } });
    } catch (error) {
      console.error(
        `[correlation ${id}]`,
        error instanceof Error ? (error.stack ?? error.message) : error,
      );
      throw error;
    }
  });

/** Reads the id a handler received from the middleware context. */
export function correlationIdOf(context: unknown): string | null {
  const id = (context as { correlationId?: unknown } | undefined)?.correlationId;
  return typeof id === "string" && id.length > 0 ? id : null;
}
