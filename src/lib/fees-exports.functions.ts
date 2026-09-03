/**
 * Fees export history and saved filter presets.
 *
 * Every PDF/ZIP/CSV download and every emailed billing document is recorded in
 * `fee_export_log` so finance can answer "who took this data out of the system
 * and with which filters". Writes are attributed server-side to the caller —
 * the browser can never claim another actor. Presets are per-user scratch state
 * guarded by RLS.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ErrorCode, fail } from "@/lib/server-errors";

type Ctx = { supabase: any; userId: string };

const LogInput = z.object({
  action: z.enum(["pdf_download", "zip_download", "csv_export", "email"]),
  scope: z.enum(["invoice", "receipt", "mixed", "fees"]),
  // Filters are free-form on purpose: the screen evolves, the audit trail keeps
  // whatever narrowed the export at the time.
  filters: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
    .default({}),
  documentIds: z.array(z.string().uuid()).max(500).default([]),
  documentNumbers: z.array(z.string().max(60)).max(500).default([]),
  documentCount: z.number().int().min(0).max(5000),
  succeededCount: z.number().int().min(0).max(5000).default(0),
  failedCount: z.number().int().min(0).max(5000).default(0),
  status: z.enum(["success", "partial", "failed"]),
  recipient: z.string().max(200).optional(),
  detail: z.string().max(500).optional(),
});

/** Records one export/email event for the signed-in user. */
export const logFeeExport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = LogInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const { data: row, error } = await ctx.supabase
      .from("fee_export_log")
      .insert({
        actor_id: ctx.userId,
        action: data.action,
        scope: data.scope,
        filters: data.filters,
        document_ids: data.documentIds,
        document_numbers: data.documentNumbers,
        document_count: data.documentCount,
        succeeded_count: data.succeededCount,
        failed_count: data.failedCount,
        status: data.status,
        recipient: data.recipient ?? null,
        detail: data.detail ?? null,
      })
      .select("id")
      .single();
    if (error) fail(ErrorCode.INTERNAL, error);
    return { id: row.id as string };
  });

const ListInput = z.object({
  action: z.enum(["all", "pdf_download", "zip_download", "csv_export", "email"]).default("all"),
  mine: z.boolean().default(false),
  from: z.number().int().min(0).default(0),
  to: z.number().int().min(0).default(24),
});

/** Export history. RLS decides whether the caller sees everyone or only themselves. */
export const listFeeExports = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = ListInput.safeParse(input ?? {});
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    let q = ctx.supabase
      .from("fee_export_log")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false })
      .range(data.from, data.to);
    if (data.action !== "all") q = q.eq("action", data.action);
    if (data.mine) q = q.eq("actor_id", ctx.userId);
    const { data: rows, error, count } = await q;
    if (error) fail(ErrorCode.INTERNAL, error);

    // Actor names come from profiles; the log itself only stores the user id.
    const actorIds = Array.from(new Set((rows ?? []).map((r: any) => r.actor_id)));
    const names = new Map<string, string>();
    if (actorIds.length > 0) {
      const { data: profiles } = await ctx.supabase
        .from("profiles")
        .select("id, full_name_en, full_name_ar, email")
        .in("id", actorIds);
      for (const p of profiles ?? [])
        names.set(p.id, p.full_name_en || p.full_name_ar || p.email || p.id);
    }

    return {
      rows: (rows ?? []).map((r: any) => ({ ...r, actor_name: names.get(r.actor_id) ?? null })),
      total: count ?? 0,
    };
  });

const PresetInput = z.object({
  name: z.string().trim().min(1).max(60),
  status: z.string().max(30).default("all"),
  documentType: z.enum(["all", "invoice", "receipt"]).default("all"),
  issuedFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
  issuedTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .default(null),
});

/** Saves a preset, overwriting the caller's preset of the same name. */
export const saveFeeFilterPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = PresetInput.safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const { data: row, error } = await ctx.supabase
      .from("fee_filter_presets")
      .upsert(
        {
          user_id: ctx.userId,
          name: data.name,
          status: data.status,
          document_type: data.documentType,
          issued_from: data.issuedFrom,
          issued_to: data.issuedTo,
        },
        { onConflict: "user_id,name" },
      )
      .select("*")
      .single();
    if (error) fail(ErrorCode.INTERNAL, error);
    return row;
  });

/** The caller's saved presets, oldest first so the list order is stable. */
export const listFeeFilterPresets = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const ctx = context as unknown as Ctx;
    const { data, error } = await ctx.supabase
      .from("fee_filter_presets")
      .select("*")
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: true });
    if (error) fail(ErrorCode.INTERNAL, error);
    return data ?? [];
  });

export const deleteFeeFilterPreset = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => {
    const parsed = z.object({ id: z.string().uuid() }).safeParse(input);
    if (!parsed.success) throw new Error(ErrorCode.INVALID_INPUT);
    return parsed.data;
  })
  .handler(async ({ data, context }) => {
    const ctx = context as unknown as Ctx;
    const { error } = await ctx.supabase
      .from("fee_filter_presets")
      .delete()
      .eq("id", data.id)
      .eq("user_id", ctx.userId);
    if (error) fail(ErrorCode.INTERNAL, error);
    return { ok: true };
  });
