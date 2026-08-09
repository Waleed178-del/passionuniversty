import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/__pdfcheck")({
  server: {
    handlers: {
      GET: async () => {
        const { PDFDocument } = await import("pdf-lib");
        const doc = await PDFDocument.create();
        doc.addPage([242.6, 153]);
        const bytes = await doc.save();
        return new Response(JSON.stringify({ ok: true, size: bytes.byteLength }));
      },
    },
  },
});
