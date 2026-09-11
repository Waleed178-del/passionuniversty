import { createFileRoute } from "@tanstack/react-router";
import { num, page, readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, mapTicket } from "@/lib/mobile-domain.server";
import { CreateTicketInput } from "@/lib/support.schemas";

export const Route = createFileRoute("/api/mobile/v1/support/tickets")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx, request }) => {
        const url = new URL(request.url);
        const p = num(url, "page", 1, 1, 500);
        const pageSize = num(url, "pageSize", 20, 5, 50);
        const mod = await import("@/lib/support.server");
        const result: any = await mod.listTickets(domainCtx(ctx) as never, {
          scope: "mine",
          status: (url.searchParams.get("status") ?? "all") as never,
          page: p,
          pageSize,
        });
        const rows = result.tickets ?? result.items ?? result.rows ?? [];
        return page(rows.map(mapTicket), { page: p, pageSize, total: result.total ?? rows.length });
      }),
      POST: withMobileRoute(async ({ ctx, request, idempotencyKey }) => {
        const body = await readJson(request, CreateTicketInput);
        const mod = await import("@/lib/support.server");
        const ticket = await mod.createTicket(domainCtx(ctx) as never, {
          ...body,
          // The module's own partial unique index absorbs a replayed submit.
          idempotencyKey: body.idempotencyKey ?? idempotencyKey ?? undefined,
        });
        return mapTicket(ticket);
      }),
    },
  },
});
