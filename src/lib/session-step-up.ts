/**
 * Client-side bridge for the privileged-session step-up flow.
 *
 * When a bound server function refuses a request because the session moved to a
 * new network (`forbidden:requires_mfa`), the app must not sign the user out: it
 * asks for their TOTP code and re-binds the session. This module carries that
 * signal from any query/mutation error to the single dialog in the root route.
 */
import { STEP_UP_REQUIRED } from "@/lib/session-binding";

export { STEP_UP_REQUIRED };

const EVENT = "session:step-up-required";

export function isStepUpError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.includes(STEP_UP_REQUIRED);
}

export function requestStepUp(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT));
}

export function onStepUpRequested(handler: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = () => handler();
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}

/** Raises the dialog when the error is a step-up demand. Returns true when handled. */
export function handlePossibleStepUp(error: unknown): boolean {
  if (!isStepUpError(error)) return false;
  requestStepUp();
  return true;
}
