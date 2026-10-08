/**
 * ShamCash "Direct JWE" (alg=dir, enc=A256GCM) per the E-Payment spec §5.
 * WebCrypto only, so it runs unchanged on the Worker runtime, Node and tests.
 */
const HEADER = { alg: "dir", enc: "A256GCM", cty: "json" };
const enc = new TextEncoder();
const dec = new TextDecoder();

function toB64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64(input: string): Uint8Array {
  const norm = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = norm + "=".repeat((4 - (norm.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function importKey(secretKeyB64: string, usage: KeyUsage): Promise<CryptoKey> {
  const raw = fromB64(secretKeyB64);
  if (raw.length !== 32) throw new Error("shamcash_secret_key_must_be_32_bytes");
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, [usage]);
}

/** Encrypts `claims` adding `iat`/`exp` (5-minute lifetime, spec recommendation). */
export async function encryptPayload(
  secretKeyB64: string,
  claims: Record<string, unknown>,
  nowMs: number = Date.now(),
): Promise<string> {
  const key = await importKey(secretKeyB64, "encrypt");
  const header = toB64Url(enc.encode(JSON.stringify(HEADER)));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iat = Math.floor(nowMs / 1000);
  const plaintext = enc.encode(JSON.stringify({ ...claims, iat, exp: iat + 300 }));
  const sealed = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: enc.encode(header), tagLength: 128 },
      key,
      plaintext,
    ),
  );
  const ct = sealed.slice(0, sealed.length - 16);
  const tag = sealed.slice(sealed.length - 16);
  return `${header}..${toB64Url(iv)}.${toB64Url(ct)}.${toB64Url(tag)}`;
}

export class JweError extends Error {}

/**
 * Decrypts and authenticates a token, then enforces `exp` (replay window).
 * Any tampering fails the GCM tag check and throws.
 */
export async function decryptPayload(
  secretKeyB64: string,
  token: string,
  nowMs: number = Date.now(),
  clockSkewSeconds = 60,
): Promise<Record<string, unknown>> {
  const parts = token.split(".");
  if (parts.length !== 5 || parts[1] !== "") throw new JweError("malformed_token");
  const [header, , ivB64, ctB64, tagB64] = parts;
  let parsedHeader: Record<string, unknown>;
  try {
    parsedHeader = JSON.parse(dec.decode(fromB64(header)));
  } catch {
    throw new JweError("malformed_header");
  }
  if (parsedHeader.alg !== "dir" || parsedHeader.enc !== "A256GCM") {
    throw new JweError("unsupported_algorithm");
  }
  const iv = fromB64(ivB64);
  const tag = fromB64(tagB64);
  if (iv.length !== 12 || tag.length !== 16) throw new JweError("malformed_token");
  const ct = fromB64(ctB64);
  const sealed = new Uint8Array(ct.length + 16);
  sealed.set(ct);
  sealed.set(tag, ct.length);
  const key = await importKey(secretKeyB64, "decrypt");
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: iv as BufferSource,
        additionalData: enc.encode(header),
        tagLength: 128,
      },
      key,
      sealed as BufferSource,
    );
  } catch {
    throw new JweError("authentication_failed");
  }
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(dec.decode(plain));
  } catch {
    throw new JweError("malformed_payload");
  }
  const now = Math.floor(nowMs / 1000);
  const exp = Number(claims.exp);
  const iat = Number(claims.iat);
  if (!Number.isFinite(exp) || now > exp + clockSkewSeconds) throw new JweError("expired");
  if (Number.isFinite(iat) && iat > now + clockSkewSeconds) throw new JweError("issued_in_future");
  return claims;
}
