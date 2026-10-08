/**
 * CMS block document: the single source of truth for the shape of
 * `cms_pages.blocks`.
 *
 * The column is JSONB, but nothing writes to it directly. Every mutation is
 * parsed through `CmsBlockDocument` on the server first, and a database trigger
 * re-checks that every `media_id` resolves to a `media_assets` row carrying
 * both Arabic and English alt text. Unversioned or arbitrary JSON cannot enter
 * the table.
 */
import { z } from "zod";

export const BLOCK_VERSION = "1.0.0" as const;

const uuid = z.string().uuid();
const shortText = z.string().trim().max(300);
const longText = z.string().max(20_000);

const base = { id: uuid };

export const heroBlockSchema = z.object({
  ...base,
  type: z.literal("hero"),
  eyebrow_ar: shortText.optional().default(""),
  eyebrow_en: shortText.optional().default(""),
  title_ar: shortText.min(1, "validation.required"),
  title_en: shortText.min(1, "validation.required"),
  subtitle_ar: z.string().trim().max(600).optional().default(""),
  subtitle_en: z.string().trim().max(600).optional().default(""),
  media_id: uuid.nullable().optional().default(null),
});

export const richTextBlockSchema = z.object({
  ...base,
  type: z.literal("rich_text"),
  heading_ar: shortText.optional().default(""),
  heading_en: shortText.optional().default(""),
  body_ar: longText,
  body_en: longText,
});

export const imageBlockSchema = z.object({
  ...base,
  type: z.literal("image"),
  media_id: uuid,
  layout: z.enum(["full", "inline"]).default("full"),
});

export const listBlockSchema = z.object({
  ...base,
  type: z.literal("list"),
  heading_ar: shortText.optional().default(""),
  heading_en: shortText.optional().default(""),
  items: z
    .array(
      z.object({
        text_ar: shortText.min(1, "validation.required"),
        text_en: shortText.min(1, "validation.required"),
      }),
    )
    .max(30),
});

export const ctaBlockSchema = z.object({
  ...base,
  type: z.literal("cta"),
  title_ar: shortText.min(1, "validation.required"),
  title_en: shortText.min(1, "validation.required"),
  label_ar: shortText.min(1, "validation.required"),
  label_en: shortText.min(1, "validation.required"),
  href: z
    .string()
    .trim()
    .max(500)
    .refine((v) => /^(\/|https?:\/\/|mailto:|tel:)/.test(v), "validation.url"),
});

const heroSlideSchema = z.object({
  id: uuid,
  media_id: uuid.nullable().optional().default(null),
  title_ar: shortText.optional().default(""),
  title_en: shortText.optional().default(""),
  subtitle_ar: z.string().trim().max(600).optional().default(""),
  subtitle_en: z.string().trim().max(600).optional().default(""),
});

export const heroCarouselBlockSchema = z.object({
  ...base,
  type: z.literal("hero_carousel"),
  slides: z.array(heroSlideSchema).min(1).max(8),
});

// Item fields are optional so an editor can save a track cover image without
// retyping every row; the homepage skips items with no name and falls back to
// the translation matrix when a track has none. Blank credits/duration fall
// back per-field to the matrix so published figures never render empty.
const studyTrackItemSchema = z.object({
  id: uuid,
  name_ar: shortText.optional().default(""),
  name_en: shortText.optional().default(""),
  credits_ar: shortText.optional().default(""),
  credits_en: shortText.optional().default(""),
  duration_ar: shortText.optional().default(""),
  duration_en: shortText.optional().default(""),
  note_ar: z.string().trim().max(600).optional().default(""),
  note_en: z.string().trim().max(600).optional().default(""),
});

const studyTrackSchema = z.object({
  id: z.enum(["diploma", "bachelor", "master", "doctorate"]),
  media_id: uuid.nullable().optional().default(null),
  items: z.array(studyTrackItemSchema).min(1).max(6),
});

