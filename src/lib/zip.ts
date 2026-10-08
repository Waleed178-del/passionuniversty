/**
 * Client-side ZIP bundling for exported documents.
 *
 * Zipping happens in the browser on purpose: the PDFs are already rendered one
 * by one by the server, so bundling here avoids holding every document in the
 * worker's memory at once. `fflate` is pure JS and needs no WASM.
 */
import { zipSync, strToU8 } from "fflate";

export type ZipEntry = { filename: string; base64?: string; text?: string };

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Keeps names unique so a repeated document number cannot silently overwrite. */
function uniqueName(taken: Set<string>, filename: string): string {
  if (!taken.has(filename)) {
    taken.add(filename);
    return filename;
  }
  const dot = filename.lastIndexOf(".");
  const stem = dot > 0 ? filename.slice(0, dot) : filename;
  const ext = dot > 0 ? filename.slice(dot) : "";
  let n = 2;
  let candidate = `${stem} (${n})${ext}`;
  while (taken.has(candidate)) {
    n += 1;
    candidate = `${stem} (${n})${ext}`;
  }
  taken.add(candidate);
  return candidate;
}

export function buildZip(entries: ZipEntry[]): Uint8Array {
  const files: Record<string, Uint8Array> = {};
  const taken = new Set<string>();
  for (const entry of entries) {
    const name = uniqueName(taken, entry.filename);
    files[name] =
      entry.base64 !== undefined
        ? base64ToBytes(entry.base64)
        : strToU8(`\uFEFF${entry.text ?? ""}`);
  }
  // PDFs are already compressed; level 6 is a good middle ground for the CSV.
  return zipSync(files, { level: 6 });
}

export function downloadZip(entries: ZipEntry[], filename: string) {
  const bytes = buildZip(entries);
  const url = URL.createObjectURL(
    new Blob([bytes as unknown as BlobPart], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
