/* eslint-disable @typescript-eslint/no-explicit-any -- untyped gateway/DB payloads, validated at the boundary */
import { createFileRoute } from "@tanstack/react-router";
import { MobileError, readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";
import { onlinePaymentsEnabled } from "@/lib/feature-flags";
import { StartCheckoutInput } from "@/lib/payments.schemas";
import { mapAttempt } from "@/lib/payments-mobile";

export const Route = createFileRoute("/api/mobile/v1/payments/checkout")({
  server: {
    handlers: {
      /**
       * Opens (or re-returns, same idempotencyKey) an online checkout. The app
       * opens `attempt.checkoutUrl` (ShamCash deep-links into its own app) and,
       * on return, calls POST /payments/attempts/{id}/refresh.
       */
      POST: withMobileRoute(async ({ ctx, request }) => {
        if (!onlinePaymentsEnabled) throw new MobileError("forbidden", "online payments disabled");
        const body = await readJson(request, StartCheckoutInput);
        const mod = await import("@/lib/payments.server");
        const result: any = await mod.startCheckout(domainCtx(ctx), body, "mobile");
        if (!result.ok) {
          const code =
            result.reason === "not_found"
              ? "not_found"
              : result.reason === "forbidden"
                ? "forbidden"
                : "conflict";
          return Response.json(
            {
              ok: false,
              error: { code, reason: result.reason, message: result.reason },
              data: result.attempt ? { attempt: mapAttempt(result.attempt) } : null,
            },
            { status: code === "not_found" ? 404 : code === "forbidden" ? 403 : 409 },
          );
        }
        return { reused: result.reused, attempt: mapAttempt(result.attempt) };
      }),
    },
  },
});
