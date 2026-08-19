/**
 * Server-rendered PDF documents (transcript, invoice, class roster).
 *
 * Built with pdf-lib, which is pure JavaScript and therefore safe in the app's
 * edge server runtime. The numbers are never recomputed here: transcripts read
 * the stored snapshot or the shared grading helpers, invoices read the
 * database-derived totals, and the roster reuses the attendance roll-call read.
 *
 * The standard PDF fonts can only encode Latin text, so labels are English and
 * names fall back to the Latin field; any remaining non-Latin characters are
 * transliterated away rather than crashing the document.
 */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { letterForGrade, pointsForLetter } from "@/lib/grading";

type Ctx = { supabase: any; userId: string };

const BRAND_COLOR = rgb(0.486, 0.114, 0.18);
const INK = rgb(0.11, 0.098, 0.09);
const MUTED = rgb(0.45, 0.44, 0.42);
const RULE = rgb(0.85, 0.84, 0.82);

/** Standard fonts are WinAnsi-only; drop anything they cannot encode. */
function latin(value: unknown): string {
  const s = value == null ? "" : String(value);
  // eslint-disable-next-line no-control-regex
  return s.replace(/[^\u0009\u000A\u0020-\u00FF]/g, "").trim();
}

function money(value: unknown): string {
  const n = Number(value ?? 0);
  return n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function day(value: unknown): string {
  if (!value) return "-";
  const d = new Date(String(value));
  return Number.isNaN(d.getTime()) ? "-" : d.toISOString().slice(0, 10);
}

type Doc = Awaited<ReturnType<typeof newDoc>>;

async function newDoc(title: string) {
  const pdf = await PDFDocument.create();
  pdf.setTitle(title);
  pdf.setProducer("Passion University");
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  let page = pdf.addPage([595, 842]); // A4
  let y = 780;

  const api = {
    pdf,
    get y() {
      return y;
    },
    space(amount: number) {
      y -= amount;
      api.ensure(0);
    },
    ensure(needed: number) {
      if (y - needed < 60) {
        page = pdf.addPage([595, 842]);
        y = 780;
      }
    },
    text(
      value: string,
      opts: {
        x?: number;
        size?: number;
        bold?: boolean;
        color?: typeof INK;
        advance?: number;
      } = {},
    ) {
      const size = opts.size ?? 10;
      page.drawText(latin(value) || " ", {
        x: opts.x ?? 50,
        y,
        size,
        font: opts.bold ? bold : regular,
        color: opts.color ?? INK,
      });
      if (opts.advance !== 0) y -= opts.advance ?? size + 6;
      api.ensure(0);
    },
    row(cells: Array<{ text: string; x: number; bold?: boolean; size?: number }>, advance = 16) {
      api.ensure(advance);
      for (const cell of cells) {
        page.drawText(latin(cell.text) || " ", {
          x: cell.x,
          y,
          size: cell.size ?? 9,
          font: cell.bold ? bold : regular,
          color: cell.bold ? INK : INK,
        });
      }
      y -= advance;
    },
    rule() {
      api.ensure(12);
      page.drawLine({
        start: { x: 50, y: y + 4 },
        end: { x: 545, y: y + 4 },
        thickness: 0.7,
        color: RULE,
      });
      y -= 12;
    },
    header(kicker: string, heading: string, subtitle?: string) {
      page.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: BRAND_COLOR });
      page.drawText("PASSION UNIVERSITY", {
        x: 50,
        y: 821,
        size: 11,
        font: bold,
        color: rgb(1, 1, 1),
      });
      y = 770;
      api.text(kicker.toUpperCase(), { size: 8, color: MUTED, advance: 14 });
      api.text(heading, { size: 20, bold: true, advance: subtitle ? 18 : 26 });
      if (subtitle) api.text(subtitle, { size: 10, color: MUTED, advance: 26 });
    },
    footer(note: string) {
      for (const p of pdf.getPages()) {
        p.drawText(latin(note) || " ", { x: 50, y: 32, size: 8, font: regular, color: MUTED });
      }
    },
    async bytes(): Promise<string> {
      const raw = await pdf.save();
      let binary = "";
      const chunk = 0x8000;
      for (let i = 0; i < raw.length; i += chunk) {
        binary += String.fromCharCode(...raw.subarray(i, i + chunk));
      }
      return btoa(binary);
    },
  };
  return api;
}

function keyValues(doc: Doc, pairs: Array<[string, string]>) {
  for (const [label, value] of pairs) {
    doc.row([
      { text: label, x: 50, bold: true },
      { text: value, x: 200 },
    ]);
  }
  doc.space(6);
}

