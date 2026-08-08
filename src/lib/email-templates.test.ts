import { describe, expect, it } from "vitest";
import { escapeHtml, fillTemplate, renderEmail } from "@/lib/email-templates";

describe("fillTemplate", () => {
  it("substitutes known keys and drops unknown ones", () => {
    expect(fillTemplate("Hi {{name}}, {{missing}}ok", { name: "Sara" })).toBe("Hi Sara, ok");
  });
});

describe("escapeHtml", () => {
  it("neutralises markup", () => {
    expect(escapeHtml('<script>"x"</script>')).toBe("&lt;script&gt;&quot;x&quot;&lt;/script&gt;");
  });
});

describe("renderEmail", () => {
  it("renders the English invoice email with values filled in", () => {
    const out = renderEmail(
      "invoice_issued",
      "en",
      {
        name: "Sara",
        invoiceNumber: "INV-2026-0001",
        amount: "1,200.00",
        currency: "USD",
        dueDate: "2026-09-01",
      },
      "https://example.com/fees",
    );
    expect(out.subject).toBe("New invoice INV-2026-0001");
    expect(out.html).toContain("INV-2026-0001");
    expect(out.html).toContain('dir="ltr"');
    expect(out.text).toContain("https://example.com/fees");
  });

  it("renders Arabic right-to-left", () => {
    const out = renderEmail("grades_released", "ar", {
      name: "سارة",
      course: "CS101",
      assessment: "Midterm",
    });
    expect(out.html).toContain('dir="rtl"');
    expect(out.subject).toContain("CS101");
  });

  it("omits paragraphs whose only content was an empty variable", () => {
    const out = renderEmail("request_status", "en", {
      name: "Sara",
      title: "Transcript",
      status: "approved",
      stage: "registrar",
      note: "",
    });
    expect(out.text).not.toContain("undefined");
    expect(out.html).not.toContain('<p style="margin:0 0 12px;line-height:1.6"></p>');
  });

  it("escapes injected html in variables", () => {
    const out = renderEmail("request_status", "en", {
      name: "<b>x</b>",
      title: "t",
      status: "s",
      stage: "g",
      note: "",
    });
    expect(out.html).not.toContain("<b>x</b>");
  });
});
