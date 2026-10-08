/**
 * Student ID cards.
 *
 * A card is a record first and a document second: `student_id_cards` is the
 * authority for who holds a valid card, and the PDF is rendered from that row
 * on demand. Cards are never edited — reissuing revokes the old row and issues
 * a new number, so the history of who held which card stays intact.
 *
 * Bulk export is bounded (`BULK_CARD_LIMIT`) because the edge runtime has no
 * background worker: each call renders one batch and appends a `print_jobs`
 * row so the registry desk has a record of what was printed.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { ID_CARD_LOGO_JPEG_BASE64 } from "@/lib/id-card-logo";
import {
  BULK_CARD_LIMIT,
  type BulkCardsValue,
  type CardPdfValue,
  type IssueCardValue,
  type ListCardsValue,
  type RevokeCardValue,
} from "@/lib/id-cards.schemas";

type Ctx = { supabase: SupabaseClient<Database>; userId: string };

const OFFICER_ROLES = ["staff", "student_affairs", "registrar", "super_admin"];

const CARD_ROW =
  "id,student_id,card_number,issued_at,expires_at,revoked_at,issued_by,photo_path,created_at";

/** CR80 card geometry in PostScript points (85.6mm x 54mm). */
const CARD_W = 242.6;
const CARD_H = 153.0;

const BRAND = rgb(0, 0.2, 0.4);
const ACCENT = rgb(0.8, 0, 0);
const INK = rgb(0.11, 0.098, 0.09);
const MUTED = rgb(0.45, 0.44, 0.42);
const PALE = rgb(0.965, 0.975, 0.985);

type CardRow = {
  id: string;
  student_id: string;
  card_number: string;
  issued_at: string;
  expires_at: string | null;
  revoked_at: string | null;
};

type StudentRow = {
  id: string;
  user_id: string;
  student_number: string;
  program_id: string | null;
};

async function rolesOf(ctx: Ctx): Promise<string[]> {
  const { data } = await ctx.supabase.from("user_roles").select("role").eq("user_id", ctx.userId);
  return (data ?? []).map((r) => r.role as string);
}

export async function isRegistryOfficer(ctx: Ctx): Promise<boolean> {
  const roles = await rolesOf(ctx);
  return OFFICER_ROLES.some((r) => roles.includes(r));
}

async function assertOfficer(ctx: Ctx) {
  if (!(await isRegistryOfficer(ctx))) throw new Error("forbidden");
}

/** Standard PDF fonts are WinAnsi-only; drop what they cannot encode. */
function latin(value: unknown): string {
  const s = value == null ? "" : String(value);
  // eslint-disable-next-line no-control-regex
  return s.replace(/[^\u0009\u000A\u0020-\u00FF]/g, "").trim();
}

function day(value: unknown): string {
  if (!value) return "-";
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? "-" : d.toISOString().slice(0, 10);
}

function cardNumber(studentNumber: string): string {
  const suffix = Math.floor(Math.random() * 9000 + 1000);
  return `PIU-${studentNumber}-${suffix}`;
}

/** Issues a card, revoking any live card for the same student first. */
export async function issueCard(ctx: Ctx, input: IssueCardValue) {
  await assertOfficer(ctx);

  const { data: student, error: studentError } = await ctx.supabase
    .from("students")
    .select("id,user_id,student_number,program_id")
    .eq("id", input.studentId)
    .maybeSingle();
  if (studentError) throw studentError;
  if (!student) throw new Error("not_found");

  const now = new Date();
  const { error: revokeError } = await ctx.supabase
    .from("student_id_cards")
    .update({ revoked_at: now.toISOString() })
    .eq("student_id", input.studentId)
    .is("revoked_at", null);
  if (revokeError) throw revokeError;

  const expires = new Date(now);
  expires.setMonth(expires.getMonth() + input.validMonths);

  const { data, error } = await ctx.supabase
    .from("student_id_cards")
    .insert({
      student_id: input.studentId,
      card_number: cardNumber((student as StudentRow).student_number),
      expires_at: expires.toISOString(),
      issued_by: ctx.userId,
    })
    .select(CARD_ROW)
    .single();
  if (error) throw error;

  await ctx.supabase.from("notifications").insert({
    user_id: (student as StudentRow).user_id,
    source_system: "sis",
    title: "Student ID card issued",
    message: `Card ${data.card_number} is ready to download.`,
    link: "/id-card",
  });

  return data;
}

export async function revokeCard(ctx: Ctx, input: RevokeCardValue) {
  await assertOfficer(ctx);
  const { data, error } = await ctx.supabase
    .from("student_id_cards")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", input.cardId)
    .is("revoked_at", null)
    .select(CARD_ROW)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");
  return data;
}

type CardListItem = CardRow & {
  student_number: string;
  full_name_en: string | null;
  full_name_ar: string | null;
  program_id: string | null;
  program_code: string | null;
  program_name_en: string | null;
  program_name_ar: string | null;
};