/* ------------------------------- transcript ------------------------------- */

type TranscriptCourse = {
  code: string;
  title_en: string;
  title_ar: string;
  credits: number;
  grade: number | null;
  grade_letter: string | null;
  term_en: string;
  term_ar: string;
};

type TranscriptSnapshot = {
  student_number: string;
  full_name_en: string | null;
  full_name_ar: string | null;
  program_en: string | null;
  program_ar: string | null;
  total_credits: number;
  gpa: number;
  courses: TranscriptCourse[];
  generated_at?: string;
};

/** Reads a stored transcript, or derives one live with the shared grading math. */
async function transcriptSnapshot(
  admin: any,
  studentId: string,
  transcriptId?: string,
): Promise<TranscriptSnapshot> {
  if (transcriptId) {
    const { data } = await admin
      .from("transcripts")
      .select("snapshot_json, generated_at, student_id")
      .eq("id", transcriptId)
      .maybeSingle();
    if (data?.snapshot_json && data.student_id === studentId) {
      return { ...(data.snapshot_json as TranscriptSnapshot), generated_at: data.generated_at };
    }
  }

  const { data: student } = await admin
    .from("students")
    .select("id, user_id, student_number, programs(name_ar,name_en)")
    .eq("id", studentId)
    .maybeSingle();
  if (!student) throw new Error("not_found");

  const { data: profile } = await admin
    .from("profiles")
    .select("full_name_ar, full_name_en")
    .eq("id", student.user_id)
    .maybeSingle();

  const { data: rows } = await admin
    .from("enrollments")
    .select(
      "grade, grade_letter, courses(code,title_ar,title_en,credits), academic_terms:term_id(name_ar,name_en)",
    )
    .eq("student_id", studentId);

  let credits = 0;
  let points = 0;
  const courses: TranscriptCourse[] = (rows ?? []).map((r: any) => {
    const c = r.courses;
    const letter = r.grade_letter || (r.grade != null ? letterForGrade(Number(r.grade)) : null);
    if (letter && c?.credits) {
      credits += c.credits;
      points += pointsForLetter(letter) * c.credits;
    }
    return {
      code: c?.code ?? "",
      title_en: c?.title_en ?? "",
      title_ar: c?.title_ar ?? "",
      credits: c?.credits ?? 0,
      grade: r.grade,
      grade_letter: letter,
      term_en: r.academic_terms?.name_en ?? "",
      term_ar: r.academic_terms?.name_ar ?? "",
    };
  });

  return {
    student_number: student.student_number,
    full_name_en: profile?.full_name_en ?? null,
    full_name_ar: profile?.full_name_ar ?? null,
    program_en: (student as any).programs?.name_en ?? null,
    program_ar: (student as any).programs?.name_ar ?? null,
    total_credits: credits,
    gpa: credits > 0 ? Number((points / credits).toFixed(2)) : 0,
    courses,
    generated_at: new Date().toISOString(),
  };
}

export async function transcriptPdf(
  ctx: Ctx,
  input: { studentId: string; transcriptId?: string },
): Promise<{ filename: string; base64: string }> {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const snap = await transcriptSnapshot(admin, input.studentId, input.transcriptId);

  const doc = await newDoc(`Transcript ${snap.student_number}`);
  doc.header("Official academic record", "Academic Transcript");
  keyValues(doc, [
    ["Student", latin(snap.full_name_en || snap.full_name_ar) || snap.student_number],
    ["Student number", snap.student_number],
    ["Program", latin(snap.program_en || snap.program_ar) || "-"],
    ["Issued", day(snap.generated_at ?? new Date().toISOString())],
  ]);
  doc.rule();

  doc.row(
    [
      { text: "Term", x: 50, bold: true },
      { text: "Code", x: 190, bold: true },
      { text: "Course", x: 250, bold: true },
      { text: "Cr.", x: 445, bold: true },
      { text: "Grade", x: 480, bold: true },
      { text: "Letter", x: 515, bold: true },
    ],
    18,
  );

  const sorted = [...snap.courses].sort((a, b) => a.term_en.localeCompare(b.term_en));
  for (const c of sorted) {
    doc.row([
      { text: c.term_en || c.term_ar || "-", x: 50 },
      { text: c.code, x: 190 },
      { text: (latin(c.title_en || c.title_ar) || "-").slice(0, 34), x: 250 },
      { text: String(c.credits), x: 445 },
      { text: c.grade == null ? "-" : String(c.grade), x: 480 },
      { text: c.grade_letter ?? "-", x: 515 },
    ]);
  }
  if (sorted.length === 0) doc.row([{ text: "No graded courses yet.", x: 50 }]);

  doc.rule();
  keyValues(doc, [
    ["Credits earned", String(snap.total_credits)],
    ["Cumulative GPA", snap.gpa.toFixed(2)],
  ]);
  doc.footer(
    "Passion University - computer generated transcript. Arabic names appear in the portal.",
  );

  return { filename: `transcript-${snap.student_number}.pdf`, base64: await doc.bytes() };
}

