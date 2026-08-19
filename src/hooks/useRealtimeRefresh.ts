import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { assertSubscriptionAllowed, createChangesChannel, removeChannel } from "@/lib/realtime";

type Watch = {
  /** Table to listen to (must be in the realtime publication). */
  table: string;
  /** Query keys to invalidate when a change lands. */
  invalidate: unknown[][];
  /** Optional `column=eq.value` style filter passed to Postgres changes. */
  filter?: string;
};

/**
 * Subscribes to Postgres changes for a set of tables and invalidates the
 * matching React Query keys, so a page reflects writes made by other users
 * (a registrar approving a request, a teacher releasing a grade) without a
 * manual refresh.
 *
 * One channel per hook instance, torn down on unmount — never subscribe at
 * component scope, which would leak a socket per render.
 */
export function useRealtimeRefresh(channelName: string, watches: Watch[], enabled = true) {
  // Serialised so the effect re-subscribes only when the watch set truly changes.
  const signature = JSON.stringify(watches.map((w) => [w.table, w.filter, w.invalidate]));
  const qc = useQueryClient();

  useEffect(() => {
    if (!enabled || watches.length === 0) return;
    const parsed: Watch[] = JSON.parse(signature).map(
      ([table, filter, invalidate]: [string, string | undefined, unknown[][]]) => ({
        table,
        filter,
        invalidate,
      }),
    );

    const channelId = `rt-${channelName}`;
    // Tables outside the realtime allowlist are refused and audited instead of
    // opening a socket that could stream rows the viewer must not see.
    const allowed = parsed.filter((w) => assertSubscriptionAllowed(channelId, w.table));
    if (allowed.length === 0) return;

    let channel = createChangesChannel(channelId);
    for (const w of allowed) {
      channel = channel.on(
        "postgres_changes" as never,
        {
          event: "*",
          schema: "public",
          table: w.table,
          ...(w.filter ? { filter: w.filter } : {}),
        } as never,
        () => {
          for (const key of w.invalidate) qc.invalidateQueries({ queryKey: key });
        },
      );
    }
    channel.subscribe();

    return () => {
      removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channelName, signature, enabled, qc]);
}