/** Registry listing with the student identity joined in. */
export async function listCards(ctx: Ctx, input: ListCardsValue) {
  await assertOfficer(ctx);

  const from = (input.page - 1) * input.pageSize;
  let query = ctx.supabase
    .from("student_id_cards")
    .select(CARD_ROW, { count: "exact" })
    .order("issued_at", { ascending: false })
    .range(from, from + input.pageSize - 1);
  if (!input.includeRevoked) query = query.is("revoked_at", null);

  const { data, error, count } = await query;
  if (error) throw error;

  const rows = (data ?? []) as CardRow[];
  const items = await decorate(ctx, rows);
  const search = input.search?.toLowerCase();
  const filtered = search
    ? items.filter((i) =>
        [i.card_number, i.student_number, i.full_name_en, i.full_name_ar]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search)),
      )
    : items;

  return { rows: filtered, total: count ?? 0 };
}

async function decorate(ctx: Ctx, rows: CardRow[]): Promise<CardListItem[]> {
  if (!rows.length) return [];
  const studentIds = [...new Set(rows.map((r) => r.student_id))];
  const { data: students } = await ctx.supabase
    .from("students")
    .select("id,user_id,student_number,program_id")
    .in("id", studentIds);
  const studentById = new Map(((students ?? []) as StudentRow[]).map((s) => [s.id, s]));

  const userIds = [...new Set(((students ?? []) as StudentRow[]).map((s) => s.user_id))];
  const { data: profiles } = await ctx.supabase
    .from("profiles")
    .select("id,full_name_ar,full_name_en")
    .in("id", userIds);
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const programIds = [
    ...new Set(
      ((students ?? []) as StudentRow[]).map((s) => s.program_id).filter(Boolean) as string[],
    ),
  ];
  const { data: programs } = programIds.length
    ? await ctx.supabase.from("programs").select("id,code,name_ar,name_en").in("id", programIds)
    : { data: [] };
  const programById = new Map((programs ?? []).map((p) => [p.id, p]));

  return rows.map((r) => {
    const student = studentById.get(r.student_id);
    const profile = student ? profileById.get(student.user_id) : undefined;
    const program = student?.program_id ? programById.get(student.program_id) : undefined;
    return {
      ...r,
      student_number: student?.student_number ?? "-",
      program_id: student?.program_id ?? null,
      program_code: program?.code ?? null,
      program_name_en: program?.name_en ?? null,
      program_name_ar: program?.name_ar ?? null,
      full_name_en: profile?.full_name_en ?? null,
      full_name_ar: profile?.full_name_ar ?? null,
    };
  });
}

