/**
 * Post-auth navigation helpers.
 *
 * When an unauthenticated visitor hits a gated page, the intended destination
 * rides along to /auth as `?redirect=…`; after sign-in the user is returned
 * there with a history replace, so the browser Back button never lands on the
 * sign-in screen.
 */

/**
 * Returns the redirect target only when it is a same-origin, in-app path.
 * Rejects absolute URLs, protocol-relative URLs, and loops back to /auth.
 */
export function safeRedirectPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  if (raw.includes("\\") || /[\r\n]/.test(raw)) return null;
  if (raw === "/auth" || raw.startsWith("/auth?") || raw.startsWith("/auth/")) return null;
  return raw;
}

/** Search payload carried to /auth so the gated destination survives sign-in. */
export function authRedirectSearch(href: string): { redirect?: string } {
  const safe = safeRedirectPath(href);
  return safe ? { redirect: safe } : {};
}

/**
 * Landing target after authentication: stored redirect wins, then the
 * pending-admission flow for brand-new accounts, then the dashboard.
 */
export function postAuthDestination(
  redirect: string | null,
  pendingAdmission: boolean,
): string {
  if (redirect) return redirect;
  return pendingAdmission ? "/admissions" : "/dashboard";
}

export type AuthGateState = "loading" | "unauthenticated" | "authenticated";

/**
 * Single decision point for protected chrome: nothing protected may render
 * until the auth session has resolved AND a user exists.
 */
export function authGateState(loading: boolean, user: unknown): AuthGateState {
  if (loading) return "loading";
  return user ? "authenticated" : "unauthenticated";
}
