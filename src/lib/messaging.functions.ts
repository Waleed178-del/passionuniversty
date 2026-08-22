/** Messaging server functions. Thin wrappers only. */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode } from "@/lib/server-errors";

const EmailInput = z.object({ email: z.string().min(3).max(320) });

export const findChatParticipant = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => {
    const parsed = EmailInput.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context, data }) => {
    const { findParticipantByEmail } = await import("@/lib/messaging.server");
    const participant = await findParticipantByEmail({ userId: context.userId }, data.email);
    return { participant };
  });
