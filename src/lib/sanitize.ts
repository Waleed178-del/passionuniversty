/**
 * Single sanitization policy for rich text coming from users or the CMS.
 *
 * Used both on write (CMS editor) and on render (`<RichText />`). The AI
 * function's `sanitizeTurn` is a different job — prompt-injection defence on
 * model input — and stays where it is.
 */
import { defaultSchema } from "rehype-sanitize";

/** Allowlist: basic formatting only. No script/style/iframe, no event handlers. */
export const richTextSchema = {
  ...defaultSchema,
  tagNames: [
    "p",
    "br",
    "strong",
    "em",
    "u",
    "s",
    "blockquote",
    "code",
    "pre",
    "ul",
    "ol",
    "li",
    "h1",
    "h2",
    "h3",
    "h4",
    "a",
    "hr",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "img",
    "span",
    "div",
  ],
  attributes: {
    ...defaultSchema.attributes,
    a: [["href"], ["title"], ["target"], ["rel"]],
    img: [["src"], ["alt"], ["title"]],
    span: [],
    div: [],
    "*": [],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: ["http", "https", "mailto", "tel"],
    src: ["http", "https"],
  },
  clobberPrefix: "rt-",
};

const DANGEROUS_TAGS = /<\/?\s*(script|style|iframe|object|embed|form|link|meta|base)\b[^>]*>/gi;
const EVENT_ATTRS = /\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const DANGEROUS_URLS = /(href|src)\s*=\s*("|')?\s*(javascript|data|vbscript):/gi;

/**
 * Strips executable markup from a rich-text string. Applied before persisting
 * CMS/knowledge-base bodies so stored content is already clean, in addition to
 * the render-time sanitizer.
 */
export function sanitizeRichText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(DANGEROUS_TAGS, "")
    .replace(EVENT_ATTRS, "")
    .replace(DANGEROUS_URLS, "$1=$2#")
    .trim();
}

/** Plain-text projection for previews, meta descriptions and list snippets. */
export function richTextToPlain(value: string | null | undefined, max = 240): string {
  const text = sanitizeRichText(value)
    .replace(/<[^>]+>/g, " ")
    .replace(/[*_#>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
