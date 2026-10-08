import { createFileRoute } from "@tanstack/react-router";
import { page, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";
import { onlinePaymentsEnabled } from "@/lib/feature-flags";

export const Route = createFileRoute("/api/mobile/v1/payments/providers")({
  server: {
    handlers: {
      // Online methods the app may offer. Empty when online payments are off.
      GET: withMobileRoute(async ({ ctx }) => {
        if (!onlinePaymentsEnabled) return page([]);
        const mod = await import("@/lib/payments.server");
        return page(await mod.listOnlineProviders(domainCtx(ctx)));
      }),
    },
  },
});