/* --------------------------------- invoice -------------------------------- */

export async function invoicePdf(
  ctx: Ctx,
  input: { invoiceId: string },
): Promise<{ filename: string; base64: string }> {
  const { data: invoice, error } = await ctx.supabase
    .from("invoices")
    .select(
      "id, invoice_number, status, currency, subtotal_amount, discount_amount, total_amount, paid_amount, issued_at, due_at, notes, student_id, invoice_lines(description, quantity, unit_amount, line_total)",
    )
    .eq("id", input.invoiceId)
    .maybeSingle();
  if (error) throw error;
  if (!invoice) throw new Error("not_found");

  const { data: student } = await ctx.supabase
    .from("students")
    .select("student_number, user_id")
    .eq("id", invoice.student_id)
    .maybeSingle();
  const { data: profile } = student?.user_id
    ? await ctx.supabase
        .from("profiles")
        .select("full_name_en, full_name_ar")
        .eq("id", student.user_id)
        .maybeSingle()
    : { data: null };

  const { data: payments } = await ctx.supabase
    .from("payment_records")
    .select("amount, payment_method, payment_date, status")
    .eq("invoice_id", invoice.id)
    .order("payment_date", { ascending: false });

  const doc = await newDoc(`Invoice ${invoice.invoice_number}`);
  doc.header("Student billing", `Invoice ${invoice.invoice_number}`);
  keyValues(doc, [
    [
      "Student",
      latin(profile?.full_name_en || profile?.full_name_ar) || (student?.student_number ?? "-"),
    ],
    ["Student number", student?.student_number ?? "-"],
    ["Status", String(invoice.status)],
    ["Issued", day(invoice.issued_at)],
    ["Due", day(invoice.due_at)],
  ]);
  doc.rule();

  doc.row(
    [
      { text: "Description", x: 50, bold: true },
      { text: "Qty", x: 350, bold: true },
      { text: "Unit", x: 400, bold: true },
      { text: "Total", x: 480, bold: true },
    ],
    18,
  );
  for (const line of invoice.invoice_lines ?? []) {
    doc.row([
      { text: (latin(line.description) || "-").slice(0, 52), x: 50 },
      { text: String(line.quantity), x: 350 },
      { text: money(line.unit_amount), x: 400 },
      { text: money(line.line_total), x: 480 },
    ]);
  }
  doc.rule();
  keyValues(doc, [
    ["Subtotal", `${money(invoice.subtotal_amount)} ${invoice.currency}`],
    ["Discount", `${money(invoice.discount_amount)} ${invoice.currency}`],
    ["Total", `${money(invoice.total_amount)} ${invoice.currency}`],
    ["Paid", `${money(invoice.paid_amount)} ${invoice.currency}`],
    [
      "Outstanding",
      `${money(Number(invoice.total_amount ?? 0) - Number(invoice.paid_amount ?? 0))} ${invoice.currency}`,
    ],
  ]);

  if ((payments ?? []).length > 0) {
    doc.rule();
    doc.text("Payments", { size: 12, bold: true, advance: 18 });
    for (const p of payments!) {
      doc.row([
        { text: day(p.payment_date), x: 50 },
        { text: String(p.payment_method ?? "-"), x: 190 },
        { text: String(p.status ?? "-"), x: 330 },
        { text: money(p.amount), x: 480 },
      ]);
    }
  }
  if (invoice.notes) {
    doc.rule();
    doc.text(`Notes: ${latin(invoice.notes).slice(0, 200)}`, { size: 9, color: MUTED });
  }
  doc.footer("Passion University - computer generated invoice.");

  return { filename: `invoice-${invoice.invoice_number}.pdf`, base64: await doc.bytes() };
}

/* --------------------------------- receipt -------------------------------- */

/**
 * Receipt PDF. Receipts are issued by the database when a payment is confirmed,
 * so this only renders the stored row — it never derives amounts or balances.
 */
