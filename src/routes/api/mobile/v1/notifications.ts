import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { num, page, readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { markNotifications, myNotifications } from "@/lib/mobile-domain.server";

const MarkInput = z.union([
  z.object({ all: z.literal(true) }),
  z.object({ ids: z.array(z.string().uuid()).min(1).max(200) }),
]);

export const Route = createFileRoute("/api/mobile/v1/notifications")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx, request }) => {
        const url = new URL(request.url);
        const p = num(url, "page", 1, 1, 500);
        const pageSize = num(url, "pageSize", 20, 5, 50);
        const { items, total } = await myNotifications(ctx, {
          page: p,
          pageSize,
          unreadOnly: url.searchParams.get("unreadOnly") === "true",
        });
        return page(items, { page: p, pageSize, total });
      }),
      PATCH: withMobileRoute(async ({ ctx, request }) => {
        const body = await readJson(request, MarkInput);
        return markNotifications(ctx, "all" in body ? "all" : body.ids);
      }),
    },
  },
});
