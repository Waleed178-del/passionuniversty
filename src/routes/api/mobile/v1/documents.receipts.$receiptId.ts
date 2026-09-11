import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, mapDocument } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/documents/receipts/$receiptId")({
  server: {
    handlers: {
      POST: withMobileRoute<{ receiptId: string }>(async ({ ctx, params }) => {
        const mod = await import("@/lib/pdf-docs.server");
        return mapDocument(
          await mod.receiptPdf(domainCtx(ctx) as never, { receiptId: params.receiptId }),
        );
      }),
    },
  },
});
