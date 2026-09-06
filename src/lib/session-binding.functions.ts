/**
 * Session-binding middleware and step-up server function. Thin wrapper module:
 * every runtime helper lives in `session-binding.server.ts` / `session-binding.ts`.
 */
import { createMiddleware, createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";
import { deny } from "@/lib/deny";

/**
 * Binds an authenticated session to the browser and network it started on.
 * Applied to destructive / financial server functions only, so a student whose
 * phone hops networks is never thrown out of coursework.
 */
export const requireBoundSession = createMiddleware({ type: "function" })
  .middleware([requireSupabaseAuth])
  .server(async ({ next, context }) => {
    const request = getRequest();
    const token = request?.headers.get("authorization")?.replace("Bearer ", "") ?? "";
    if (!token) deny(ErrorCode.UNAUTHORIZED, context);

    const mod = await import("@/lib/session-binding.server");
    const fingerprint = await mod.fingerprintRequest(request!.headers, token);
    await mod.assertBoundSession(context.userId, fingerprint);

    return next();
  });

/**
 * Called by the UI after a successful TOTP challenge: re-binds the privileged
 * session to its new network instead of forcing a full sign-out.
 */
export const confirmSessionStepUp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const request = getRequest();
    const token = request?.headers.get("authorization")?.replace("Bearer ", "") ?? "";
    if (!token) deny(ErrorCode.UNAUTHORIZED, context);

    const mod = await import("@/lib/session-binding.server");
    const fingerprint = await mod.fingerprintRequest(request!.headers, token);
    const aal = (context.claims as { aal?: string } | null)?.aal ?? "aal1";
    return mod.rebindSession(context.userId, fingerprint, aal);
  });
