/* eslint-disable @typescript-eslint/no-explicit-any -- untyped gateway/DB payloads, validated at the boundary */
import { createFileRoute } from "@tanstack/react-router";
import { MobileError, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";
import { onlinePaymentsEnabled } from "@/lib/feature-flags";
import { mapAttempt } from "@/lib/payments-mobile";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/mobile/v1/payments/attempts/$attemptId/refresh")({
  server: {
    handlers: {
      // Asks ShamCash for the real bill status and settles if final. Call once on
      // return from checkout — do not poll in a loop (gateway guidance §10).
      POST: withMobileRoute<{ attemptId: string }>(async ({ ctx, params }) => {
        if (!onlinePaymentsEnabled) throw new MobileError("forbidden", "online payments disabled");
        if (!UUID.test(params.attemptId)) throw new MobileError("invalid_input", "bad attempt id");
        const mod = await import("@/lib/payments.server");
        const result: any = await mod.refreshAttempt(domainCtx(ctx), params.attemptId);
        if (!result.ok) throw new MobileError("not_found", "attempt not found");
        return { attempt: mapAttempt(result.attempt) };
      }),
    },
  },
});
