/* eslint-disable @typescript-eslint/no-explicit-any -- untyped gateway/DB payloads, validated at the boundary */
/**
 * ShamCash webhook (callbackUrl). Public because the gateway calls it without a
 * session, so it authenticates the caller itself:
 *
 * 1. Body is `{ encData }`, a Direct JWE (A256GCM) sealed with our secret key.
 *    A forged or tampered body fails the GCM tag check -> 401.
 * 2. `exp` claim is enforced, so a captured callback cannot be replayed later.
 * 3. Each (billNo, statusId, tranId) event is recorded once; retries answer 200.
 * 4. Before money is recorded the bill is re-read from ShamCash (getBillInfo)
 *    and its amount checked against our attempt.
 * 5. Settlement goes only through the advisory-locked `settle_payment_attempt`.
 */
import { createFileRoute } from "@tanstack/react-router";

import { onlinePaymentsEnabled } from "@/lib/feature-flags";
import { logError } from "@/lib/log.server";

const MAX_BODY = 32_000;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const Route = createFileRoute("/api/public/payments/shamcash")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!onlinePaymentsEnabled) return json({ ok: false, error: "provider_disabled" }, 503);

        const { shamcashGateway } = await import("@/lib/payment-gateways/shamcash.server");
        const { GatewayError } = await import("@/lib/payment-gateways/types");
        if (!shamcashGateway.isConfigured()) {
          logError({
            event: "payments.shamcash_not_configured",
            route: "/api/public/payments/shamcash",
          });
          return json({ ok: false, error: "not_configured" }, 503);
        }

        const raw = await request.text();
        if (raw.length > MAX_BODY) return json({ ok: false, error: "invalid_body" }, 413);

        let event: Awaited<ReturnType<typeof shamcashGateway.parseWebhook>>;
        try {
          event = await shamcashGateway.parseWebhook(raw);
        } catch (err) {
          const code = err instanceof GatewayError ? err.code : "invalid_body";
          return json({ ok: false, error: code }, code === "invalid_signature" ? 401 : 400);
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const db = supabaseAdmin as any;

        const { error: dedupeError } = await db.from("payment_webhook_events").insert({
          provider_code: "shamcash",
          event_ref: event.eventId,
          provider_ref: event.reference,
          signature_verified: true,
          payload: event.raw,
        });
        if (dedupeError && dedupeError.code !== "23505") {
          logError({
            event: "payments.shamcash_event_store_failed",
            route: "/api/public/payments/shamcash",
            detail: dedupeError,
          });
          return json({ ok: false, error: "temporarily_unavailable" }, 503);
        }
        if (dedupeError) {
          // Already recorded. If the first delivery failed mid-way, the
          // reconciler settles it from getBillInfo; answer 200 so retries stop.
          return json({ ok: true, duplicate: true });
        }

        const { verifyAndSettle } = await import("@/lib/payments.server");
        let result: unknown;
        try {
          result = event.status
            ? await verifyAndSettle("shamcash", event.reference, "webhook")
            : { ok: true, reason: "non_terminal" };
        } catch (error) {
          logError({
            event: "payments.shamcash_settlement_failed",
            route: "/api/public/payments/shamcash",
            detail: error,
          });
          await db
            .from("payment_webhook_events")
            .update({ result: "error", processed_at: new Date().toISOString() })
            .eq("provider_code", "shamcash")
            .eq("event_ref", event.eventId);
          // 200 anyway: the event is stored and the reconciler will settle it.
          return json({ ok: true, deferred: true });
        }

        await db
          .from("payment_webhook_events")
          .update({
            result: JSON.stringify(result).slice(0, 500),
            processed_at: new Date().toISOString(),
          })
          .eq("provider_code", "shamcash")
          .eq("event_ref", event.eventId);

        return json({ ok: true });
      },
    },
  },
});
