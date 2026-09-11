import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, mapInvoice, mapPayment, myStudentId } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/fees")({
  server: {
    handlers: {
      GET: withMobileRoute(async ({ ctx }) => {
        const studentId = await myStudentId(ctx);
        const mod = await import("@/lib/fees.server");
        const fees = await mod.studentFees(domainCtx(ctx) as never, studentId);
        return {
          balance: fees.balance,
          invoices: fees.invoices.map(mapInvoice),
          payments: fees.payments.map(mapPayment),
        };
      }),
    },
  },
});
