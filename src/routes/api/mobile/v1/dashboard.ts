import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { activeTerm, domainCtx, mapTerm } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/dashboard")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => {
        const term = await activeTerm(ctx);
        const mod = await import("@/lib/dashboard.server");
        const dashboard = await mod.buildDashboard(domainCtx(ctx) as never);
        return { term: mapTerm(ctx.locale, term), dashboard };
      }),
    },
  },
});
