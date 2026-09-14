import { createFileRoute } from "@tanstack/react-router";
import { page, withMobileRoute } from "@/lib/mobile-response.server";
import { courseMaterials } from "@/lib/mobile-domain.server";

/** GET /api/mobile/v1/courses/:courseId/materials — lessons + attachments. */
export const Route = createFileRoute("/api/mobile/v1/courses/$courseId/materials")({
  server: {
    handlers: {
      GET: withMobileRoute<{ courseId: string }>(async ({ ctx, params }) =>
        page(await courseMaterials(ctx, params.courseId)),
      ),
    },
  },
});
