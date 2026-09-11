import { createFileRoute } from "@tanstack/react-router";
import { MobileError, withMobileRoute } from "@/lib/mobile-response.server";
import { activeTerm, domainCtx, mapTerm } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/timetable")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx, request }) => {
        const url = new URL(request.url);
        const termId = url.searchParams.get("termId") ?? (await activeTerm(ctx))?.id ?? null;
        if (!termId) throw new MobileError("not_found", "no active term");
        const mod = await import("@/lib/timetable.server");
        const entries = await mod.myTimetable(domainCtx(ctx) as never, termId);
        const term = await activeTerm(ctx);
        return { term: mapTerm(ctx.locale, term), termId, entries };
      }),
    },
  },
});
