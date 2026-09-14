import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { courseMaterialDownload } from "@/lib/mobile-domain.server";

/**
 * GET /api/mobile/v1/courses/:courseId/materials/:contentId/download
 *
 * Answers a short-lived signed URL the device downloads directly from storage.
 * The file bytes never pass through this endpoint.
 */
export const Route = createFileRoute(
  "/api/mobile/v1/courses/$courseId/materials/$contentId/download",
)({
  server: {
    handlers: {
      GET: withMobileRoute<{ courseId: string; contentId: string }>(async ({ ctx, params }) =>
        courseMaterialDownload(ctx, params.courseId, params.contentId),
      ),
    },
  },
});
