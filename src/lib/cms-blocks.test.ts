import { describe, expect, it } from "vitest";
import {
  BLOCK_VERSION,
  cmsBlockDocumentSchema,
  makeBlock,
  parseDocument,
  referencedMediaIds,
} from "@/lib/cms-blocks";

const MEDIA = "11111111-1111-4111-8111-111111111111";

describe("cms block document", () => {
  it("rejects an unversioned document", () => {
    expect(cmsBlockDocumentSchema.safeParse({ blocks: [] }).success).toBe(false);
    expect(cmsBlockDocumentSchema.safeParse({ version: "2", blocks: [] }).success).toBe(false);
  });

  it("rejects an unknown block type", () => {
    const doc = { version: BLOCK_VERSION, blocks: [{ id: MEDIA, type: "script" }] };
    expect(cmsBlockDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("requires both languages on a hero title", () => {
    const block = { ...makeBlock("hero"), id: MEDIA, title_ar: "مرحبا", title_en: "" };
    const doc = { version: BLOCK_VERSION, blocks: [block] };
    expect(cmsBlockDocumentSchema.safeParse(doc).success).toBe(false);
  });

  it("requires a uuid media reference on an image block", () => {
    const bad = { version: BLOCK_VERSION, blocks: [{ ...makeBlock("image"), id: MEDIA }] };
    expect(cmsBlockDocumentSchema.safeParse(bad).success).toBe(false);

    const good = {
      version: BLOCK_VERSION,
      blocks: [{ ...makeBlock("image"), id: MEDIA, media_id: MEDIA }],
    };
    expect(cmsBlockDocumentSchema.safeParse(good).success).toBe(true);
  });

  it("rejects a javascript: cta link", () => {
    const block = {
      ...makeBlock("cta"),
      id: MEDIA,
      title_ar: "أ",
      title_en: "a",
      label_ar: "أ",
      label_en: "a",
      href: "javascript:alert(1)",
    };
    expect(
      cmsBlockDocumentSchema.safeParse({ version: BLOCK_VERSION, blocks: [block] }).success,
    ).toBe(false);
  });

  it("falls back to an empty document instead of throwing", () => {
    expect(parseDocument(null).blocks).toEqual([]);
    expect(parseDocument({ nope: true }).version).toBe(BLOCK_VERSION);
  });

  it("collects referenced media ids once each", () => {
    const doc = parseDocument({
      version: BLOCK_VERSION,
      blocks: [
        { ...makeBlock("image"), id: MEDIA, media_id: MEDIA },
        { ...makeBlock("hero"), id: MEDIA, title_ar: "أ", title_en: "a", media_id: MEDIA },
      ],
    });
    expect(referencedMediaIds(doc)).toEqual([MEDIA]);
  });
});