export const studyTracksBlockSchema = z.object({
  ...base,
  type: z.literal("study_tracks"),
  tracks: z.array(studyTrackSchema).length(4),
});

export const cmsBlockSchema = z.discriminatedUnion("type", [
  heroBlockSchema,
  richTextBlockSchema,
  imageBlockSchema,
  listBlockSchema,
  ctaBlockSchema,
  heroCarouselBlockSchema,
  studyTracksBlockSchema,
]);

export const cmsBlockDocumentSchema = z.object({
  version: z.literal(BLOCK_VERSION),
  blocks: z.array(cmsBlockSchema).max(60),
});

export type CmsBlock = z.infer<typeof cmsBlockSchema>;
export type CmsBlockType = CmsBlock["type"];
export type CmsBlockDocument = z.infer<typeof cmsBlockDocumentSchema>;

export const BLOCK_TYPES: CmsBlockType[] = [
  "hero",
  "hero_carousel",
  "study_tracks",
  "rich_text",
  "image",
  "list",
  "cta",
];

export const EMPTY_DOCUMENT: CmsBlockDocument = { version: BLOCK_VERSION, blocks: [] };

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** A valid, empty instance of each block type, used by the editor's "add". */
export function makeBlock(type: CmsBlockType): CmsBlock {
  const id = newId();
  switch (type) {
    case "hero":
      return {
        id,
        type: "hero",
        eyebrow_ar: "",
        eyebrow_en: "",
        title_ar: "",
        title_en: "",
        subtitle_ar: "",
        subtitle_en: "",
        media_id: null,
      };
    case "rich_text":
      return { id, type: "rich_text", heading_ar: "", heading_en: "", body_ar: "", body_en: "" };
    case "hero_carousel":
      return {
        id,
        type: "hero_carousel",
        slides: [
          {
            id: newId(),
            media_id: null,
            title_ar: "",
            title_en: "",
            subtitle_ar: "",
            subtitle_en: "",
          },
        ],
      };
    case "study_tracks":
      return {
        id,
        type: "study_tracks",
        tracks: (["diploma", "bachelor", "master", "doctorate"] as const).map((track) => ({
          id: track,
          media_id: null,
          items: [
            {
              id: newId(),
              name_ar: "",
              name_en: "",
              credits_ar: "",
              credits_en: "",
              duration_ar: "",
              duration_en: "",
              note_ar: "",
              note_en: "",
            },
          ],
        })),
      };
    case "image":
      return { id, type: "image", media_id: "", layout: "full" } as CmsBlock;
    case "list":
      return { id, type: "list", heading_ar: "", heading_en: "", items: [] };
    case "cta":
      return {
        id,
        type: "cta",
        title_ar: "",
        title_en: "",
        label_ar: "",
        label_en: "",
        href: "/",
      };
  }
}

/**
 * Reads an unknown JSONB value into a document, tolerating legacy/empty rows.
 * Never throws: an unreadable document renders as "no blocks" rather than
 * breaking a public page.
 */
export function parseDocument(value: unknown): CmsBlockDocument {
  const parsed = cmsBlockDocumentSchema.safeParse(value);
  return parsed.success ? parsed.data : EMPTY_DOCUMENT;
}

/** Every media asset referenced by a document, in document order. */
export function referencedMediaIds(doc: CmsBlockDocument): string[] {
  const ids = doc.blocks
    .flatMap((block) => {
      if (block.type === "hero_carousel") return block.slides.map((slide) => slide.media_id);
      if (block.type === "study_tracks") return block.tracks.map((track) => track.media_id);
      return "media_id" in block ? [block.media_id] : [];
    })
    .filter((value): value is string => typeof value === "string" && value.length > 0);
  return Array.from(new Set(ids));
}

export function blockOfType<T extends CmsBlockType>(value: unknown, type: T) {
  return parseDocument(value).blocks.find(
    (block): block is Extract<CmsBlock, { type: T }> => block.type === type,
  );
}
