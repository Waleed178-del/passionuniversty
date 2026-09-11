import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx } from "@/lib/mobile-domain.server";

const ReplyBody = z.object({ body: z.string().trim().min(1).max(4000) });

export const Route = createFileRoute("/api/mobile/v1/support/tickets/$ticketId")({
  server: {
    handlers: {
      GET: withMobileRoute<{ ticketId: string }>(async ({ ctx, params }) => {
        const mod = await import("@/lib/support.server");
        return mod.getTicketThread(domainCtx(ctx) as never, { ticketId: params.ticketId });
      }),
      POST: withMobileRoute<{ ticketId: string }>(async ({ ctx, request, params }) => {
        const { body } = await readJson(request, ReplyBody);
        const mod = await import("@/lib/support.server");
        // Mobile callers are requesters, never internal-note authors.
        return mod.replyToTicket(domainCtx(ctx) as never, {
          ticketId: params.ticketId,
          body,
          internalNote: false,
        });
      }),
    },
  },
});
