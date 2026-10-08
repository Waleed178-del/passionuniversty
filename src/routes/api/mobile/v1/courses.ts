import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { activeTerm, mapTerm, myCourses } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/courses")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx, request }) => {
        const url = new URL(request.url);
        const scope = url.searchParams.get("scope") ?? "current";
        const term = await activeTerm(ctx);
        const termId =
          scope === "all" ? null : (url.searchParams.get("termId") ?? term?.id ?? null);
        return { term: mapTerm(ctx.locale, term), items: await myCourses(ctx, termId) };
      }),
    },
  },
});
