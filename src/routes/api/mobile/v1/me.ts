/**
 * M0 — the account gate the mobile app hits first.
 *
 * Reads the caller's own profile and roles through their own client, so the
 * database decides what is visible. `nationalIdOnFile` is deliberately a
 * boolean: every reveal of a National ID is server-logged and there is no
 * mobile reveal endpoint, so the value never leaves the server here.
 */
import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";

export const Route = createFileRoute("/api/mobile/v1/me")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => {
        const { buildMe } = await import("@/lib/mobile-me.server");
        return buildMe(ctx);
      }),
    },
  },
});
