/**
 * Audited database access for the browser client.
 *
 * `db("programs").insert(...)` behaves exactly like
 * `supabase.from("programs").insert(...)` — same chaining, same result shape —
 * but awaiting the query also writes one `audit_log` row through the
 * server-side `recordAudit` function. That keeps the audit trail complete
 * without every call site having to remember it.
 *
 * Reads are untouched: only insert / update / upsert / delete are audited.
 */
import { supabase } from "@/integrations/supabase/client";
import { auditedMutation, type AuditOp } from "@/lib/audited-mutation";

type AnyBuilder = Record<string, unknown> & PromiseLike<unknown>;

/**
 * Wraps a Postgrest builder so the audit entry is written when (and only when)
 * the query is actually awaited and succeeded. Chained calls such as
 * `.eq(...).select().single()` return builders too, so they are re-wrapped.
 */
function wrapBuilder(builder: AnyBuilder, entity: string, op: AuditOp): AnyBuilder {
  return new Proxy(builder, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver);

      if (prop === "then") {
        return (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
          auditedMutation(
            { entity, op },
            () => Promise.resolve(target as PromiseLike<unknown>),
            (result) => {
              const data = (result as { data?: unknown })?.data;
              const row = Array.isArray(data) ? data[0] : data;
              const id = (row as { id?: unknown } | null | undefined)?.id;
              return typeof id === "string" ? id : null;
            },
          ).then(onFulfilled, onRejected);
      }

      if (typeof value === "function") {
        return (...args: unknown[]) => {
          const next = (value as (...a: unknown[]) => unknown).apply(target, args);
          return next && typeof next === "object" && "then" in (next as object)
            ? wrapBuilder(next as AnyBuilder, entity, op)
            : next;
        };
      }

      return value;
    },
  });
}

type TableName = keyof Database["public"]["Tables"] & string;

/**
 * Audited replacement for `supabase.from(table)`. Types are preserved exactly,
 * so call sites keep full inference on rows and payloads.
 */
export function db<T extends TableName>(table: T) {
  const from = supabase.from(table);
  const raw = from as unknown as Record<string, (...args: unknown[]) => AnyBuilder>;

  const audited: Record<string, (...args: unknown[]) => AnyBuilder> = {
    insert: (...args) => wrapBuilder(raw.insert!(...args), table, "create"),
    upsert: (...args) => wrapBuilder(raw.upsert!(...args), table, "update"),
    update: (...args) => wrapBuilder(raw.update!(...args), table, "update"),
    delete: (...args) => wrapBuilder(raw.delete!(...args), table, "delete"),
  };

  return new Proxy(from as object, {
    get(target, prop, receiver) {
      const override = typeof prop === "string" ? audited[prop] : undefined;
      if (override) return override;
      const value = Reflect.get(target, prop, receiver);
      return typeof value === "function" ? value.bind(target) : value;
    },
  }) as typeof from;
}

