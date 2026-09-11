import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/profile-changes/$requestId")({
  server: {
    handlers: {
      DELETE: withMobileRoute<{ requestId: string }>(async ({ ctx, params }) => {
        const mod = await import("@/lib/profile-changes.server");
        return mod.cancelRequest(domainCtx(ctx) as never, params.requestId);
      }),
    },
  },
});
