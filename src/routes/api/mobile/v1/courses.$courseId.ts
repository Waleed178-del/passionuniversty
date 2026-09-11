import { createFileRoute } from "@tanstack/react-router";
import { MobileError, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/courses/$courseId")({
  server: {
    handlers: {
      GET: withMobileRoute<{ courseId: string }>(async ({ ctx, params }) => {
        const mod = await import("@/lib/courses.server");
        const dctx = domainCtx(ctx);
        const access = await mod.resolveCourseAccess(dctx, params.courseId);
        if (!access.allowed) throw new MobileError("forbidden", "not enrolled");
        const overview = await mod.buildCourseOverview(dctx, params.courseId, access);
        if (!overview) throw new MobileError("not_found", "course not found");
        return overview;
      }),
    },
  },
});
