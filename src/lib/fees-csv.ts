/**
 * CSV export for the fees screen.
 *
 * Pure string building so it is unit testable and identical for the finance and
 * student views. Values are quoted defensively and leading `=+-@` is neutralised
 * so a spreadsheet never evaluates exported data as a formula.
 */
export type FeesCsvRow = {
  invoiceNumber: string;
  studentNumber?: string | null;
  status?: string | null;
  currency?: string | null;
  issuedAt?: string | null;
  dueAt?: string | null;
  total: number;
  paid: number;
  outstanding: number;
  receiptNumbers?: string[];
  receiptTotal?: number;
  balanceAfter?: number | null;
};

export const FEES_CSV_HEADERS = [
  "invoice_number",
  "student_number",
  "status",
  "currency",
  "issued_at",
  "due_at",
  "total",
  "paid",
  "outstanding",
  "receipt_numbers",
  "receipts_total",
  "balance_after",
] as const;

function cell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function amount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "";
  return Number(value).toFixed(2);
}

function day(value?: string | null): string {
  return value ? String(value).slice(0, 10) : "";
}

export function feesCsv(rows: FeesCsvRow[]): string {
  const lines = [FEES_CSV_HEADERS.join(",")];
  for (const r of rows) {
    lines.push(
      [
        cell(r.invoiceNumber),
        cell(r.studentNumber ?? ""),
        cell(r.status ?? ""),
        cell(r.currency ?? ""),
        cell(day(r.issuedAt)),
        cell(day(r.dueAt)),
        amount(r.total),
        amount(r.paid),
        amount(r.outstanding),
        cell((r.receiptNumbers ?? []).join(" | ")),
        amount(r.receiptTotal ?? 0),
        amount(r.balanceAfter ?? null),
      ].join(","),
    );
  }
  return lines.join("\r\n");
}

/** Triggers a browser download of the CSV text (BOM keeps Arabic readable in Excel). */
export function downloadCsv(csv: string, filename: string) {
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
