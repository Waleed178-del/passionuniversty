/**
 * ShamCash payment callback.
 *
 * Lives under `/api/public/*` because the gateway calls it without a session,
 * so the handler is responsible for its own security:
 *
 * 1. HMAC-SHA256 signature over `<timestamp>.<raw body>` with a shared secret,
 *    compared in constant time.
 * 2. A freshness window on the signed timestamp, so a captured callback cannot
 *    be replayed later.
 * 3. A unique event reference, so a retried callback is recorded once.
 * 4. Settlement only through `settle_payment_attempt`, which holds an advisory
 *    lock on the gateway reference.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { z } from "zod";

import { isFreshTimestamp, mapGatewayStatus, signaturePayload } from "@/lib/payments";
import { onlinePaymentsEnabled } from "@/lib/feature-flags";
import { logError } from "@/lib/log.server";

const CallbackBody = z.object({
  event_id: z.string().trim().min(4).max(200),
  transaction_ref: z.string().trim().min(4).max(200),
  status: z.string().trim().min(2).max(40),
  amount: z.coerce.number().min(0).optional(),
  currency: z.string().trim().max(8).optional(),
  failure_reason: z.string().trim().max(300).nullish(),
});

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function signatureMatches(secret: string, timestamp: string, raw: string, provided: string) {
  const expected = createHmac("sha256", secret)
    .update(signaturePayload(timestamp, raw))
    .digest("hex");
  const a = Buffer.from(provided.trim().toLowerCase());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export const Route = createFileRoute("/api/public/payments/shamcash")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        // Frozen integration: answer 503 before touching the database or the
        // secret, so probes and leftover gateway retries are cheap and quiet.
        if (!onlinePaymentsEnabled) {
          return json({ ok: false, error: "provider_disabled" }, 503);
        }

        const secret = process.env["SHAMCASH_WEBHOOK_SECRET"];
        if (!secret) {
          logError({
            event: "payments.shamcash_secret_missing",
            route: "/api/public/payments/shamcash",
          });
          return json({ ok: false, error: "not_configured" }, 503);
        }

        const signature = request.headers.get("x-shamcash-signature") ?? "";
        const timestamp = request.headers.get("x-shamcash-timestamp") ?? "";
        const raw = await request.text();

        if (!signature || !timestamp || !isFreshTimestamp(timestamp)) {
          return json({ ok: false, error: "invalid_signature" }, 401);
        }
        if (!signatureMatches(secret, timestamp, raw, signature)) {
          return json({ ok: false, error: "invalid_signature" }, 401);
        }

        let parsedBody: unknown;
        try {
          parsedBody = JSON.parse(raw);
        } catch {
          return json({ ok: false, error: "invalid_body" }, 400);
        }
        const parsed = CallbackBody.safeParse(parsedBody);
        if (!parsed.success) return json({ ok: false, error: "invalid_body" }, 400);

        const status = mapGatewayStatus(parsed.data.status);
        if (!status) return json({ ok: false, error: "unknown_status" }, 400);

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Dedupe: the unique index on (provider_code, event_ref) rejects retries.
        const { error: dedupeError } = await supabaseAdmin.from("payment_webhook_events").insert({
          provider_code: "shamcash",
          event_ref: parsed.data.event_id,
          provider_ref: parsed.data.transaction_ref,
          signature_verified: true,
          payload: parsed.data as never,
        });
        if (dedupeError) return json({ ok: true, duplicate: true });

        const { settle } = await import("@/lib/payments.server");
        let result: Record<string, unknown>;
        try {
          result = await settle(
            parsed.data.transaction_ref,
            status,
            parsed.data as unknown as Record<string, unknown>,
            parsed.data.failure_reason ?? null,
          );
        } catch (error) {
          logError({
            event: "payments.shamcash_settlement_failed",
            route: "/api/public/payments/shamcash",
            detail: error,
          });
          await supabaseAdmin
            .from("payment_webhook_events")
            .update({ result: "error", processed_at: new Date().toISOString() })
            .eq("provider_code", "shamcash")
            .eq("event_ref", parsed.data.event_id);
          return json({ ok: false, error: "settlement_failed" }, 500);
        }

        await supabaseAdmin
          .from("payment_webhook_events")
          .update({
            result: JSON.stringify(result).slice(0, 500),
            processed_at: new Date().toISOString(),
          })
          .eq("provider_code", "shamcash")
          .eq("event_ref", parsed.data.event_id);

        return json({ ok: true, result });
      },
    },
  },
});