/** The signed-in student's live card, or null when none has been issued. */
export async function myCard(ctx: Ctx) {
  const { data: student } = await ctx.supabase
    .from("students")
    .select("id,user_id,student_number,program_id")
    .eq("user_id", ctx.userId)
    .maybeSingle();
  if (!student) return { card: null, student: null };

  const { data: card, error } = await ctx.supabase
    .from("student_id_cards")
    .select(CARD_ROW)
    .eq("student_id", student.id)
    .is("revoked_at", null)
    .order("issued_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  const { data: profile } = await ctx.supabase
    .from("profiles")
    .select("full_name_ar,full_name_en")
    .eq("id", ctx.userId)
    .maybeSingle();

  const { data: program } = (student as StudentRow).program_id
    ? await ctx.supabase
        .from("programs")
        .select("id,code,name_ar,name_en")
        .eq("id", (student as StudentRow).program_id!)
        .maybeSingle()
    : { data: null };

  return {
    card: card ?? null,
    student: {
      id: student.id,
      student_number: (student as StudentRow).student_number,
      full_name_en: profile?.full_name_en ?? null,
      full_name_ar: profile?.full_name_ar ?? null,
      program_code: program?.code ?? null,
      program_name_en: program?.name_en ?? null,
      program_name_ar: program?.name_ar ?? null,
    },
  };
}

async function drawCards(items: CardListItem[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle("Student ID card");
  pdf.setProducer("Passion University");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const crest = await pdf.embedJpg(decodeBase64(ID_CARD_LOGO_JPEG_BASE64));

  for (const item of items) {
    const page = pdf.addPage([CARD_W, CARD_H]);
    page.drawRectangle({ x: 0, y: 0, width: CARD_W, height: CARD_H, color: rgb(1, 1, 1) });
    page.drawRectangle({ x: 0, y: CARD_H - 42, width: CARD_W, height: 42, color: BRAND });
    page.drawRectangle({ x: 0, y: CARD_H - 46, width: CARD_W, height: 4, color: ACCENT });
    page.drawRectangle({ x: 0, y: 0, width: 8, height: CARD_H - 46, color: PALE });

    page.drawCircle({ x: 24, y: CARD_H - 21, size: 15.5, color: rgb(1, 1, 1) });
    page.drawImage(crest, { x: 11, y: CARD_H - 34, width: 26, height: 26 });
    page.drawText("PASSION INTERNATIONAL UNIVERSITY", {
      x: 46,
      y: CARD_H - 18,
      size: 7.1,
      font: bold,
      color: rgb(1, 1, 1),
    });
    page.drawText("STUDENT IDENTIFICATION CARD", {
      x: 46,
      y: CARD_H - 30,
      size: 5.8,
      font: regular,
      color: rgb(1, 1, 1),
    });

    const displayName = latin(item.full_name_en) || latin(item.full_name_ar) || "Student";
    let nameSize = 10.5;
    while (nameSize > 7.5 && bold.widthOfTextAtSize(displayName, nameSize) > 155) nameSize -= 0.5;
    page.drawText(clip(displayName, 40), {
      x: 16,
      y: CARD_H - 63,
      size: nameSize,
      font: bold,
      color: INK,
    });
    page.drawLine({
      start: { x: 16, y: CARD_H - 69 },
      end: { x: 171, y: CARD_H - 69 },
      thickness: 0.7,
      color: ACCENT,
    });

    const program = clip(latin(item.program_name_en) || latin(item.program_code), 28) || "-";
    const lines: [string, string][] = [
      ["Program", program],
      ["Student no.", latin(item.student_number)],
      ["Card no.", latin(item.card_number)],
    ];
    let y = CARD_H - 82;
    for (const [label, value] of lines) {
      page.drawText(label.toUpperCase(), { x: 16, y, size: 5.1, font: bold, color: MUTED });
      page.drawText(clip(value || "-", 25), { x: 58, y, size: 6.6, font: bold, color: INK });
      y -= 13;
    }

    page.drawRectangle({
      x: CARD_W - 61,
      y: 31,
      width: 48,
      height: 59,
      color: PALE,
      borderColor: BRAND,
      borderWidth: 0.8,
    });
    page.drawText("PHOTO", {
      x: CARD_W - 48,
      y: 58,
      size: 5.8,
      font: bold,
      color: BRAND,
    });
    page.drawText("ISSUED", { x: CARD_W - 61, y: 21, size: 4.6, font: bold, color: MUTED });
    page.drawText(day(item.issued_at), {
      x: CARD_W - 39,
      y: 21,
      size: 5.2,
      font: regular,
      color: INK,
    });
    page.drawText("EXPIRES", { x: CARD_W - 61, y: 12, size: 4.6, font: bold, color: MUTED });
    page.drawText(day(item.expires_at), {
      x: CARD_W - 36,
      y: 12,
      size: 5.2,
      font: bold,
      color: ACCENT,
    });
    page.drawText("University property | Return if found", {
      x: 16,
      y: 9,
      size: 4.8,
      font: regular,
      color: MUTED,
    });
  }

  return pdf.save();
}

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 3)}...` : value;
}

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]!);
  return btoa(binary);
}

/** Single-card PDF. RLS decides visibility (owner or registry officer). */
export async function cardPdf(ctx: Ctx, input: CardPdfValue) {
  const { data, error } = await ctx.supabase
    .from("student_id_cards")
    .select(CARD_ROW)
    .eq("id", input.cardId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("not_found");

  const [item] = await decorate(ctx, [data as CardRow]);
  if (!item) throw new Error("not_found");
  const bytes = await drawCards([item]);
  return { filename: `id-card-${item.card_number}.pdf`, base64: base64(bytes) };
}

/** Bounded bulk batch for the registry desk, recorded in `print_jobs`. */
export async function bulkCardsPdf(ctx: Ctx, input: BulkCardsValue) {
  await assertOfficer(ctx);
  const ids = input.cardIds.slice(0, BULK_CARD_LIMIT);

  const { data: job } = await ctx.supabase
    .from("print_jobs")
    .insert({
      kind: "id_card",
      status: "processing",
      params: { card_ids: ids },
      total_items: ids.length,
      requested_by: ctx.userId,
      idempotency_key: input.idempotencyKey ?? null,
    })
    .select("id")
    .maybeSingle();

  try {
    const { data, error } = await ctx.supabase
      .from("student_id_cards")
      .select(CARD_ROW)
      .in("id", ids);
    if (error) throw error;

    const items = await decorate(ctx, (data ?? []) as CardRow[]);
    if (!items.length) throw new Error("not_found");
    const bytes = await drawCards(items);

    if (job?.id) {
      await ctx.supabase
        .from("print_jobs")
        .update({ status: "done", processed_items: items.length })
        .eq("id", job.id);
    }
    return {
      filename: `id-cards-${items.length}.pdf`,
      base64: base64(bytes),
      count: items.length,
    };
  } catch (error) {
    if (job?.id) {
      await ctx.supabase
        .from("print_jobs")
        .update({
          status: "failed",
          error_message: error instanceof Error ? error.message : "unknown",
        })
        .eq("id", job.id);
    }
    throw error;
  }
}

/** Recent print jobs for the registry desk. */
export async function listPrintJobs(ctx: Ctx) {
  await assertOfficer(ctx);
  const { data, error } = await ctx.supabase
    .from("print_jobs")
    .select("id,kind,status,total_items,processed_items,error_message,created_at")
    .order("created_at", { ascending: false })
    .limit(25);
  if (error) throw error;
  return data ?? [];
}
