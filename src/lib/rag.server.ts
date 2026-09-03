/**
 * Server-only enforcement of the RAG pre-flight filter. Every AI pathway runs
 * through `assertSafeChatInput` before a single token reaches the RAG service or
 * the Lovable AI Gateway.
 */
import { ChatMessageInput, detectInjection, type ChatMessageInputValue } from "@/lib/rag.schemas";
import { ErrorCode, fail } from "@/lib/server-errors";
import { logError } from "@/lib/log.server";

/** Records a blocked attempt against the actor, with a truncated excerpt only. */
export async function recordInjectionAttempt(
  userId: string | null,
  rule: string,
  message: string,
): Promise<void> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("audit_log").insert({
      actor_id: userId,
      action: "ai.injection_blocked",
      entity: "ai_usage",
      entity_id: null,
      metadata: { rule, excerpt: message.slice(0, 280), length: message.length } as never,
    });
  } catch (error) {
    // An audit failure must never let the attempt through, nor mask the block.
    logError({ event: "ai.injection_blocked_audit_failed", detail: error });
  }
}

/**
 * Validates and screens a chat message. Throws `ErrorCode.INVALID_INPUT` for
 * both malformed input and detected injection attempts, so the caller learns
 * nothing about which rule fired.
 */
export async function assertSafeChatInput(
  input: unknown,
  userId: string | null,
): Promise<ChatMessageInputValue> {
  const parsed = ChatMessageInput.safeParse(input);
  if (!parsed.success) fail(ErrorCode.INVALID_INPUT, parsed.error.issues);

  const verdict = detectInjection(parsed.data.message);
  if (verdict.blocked) {
    await recordInjectionAttempt(userId, verdict.rule ?? "unknown", parsed.data.message);
    throw new Error(ErrorCode.INVALID_INPUT);
  }

  return parsed.data;
}
