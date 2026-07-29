import { supabase } from "@/integrations/supabase/client";

export const MEDIA_BUCKET = "media";
export const DOCS_BUCKET = "private-docs";

const REF = "::";

/** A storage reference looks like `bucket::path/to/file.png`. */
export function isStorageRef(value: string | null | undefined): boolean {
  return !!value && value.includes(REF) && !value.startsWith("http");
}

export function parseStorageRef(value: string): { bucket: string; path: string } | null {
  if (!isStorageRef(value)) return null;
  const i = value.indexOf(REF);
  return { bucket: value.slice(0, i), path: value.slice(i + REF.length) };
}

export function makeStorageRef(bucket: string, path: string) {
  return `${bucket}${REF}${path}`;
}

function sanitize(name: string) {
  return name.replace(/[^\w.\-]+/g, "_").slice(-90);
}

/** Uploads a file and returns a storage reference string to persist in the DB. */
export async function uploadFile(
  bucket: string,
  file: File,
  folder: string,
): Promise<string> {
  const path = `${folder}/${Date.now()}-${sanitize(file.name)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return makeStorageRef(bucket, path);
}

/** Resolves a stored value (storage ref or plain URL) into an openable URL. */
export async function resolveFileUrl(value: string): Promise<string | null> {
  const ref = parseStorageRef(value);
  if (!ref) return value || null;
  const { data, error } = await supabase.storage
    .from(ref.bucket)
    .createSignedUrl(ref.path, 60 * 60);
  if (error) return null;
  return data.signedUrl;
}

export function displayFileName(value: string): string {
  const ref = parseStorageRef(value);
  const raw = ref ? ref.path : value;
  return raw.split("/").pop() ?? raw;
}
