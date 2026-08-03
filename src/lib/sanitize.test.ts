import { describe, expect, it } from "vitest";
import { richTextSchema, sanitizeRichText, richTextToPlain } from "@/lib/sanitize";

describe("sanitizeRichText", () => {
  it("returns an empty string for nullish input", () => {
    expect(sanitizeRichText(null)).toBe("");
    expect(sanitizeRichText(undefined)).toBe("");
    expect(sanitizeRichText("")).toBe("");
  });

  it("strips script and other executable tags", () => {
    const dirty = `<p>Hello</p><script>alert(1)</script><style>body{}</style><iframe src="x"></iframe>`;
    const clean = sanitizeRichText(dirty);
    expect(clean).not.toMatch(/<script/i);
    expect(clean).not.toMatch(/<style/i);
    expect(clean).not.toMatch(/<iframe/i);
    expect(clean).toContain("<p>Hello</p>");
  });

  it("strips form, object, embed, link, meta and base tags", () => {
    for (const tag of ["form", "object", "embed", "link", "meta", "base"]) {
      expect(sanitizeRichText(`<${tag} foo="bar">x</${tag}>`)).not.toContain(`<${tag}`);
    }
  });

  it("removes inline event handlers regardless of quoting", () => {
    expect(sanitizeRichText(`<div onclick="steal()">x</div>`)).not.toMatch(/onclick/i);
    expect(sanitizeRichText(`<div onmouseover='steal()'>x</div>`)).not.toMatch(/onmouseover/i);
    expect(sanitizeRichText(`<div onerror=steal()>x</div>`)).not.toMatch(/onerror/i);
    expect(sanitizeRichText(`<img src="a.png" ONLOAD="x">`)).not.toMatch(/onload/i);
  });

  it("neutralises javascript, data and vbscript urls", () => {
    expect(sanitizeRichText(`<a href="javascript:alert(1)">x</a>`)).not.toMatch(/javascript:/i);
    expect(sanitizeRichText(`<img src="data:text/html;base64,AAA">`)).not.toMatch(/data:/i);
    expect(sanitizeRichText(`<a href='vbscript:msgbox'>x</a>`)).not.toMatch(/vbscript:/i);
  });

  it("keeps safe formatting and links intact", () => {
    const value = `<p><strong>Bold</strong> and <a href="https://piu.edu.sy">a link</a></p>`;
    expect(sanitizeRichText(value)).toBe(value);
  });

  it("is idempotent", () => {
    const dirty = `<p>a</p><script>x</script><div onclick="y">b</div>`;
    const once = sanitizeRichText(dirty);
    expect(sanitizeRichText(once)).toBe(once);
  });
});

describe("richTextToPlain", () => {
  it("removes markup and markdown noise", () => {
    expect(richTextToPlain("<h1>Title</h1><p>**Body** text</p>")).toBe("Title Body text");
  });

  it("collapses whitespace", () => {
    expect(richTextToPlain("a\n\n   b\t c")).toBe("a b c");
  });

  it("truncates to the requested length with an ellipsis", () => {
    const out = richTextToPlain("x".repeat(300), 50);
    expect(out).toHaveLength(50);
    expect(out.endsWith("…")).toBe(true);
  });

  it("does not truncate short values", () => {
    expect(richTextToPlain("short", 50)).toBe("short");
  });
});

describe("richTextSchema", () => {
  it("does not allow executable tags in the render allowlist", () => {
    for (const tag of ["script", "style", "iframe", "object", "embed", "form"]) {
      expect(richTextSchema.tagNames).not.toContain(tag);
    }
  });

  it("allows only safe protocols", () => {
    expect(richTextSchema.protocols.href).toEqual(["http", "https", "mailto", "tel"]);
    expect(richTextSchema.protocols.src).toEqual(["http", "https"]);
  });

  it("permits no attributes on generic elements", () => {
    expect(richTextSchema.attributes["*"]).toEqual([]);
  });
});
