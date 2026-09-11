import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, mapDocument } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/documents/invoices/$invoiceId")({
  server: {
    handlers: {
      POST: withMobileRoute<{ invoiceId: string }>(async ({ ctx, params }) => {
        const mod = await import("@/lib/pdf-docs.server");
        return mapDocument(
          await mod.invoicePdf(domainCtx(ctx) as never, { invoiceId: params.invoiceId }),
        );
      }),
    },
  },
});
