import { supabase } from "@/integrations/supabase/client";

/**
 * Every realtime subscription in this app must go through this helper.
 *
 * Security: the app relies exclusively on `postgres_changes`, whose payloads are
 * filtered by the RLS policies of the source table, so a subscriber can only ever
 * receive rows it is already allowed to read. Broadcast and Presence are
 * deliberately NOT used: those transports carry client-authored payloads on a
 * topic name, and topic authorisation would have to be modelled separately
 * (`realtime.messages` policies). Disabling them here — and keeping channels
 * public/non-private — keeps the trust boundary in one place: table RLS.
 *
 * If a feature ever genuinely needs Broadcast or Presence, add topic-scoped
 * authorisation for private channels first, then extend this helper; do not call
 * `supabase.channel()` directly elsewhere.
 */
export function createChangesChannel(name: string) {
  return supabase.channel(name, {
    config: {
      // no client-authored fan-out on this channel
      broadcast: { self: false, ack: false },
      // no shared presence state on this channel
      presence: { key: "" },
      private: false,
    },
  });
}

export function removeChannel(channel: ReturnType<typeof createChangesChannel>) {
  void supabase.removeChannel(channel);
}
