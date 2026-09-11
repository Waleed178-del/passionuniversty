import { createFileRoute } from "@tanstack/react-router";
import { withMobileRoute } from "@/lib/mobile-response.server";
import { domainCtx, mapDocument, myStudentId } from "@/lib/mobile-domain.server";

export const Route = createFileRoute("/api/mobile/v1/documents/transcript")({
  server: {
    handlers: {
      // Mobile callers may only fetch their own transcript.
      POST: withMobileRoute(async ({ ctx }) => {
        const studentId = await myStudentId(ctx);
        const mod = await import("@/lib/pdf-docs.server");
        return mapDocument(await mod.transcriptPdf(domainCtx(ctx) as never, { studentId }));
      }),
    },
  },
});
