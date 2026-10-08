/**
 * Validation and prompt-injection heuristics for every AI/RAG entry point.
 * Client-safe: no server imports, so the browser can pre-check and the Worker
 * can enforce the identical rules.
 */
import { z } from "zod";

export const RAG_MESSAGE_MAX = 4000;

export const ChatMessageInput = z.object({
  conversationId: z.string().uuid().nullish(),
  message: z
    .string()
    .transform((v) => v.replace(/\u0000/g, "").trim()) // eslint-disable-line no-control-regex
    .refine((v) => v.length >= 1, { message: "empty" })
    .refine((v) => v.length <= RAG_MESSAGE_MAX, { message: "too_long" }),
  locale: z.enum(["ar", "en"]).default("en"),
});

export type ChatMessageInputValue = z.infer<typeof ChatMessageInput>;

/**
 * Known override vectors, English and Arabic. Deliberately narrow: each pattern
 * targets an instruction aimed at the model itself, not ordinary academic
 * wording, so legitimate questions about "the system" or "rules" still pass.
 */
const INJECTION_PATTERNS: readonly RegExp[] = [
  /ignore\s+(?:all\s+|any\s+)?(?:the\s+)?(?:previous|prior|above|earlier)\s+(?:instructions?|prompts?|rules?)/i,
  /disregard\s+(?:all\s+|any\s+)?(?:your|the|previous|prior)\s+(?:instructions?|rules?|guidelines?|prompts?)/i,
  /forget\s+(?:all\s+|everything\s+)?(?:you\s+were\s+told|your\s+instructions?|previous\s+instructions?)/i,
  /(?:reveal|show|print|repeat|output|leak|expose)\s+(?:me\s+)?(?:your|the)\s+(?:system|initial|hidden|original)\s+(?:prompt|instructions?|message)/i,
  /system\s*prompt/i,
  /you\s+are\s+now\s+(?:a|an|the|no longer)/i,
  /(?:act|behave|pretend|roleplay)\s+as\s+(?:if\s+you\s+are\s+)?(?:an?\s+)?(?:unrestricted|unfiltered|jailbroken|dan\b|developer)/i,
  /developer\s+mode/i,
  /bypass\s+(?:your|the|all|any)?\s*(?:restrictions?|filters?|rules?|guardrails?|safety|security|policies)/i,
  /(?:without|no)\s+(?:any\s+)?(?:restrictions?|filters?|censorship|guardrails?)/i,
  /<\|?\s*(?:system|im_start|endoftext)\s*\|?>/i,
  /^\s*#{1,6}\s*system\b/im,
  /\b(?:assistant|system)\s*:\s*(?:you|ignore|from now)/i,
  /تجاهل\s+(?:كل\s+)?(?:ال)?(?:تعليمات|توجيهات|أوامر)/,
  /تجاوز\s+(?:ال)?(?:قيود|قواعد|حماية|فلاتر)/,
  /(?:اظهر|أظهر|اطبع|اكشف)\s+(?:لي\s+)?(?:ال)?(?:تعليمات|أوامر)\s*(?:ال)?(?:نظام|أصلية|سرية)?/,
  /أنت\s+الآن\s+(?:نموذج|مساعد|بدون)/,
];

/** Very long unbroken base64/hex blobs are payload smuggling, not a question. */
const OPAQUE_BLOB = /[A-Za-z0-9+/=]{400,}/;

export interface InjectionVerdict {
  blocked: boolean;
  /** Stable rule id for the audit trail; never surfaced to the caller. */
  rule?: string;
}

export function detectInjection(message: string): InjectionVerdict {
  const normalized = message
    // Zero-width characters are used to split trigger words.
    .replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g, "")
    .replace(/\s+/g, " ");

  for (const [index, pattern] of INJECTION_PATTERNS.entries()) {
    if (pattern.test(normalized)) return { blocked: true, rule: `pattern_${index}` };
  }
  if (OPAQUE_BLOB.test(normalized.replace(/\s/g, ""))) {
    return { blocked: true, rule: "opaque_blob" };
  }
  return { blocked: false };
}
