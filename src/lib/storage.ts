import { supabase } from "@/integrations/supabase/client";
import { guardUpload } from "@/lib/rate-limit.functions";

export const MEDIA_BUCKET = "media";
export const DOCS_BUCKET = "private-docs";
/** Profile pictures: readable by any signed-in user, writable only by the owner. */
export const AVATAR_BUCKET = "avatars";
/** Assignment submissions: owner + graders only. */
export const SUBMISSION_BUCKET = "submissions";

/** Server-enforced ceiling; also checked in the browser for fast feedback. */
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export const ALLOWED_UPLOAD_MIME = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
  "video/mp4",
];

export function isAllowedUploadType(type: string): boolean {
  return ALLOWED_UPLOAD_MIME.includes(type);
}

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
  return name.replace(/[^\w.-]+/g, "_").slice(-90);
}

/**
 * Uploads a file and returns a storage reference string to persist in the DB.
 * Every upload surface in the app goes through here, so the server-side upload
 * allowance (file count + total bytes per user) is enforced exactly once.
 */
export async function uploadFile(bucket: string, file: File, folder: string): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }
  if (file.type && !isAllowedUploadType(file.type)) {
    throw new Error("FILE_TYPE_NOT_ALLOWED");
  }
  try {
    await guardUpload({ data: { bucket, bytes: file.size } });
  } catch (e) {
    if (e instanceof Error && e.message.includes("rate_limited")) {
      throw new Error("UPLOAD_RATE_LIMITED");
    }
    throw e;
  }
  // randomUUID avoids collisions between two concurrent uploads of the same file.
  const unique =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const path = `${folder}/${unique}-${sanitize(file.name)}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type || undefined,
  });
  if (error) {
    // Storage RLS rejects a path whose first folder segment is not the caller's
    // user id; surface that as a distinct code instead of a generic failure.
    const msg = error.message ?? "";
    if (/row-level security|Unauthorized|403/i.test(msg)) {
      // Audit the denial so repeated attempts against the media bucket are
      // visible to staff instead of failing silently in the browser.
      const { reportMediaDenied } = await import("@/lib/security-events");
      void reportMediaDenied({
        operation: "insert",
        bucket,
        path,
        reason: bucket === MEDIA_BUCKET ? "storage_policy_denied" : "bucket_policy_denied",
      });
      throw new Error("UPLOAD_NOT_PERMITTED");
    }
    throw error;
  }
  return makeStorageRef(bucket, path);
}

/**
 * Removes a stored object. Used both to clean up after a failed DB write and
 * when the owning DB row is deleted, so storage never keeps orphans.
 */
export async function deleteStoredFile(value: string): Promise<void> {
  const ref = parseStorageRef(value);
  if (!ref) return;
  const { error } = await supabase.storage.from(ref.bucket).remove([ref.path]);
  if (error && /row-level security|Unauthorized|403/i.test(error.message ?? "")) {
    const { reportMediaDenied } = await import("@/lib/security-events");
    void reportMediaDenied({
      operation: "delete",
      bucket: ref.bucket,
      path: ref.path,
      reason: "storage_policy_denied",
    });
    throw new Error("DELETE_NOT_PERMITTED");
  }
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
