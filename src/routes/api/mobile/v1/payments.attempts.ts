import { createFileRoute } from "@tanstack/react-router";
import { MobileError, page, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";
import { mapAttempt } from "@/lib/payments-mobile";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/api/mobile/v1/payments/attempts")({
  server: {
    handlers: {
      // GET ?invoiceId=<uuid> — the caller's checkout history for one invoice (RLS-scoped).
      GET: withMobileRoute(async ({ ctx, request }) => {
        const invoiceId = new URL(request.url).searchParams.get("invoiceId") ?? "";
        if (!UUID.test(invoiceId)) throw new MobileError("invalid_input", "invoiceId required");
        const mod = await import("@/lib/payments.server");
        const rows = await mod.listAttempts(domainCtx(ctx), invoiceId);
        return page(rows.map(mapAttempt));
      }),
    },
  },
});
