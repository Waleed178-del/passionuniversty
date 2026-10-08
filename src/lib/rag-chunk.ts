/**
 * Pure text preparation for the in-project RAG index.
 *
 * Kept free of server imports so the chunking rules can be unit-tested and
 * reasoned about without a database or an AI gateway.
 */

/** Roughly 800 tokens of Arabic/English prose. */
export const CHUNK_CHARS = 2400;
export const CHUNK_OVERLAP = 300;

/** Collapses control characters and excess blank space without losing paragraphs. */
export function normalizeDocumentText(input: string): string {
  return input
    .replace(/\u0000/g // eslint-disable-line no-control-regex, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Splits text on paragraph boundaries where possible, falling back to a hard
 * cut, and carries an overlap so a sentence spanning two chunks stays findable.
 */
export function chunkText(input: string, size = CHUNK_CHARS, overlap = CHUNK_OVERLAP): string[] {
  const text = normalizeDocumentText(input);
  if (!text) return [];
  if (text.length <= size) return [text];

  const chunks: string[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    let end = Math.min(cursor + size, text.length);
    if (end < text.length) {
      // Prefer a paragraph break, then a sentence end, inside the last third.
      const window = text.slice(cursor, end);
      const floor = Math.floor(size * 0.6);
      const para = window.lastIndexOf("\n\n");
      const sentence = Math.max(
        window.lastIndexOf(". "),
        window.lastIndexOf("۔ "),
        window.lastIndexOf("؟ "),
        window.lastIndexOf("! "),
      );
      if (para >= floor) end = cursor + para;
      else if (sentence >= floor) end = cursor + sentence + 1;
    }
    const piece = text.slice(cursor, end).trim();
    if (piece) chunks.push(piece);
    if (end >= text.length) break;
    // Never advance past `end`, otherwise a chunk shortened to a paragraph
    // boundary would leave a gap in the indexed text.
    const next = end - overlap;
    cursor = next > cursor ? next : end;
  }

  return chunks;
}

/** Plain-text extraction for the formats the Worker runtime can handle. */
export function isSupportedTextType(contentType: string, filename: string): boolean {
  const name = filename.toLowerCase();
  return (
    contentType.startsWith("text/") ||
    contentType === "application/json" ||
    /\.(txt|md|markdown|csv|json|html?|xml)$/.test(name)
  );
}
