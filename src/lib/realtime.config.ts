import type { ChannelConfig } from "@/lib/realtime-guards";

/**
 * The one channel configuration every subscription uses: no client-authored
 * broadcast, no shared presence state, never a private channel. Kept in its own
 * module so the guard tests can assert it without importing the browser client.
 */
export const CHANNEL_CONFIG: Required<ChannelConfig> = {
  broadcast: { self: false, ack: false },
  presence: { key: "" },
  private: false,
};
