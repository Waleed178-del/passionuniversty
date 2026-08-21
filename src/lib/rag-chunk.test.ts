import { describe, expect, it } from "vitest";
import {
  CHUNK_CHARS,
  chunkText,
  isSupportedTextType,
  normalizeDocumentText,
} from "./rag-chunk";

describe("normalizeDocumentText", () => {
  it("strips control and bidi characters and collapses blank runs", () => {
    expect(normalizeDocumentText("a\u200b b\r\n\n\n\nc\u0000")).toBe("a b\n\nc");
  });
});

describe("chunkText", () => {
  it("returns nothing for empty input", () => {
    expect(chunkText("   ")).toEqual([]);
  });

  it("keeps short documents whole", () => {
    expect(chunkText("Short policy text.")).toEqual(["Short policy text."]);
  });

  it("splits long text into overlapping chunks covering the whole document", () => {
    const paragraph = "Fees are due before the term starts. ".repeat(20);
    const doc = Array.from({ length: 12 }, () => paragraph).join("\n\n");
    const chunks = chunkText(doc);
    expect(chunks.length).toBeGreaterThan(1);
    for (const c of chunks) expect(c.length).toBeLessThanOrEqual(CHUNK_CHARS);
    // No content is dropped: total chunk length is at least the document length.
    const total = chunks.reduce((n, c) => n + c.length, 0);
    expect(total).toBeGreaterThanOrEqual(normalizeDocumentText(doc).length);
  });

  it("handles text with no separators without looping", () => {
    const chunks = chunkText("x".repeat(10_000));
    expect(chunks.length).toBeGreaterThan(3);
  });
});

describe("isSupportedTextType", () => {
  it("accepts plain text formats and rejects binaries", () => {
    expect(isSupportedTextType("text/plain", "a.txt")).toBe(true);
    expect(isSupportedTextType("", "policy.md")).toBe(true);
    expect(isSupportedTextType("application/pdf", "a.pdf")).toBe(false);
    expect(isSupportedTextType("image/png", "a.png")).toBe(false);
  });
});
