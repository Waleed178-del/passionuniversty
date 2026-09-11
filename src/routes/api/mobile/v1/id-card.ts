import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/id-card")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => {
        const mod = await import("@/lib/id-cards.server");
        return mod.myCard(domainCtx(ctx) as never);
      }),
    },
  },
});
