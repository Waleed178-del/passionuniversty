import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { myGrades } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/grades")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => ({ items: await myGrades(ctx) })),
    },
  },
});
