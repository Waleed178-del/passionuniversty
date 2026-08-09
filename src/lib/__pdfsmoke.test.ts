import { describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
describe("pdf-lib interop", () => {
  it("creates a document", async () => {
    const d = await PDFDocument.create();
    d.addPage([242.6, 153]);
    expect((await d.save()).byteLength).toBeGreaterThan(100);
  });
});
