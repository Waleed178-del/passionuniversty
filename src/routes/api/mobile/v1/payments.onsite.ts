import { createFileRoute } from "@tanstack/react-router";
import { readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";
import { OnsiteDeclareInput } from "@/lib/fees.schemas";

export const Route = createFileRoute("/api/mobile/v1/payments/onsite")({
  server: {
    handlers: {
      // Attestation only: the student declares a cash/transfer payment that
      // finance still has to confirm. Online payment remains frozen.
      POST: withMobileRoute(async ({ ctx, request }) => {
        const body = await readJson(request, OnsiteDeclareInput);
        const mod = await import("@/lib/onsite-payments.server");
        return mod.declareOnsitePayment(domainCtx(ctx) as never, body as never);
      }),
    },
  },
});
