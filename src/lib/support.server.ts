/**
 * Support tickets.
 *
 * Threading, status transitions, and notification fan-out are database
 * concerns: the `support_ticket_messages_touch` trigger bumps activity,
 * flips the ticket between `open` and `answered`, and notifies the requester.
 * This module therefore only validates who may act and shapes reads; it never
 * recomputes ticket state client-side.
 *
 * Internal notes are hidden by RLS rather than by filtering here, so a student
 * cannot see staff-only comments even if a query forgets the flag.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type {
  CreateTicketValue,
  ListTicketsValue,
  ReplyTicketValue,
  TicketThreadValue,
  UpdateTicketValue,
} from "@/lib/support.schemas";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

const AGENT_ROLES = ["staff", "student_affairs", "super_admin"];

const TICKET_ROW =
  "id,requester_id,category,priority,subject,status,assigned_to,last_activity_at,created_at";
const MESSAGE_ROW = "id,ticket_id,author_id,body,internal_note,attachment_path,created_at";

type Person = {
  id: string;
  full_name_ar: string | null;
  full_name_en: string | null;
  email: string | null;
};

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r) => r.role as string);
}

export async function isSupportAgent(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return AGENT_ROLES.some((r) => roles.includes(r));
}

async function peopleById(ctx: Ctx, ids: string[]): Promise<Map<string, Person>> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return new Map();
  const { data } = await ctx.supabase
    .from("profiles")
    .select("id,full_name_ar,full_name_en,email")
    .in("id", unique);
  return new Map((data ?? []).map((p) => [p.id, p as Person]));
}

/** Opens a ticket with its first message. */
export async function createTicket(ctx: Ctx, input: CreateTicketValue) {
  const { data: ticket, error } = await ctx.supabase
    .from("support_tickets")
    .insert({
      requester_id: ctx.userId,
      subject: input.subject,
      category: input.category,
      priority: input.priority,
      idempotency_key: input.idempotencyKey ?? null,
    })
    .select(TICKET_ROW)
    .single();

  // The partial unique index absorbs a replayed submit.
  if (error) {
    if (error.code === "23505" && input.idempotencyKey) {
      const { data: existing } = await ctx.supabase
        .from("support_tickets")
        .select(TICKET_ROW)
        .eq("requester_id", ctx.userId)
        .eq("idempotency_key", input.idempotencyKey)
        .maybeSingle();
      if (existing) return existing;
    }
    throw error;
  }

  const { error: messageError } = await ctx.supabase.from("support_ticket_messages").insert({
    ticket_id: ticket.id,
    author_id: ctx.userId,
    body: input.body,
    internal_note: false,
  });
  if (messageError) throw messageError;

  return ticket;
}

export async function listTickets(ctx: Ctx, input: ListTicketsValue) {
  const agent = await isSupportAgent(ctx);
  if (input.scope === "queue" && !agent) throw new Error("forbidden");

  const from = (input.page - 1) * input.pageSize;
  let query = ctx.supabase
    .from("support_tickets")
    .select(TICKET_ROW, { count: "exact" })
    .order("last_activity_at", { ascending: false })
    .range(from, from + input.pageSize - 1);

  if (input.scope === "mine") query = query.eq("requester_id", ctx.userId);
  if (input.status !== "all") query = query.eq("status", input.status);

  const { data, error, count } = await query;
  if (error) throw error;

  const rows = data ?? [];
  const people = agent
    ? await peopleById(
        ctx,
        rows.flatMap((r) => [r.requester_id, r.assigned_to ?? ""]),
      )
    : new Map<string, Person>();

  return {
    rows: rows.map((r) => ({
      ...r,
      requester: people.get(r.requester_id) ?? null,
      assignee: r.assigned_to ? (people.get(r.assigned_to) ?? null) : null,
    })),
    total: count ?? 0,
    isAgent: agent,
  };
}

/** Ticket plus its visible messages; RLS decides whether notes are included. */
export async function getTicketThread(ctx: Ctx, input: TicketThreadValue) {
  const { data: ticket, error } = await ctx.supabase
    .from("support_tickets")
    .select(TICKET_ROW)
    .eq("id", input.ticketId)
    .maybeSingle();
  if (error) throw error;
  if (!ticket) throw new Error("not_found");

  const { data: messages, error: messageError } = await ctx.supabase
    .from("support_ticket_messages")
    .select(MESSAGE_ROW)
    .eq("ticket_id", input.ticketId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (messageError) throw messageError;

  const rows = messages ?? [];
  const people = await peopleById(ctx, [
    ticket.requester_id,
    ticket.assigned_to ?? "",
    ...rows.map((m) => m.author_id),
  ]);

  return {
    ticket: {
      ...ticket,
      requester: people.get(ticket.requester_id) ?? null,
      assignee: ticket.assigned_to ? (people.get(ticket.assigned_to) ?? null) : null,
    },
    messages: rows.map((m) => ({ ...m, author: people.get(m.author_id) ?? null })),
    isAgent: await isSupportAgent(ctx),
  };
}

/** Appends a reply. Only agents may leave internal notes (RLS also enforces it). */
export async function replyToTicket(ctx: Ctx, input: ReplyTicketValue) {
  if (input.internalNote && !(await isSupportAgent(ctx))) throw new Error("forbidden");

  const { data, error } = await ctx.supabase
    .from("support_ticket_messages")
    .insert({
      ticket_id: input.ticketId,
      author_id: ctx.userId,
      body: input.body,
      internal_note: input.internalNote,
    })
    .select(MESSAGE_ROW)
    .single();
  if (error) throw error;
  return data;
}

/** Triage: status, priority, assignment. Agents only. */
export async function updateTicket(ctx: Ctx, input: UpdateTicketValue) {
  if (!(await isSupportAgent(ctx))) throw new Error("forbidden");

  const patch: Database["public"]["Tables"]["support_tickets"]["Update"] = {
    last_activity_at: new Date().toISOString(),
  };
  if (input.status) patch.status = input.status;
  if (input.priority) patch.priority = input.priority;
  if (input.assigneeId !== undefined) patch.assigned_to = input.assigneeId;

  const { data, error } = await ctx.supabase
    .from("support_tickets")
    .update(patch)
    .eq("id", input.ticketId)
    .select(TICKET_ROW)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}
