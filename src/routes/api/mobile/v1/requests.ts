import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { readJson, withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, mapRequest, myRequests } from "@/lib/mobile-domain.server";

const CreateBody = z.object({
  type: z.string().trim().min(2).max(60),
  title: z.string().trim().min(4).max(200),
  description: z.string().trim().max(4000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const Route = createFileRoute("/api/mobile/v1/requests")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => ({ items: await myRequests(ctx) })),
      POST: withMobileRoute(async ({ ctx, request, idempotencyKey }) => {
        const body = await readJson(request, CreateBody);
        const mod = await import("@/lib/requests-workflow.server");
        const created = await mod.createRequest(
          { ...domainCtx(ctx), correlationId: idempotencyKey ?? undefined } as never,
          body,
        );
        return mapRequest(created);
      }),
    },
  },
});