export async function receiptPdf(
  ctx: Ctx,
  input: { receiptId: string },
): Promise<{ filename: string; base64: string }> {
  const { data: receipt, error } = await ctx.supabase
    .from("receipts")
    .select(
      "id, receipt_number, amount, currency, balance_after, generated_at, student_id, payment_record_id",
    )
    .eq("id", input.receiptId)
    .maybeSingle();
  if (error) throw error;
  if (!receipt) throw new Error("not_found");

  const { data: payment } = await ctx.supabase
    .from("payment_records")
    .select("payment_method, payment_date, status, invoice_id, provider_transaction_id")
    .eq("id", receipt.payment_record_id)
    .maybeSingle();

  const { data: invoice } = payment?.invoice_id
    ? await ctx.supabase
        .from("invoices")
        .select("invoice_number, total_amount, paid_amount, status")
        .eq("id", payment.invoice_id)
        .maybeSingle()
    : { data: null };

  const { data: student } = await ctx.supabase
    .from("students")
    .select("student_number, user_id")
    .eq("id", receipt.student_id)
    .maybeSingle();
  const { data: profile } = student?.user_id
    ? await ctx.supabase
        .from("profiles")
        .select("full_name_en, full_name_ar")
        .eq("id", student.user_id)
        .maybeSingle()
    : { data: null };

  const doc = await newDoc(`Receipt ${receipt.receipt_number}`);
  doc.header("Payment receipt", `Receipt ${receipt.receipt_number}`);
  keyValues(doc, [
    [
      "Student",
      latin(profile?.full_name_en || profile?.full_name_ar) || (student?.student_number ?? "-"),
    ],
    ["Student number", student?.student_number ?? "-"],
    ["Issued", day(receipt.generated_at)],
    ["Invoice", invoice?.invoice_number ?? "-"],
  ]);
  doc.rule();

  keyValues(doc, [
    ["Payment date", day(payment?.payment_date)],
    ["Method", String(payment?.payment_method ?? "-")],
    ["Reference", latin(payment?.provider_transaction_id) || "-"],
    ["Amount received", `${money(receipt.amount)} ${receipt.currency}`],
    ["Balance after payment", `${money(receipt.balance_after)} ${receipt.currency}`],
  ]);

  if (invoice) {
    doc.rule();
    keyValues(doc, [
      ["Invoice total", `${money(invoice.total_amount)} ${receipt.currency}`],
      ["Invoice paid", `${money(invoice.paid_amount)} ${receipt.currency}`],
      ["Invoice status", String(invoice.status)],
    ]);
  }

  doc.rule();
  doc.text("This receipt confirms the payment recorded above.", { size: 9, color: MUTED });
  doc.footer("Passion University - computer generated receipt.");

  return { filename: `receipt-${receipt.receipt_number}.pdf`, base64: await doc.bytes() };
}


/* ---------------------------------- roster -------------------------------- */

export async function rosterPdf(
  ctx: Ctx,
  input: { sessionId: string },
): Promise<{ filename: string; base64: string }> {
  const mod = await import("@/lib/attendance.server");
  const sheet = await mod.rollCallSheet(ctx, input.sessionId);
  const session = sheet.session as any;
  const course = session.courses ?? {};

  const doc = await newDoc(`Roster ${course.code ?? ""}`);
  doc.header(
    "Class roster",
    latin(course.code ? `${course.code} - ${course.title_en ?? ""}` : "Class roster"),
    `${day(session.scheduled_date)}  ${String(session.start_time ?? "").slice(0, 5)}-${String(session.end_time ?? "").slice(0, 5)}`,
  );
  keyValues(doc, [
    ["Session type", String(session.session_type ?? "-")],
    ["Students", String(sheet.rows.length)],
    ["Marked", sheet.alreadyMarked ? "yes" : "no"],
  ]);
  doc.rule();

  doc.row(
    [
      { text: "#", x: 50, bold: true },
      { text: "Student no.", x: 80, bold: true },
      { text: "Name", x: 180, bold: true },
      { text: "Status", x: 400, bold: true },
      { text: "Signature", x: 470, bold: true },
    ],
    18,
  );
  sheet.rows.forEach((r: any, index: number) => {
    doc.row([
      { text: String(index + 1), x: 50 },
      { text: r.studentNumber, x: 80 },
      {
        text: (latin(r.profile?.full_name_en || r.profile?.full_name_ar) || "-").slice(0, 36),
        x: 180,
      },
      { text: sheet.alreadyMarked ? String(r.status) : "", x: 400 },
      { text: "____________", x: 470 },
    ]);
  });
  if (sheet.rows.length === 0) doc.row([{ text: "No enrolled students.", x: 50 }]);

  doc.footer("Passion University - computer generated class roster.");
  return {
    filename: `roster-${course.code ?? "session"}-${day(session.scheduled_date)}.pdf`,
    base64: await doc.bytes(),
  };
}
