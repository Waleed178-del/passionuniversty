import { createFileRoute } from "@tanstack/react-router";
import { readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";
import { CreateChangeRequestInput } from "@/lib/profile-changes.schemas";

export const Route = createFileRoute("/api/mobile/v1/profile-changes")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx, request }) => {
        const url = new URL(request.url);
        const mod = await import("@/lib/profile-changes.server");
        // Mobile only ever shows the caller's own change requests.
        return mod.listRequests(domainCtx(ctx) as never, {
          scope: "mine",
          status: (url.searchParams.get("status") ?? "pending") as never,
        });
      }),
      POST: withMobileRoute(async ({ ctx, request }) => {
        const body = await readJson(request, CreateChangeRequestInput);
        const mod = await import("@/lib/profile-changes.server");
        return mod.createRequest(domainCtx(ctx) as never, body as never);
      }),
    },
  },
});
