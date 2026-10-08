import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, FileArchive, Loader2, Mail, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { emailFeeDocument, invoicePdfDocument, receiptPdfDocument } from "@/lib/pdf-docs.functions";
import { logFeeExport } from "@/lib/fees-exports.functions";
import { downloadBase64 } from "@/lib/download";
import { downloadZip, type ZipEntry } from "@/lib/zip";

export type FeeDocRef = {
  kind: "invoice" | "receipt";
  id: string;
  /** Human number (INV-…/RCP-…) used for the audit trail and zip file names. */
  number?: string | null;
};

/** Renders one document server-side; the server enforces row visibility. */
async function renderDoc(item: FeeDocRef) {
  return item.kind === "invoice"
    ? await invoicePdfDocument({ data: { invoiceId: item.id } })
    : await receiptPdfDocument({ data: { receiptId: item.id } });
}

function scopeOf(items: FeeDocRef[]): "invoice" | "receipt" | "mixed" {
  const kinds = new Set(items.map((i) => i.kind));
  if (kinds.size === 1) return items[0]!.kind;
  return "mixed";
}

type ExportLogInput = {
  action: "pdf_download" | "zip_download" | "csv_export" | "email";
  scope: "invoice" | "receipt" | "mixed" | "fees";
  filters: Record<string, string | number | boolean | null>;
  documentIds: string[];
  documentNumbers: string[];
  documentCount: number;
  succeededCount: number;
  failedCount: number;
  status: "success" | "partial" | "failed";
  recipient?: string;
  detail?: string;
};

/** Logging must never break an export the user already received. */
export async function safeLog(input: ExportLogInput) {
  try {
    await logFeeExport({ data: input });
  } catch {
    /* audit write failures are surfaced in server logs only */
  }
}

/**
 * Emails an invoice or receipt PDF to the student. Staff-only surface: the
 * server function re-checks the role, this only reports the outbox outcome.
 */
export function EmailDocumentButton({
  kind,
  id,
  number,
  label,
}: {
  kind: "invoice" | "receipt";
  id: string;
  number?: string | null;
  label?: string;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  return (
    <Button
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result: any = await emailFeeDocument({ data: { kind, id } });
          const status =
            result?.status === "sent"
              ? "success"
              : result?.status === "skipped"
                ? "partial"
                : "failed";
          if (result?.status === "sent") toast.success(t("fees.emailSent"));
          else if (result?.status === "skipped") toast.warning(t("fees.emailSkipped"));
          else toast.error(t("fees.emailFailed"));
          await safeLog({
            action: "email",
            scope: kind,
            filters: {},
            documentIds: [id],
            documentNumbers: number ? [number] : [],
            documentCount: 1,
            succeededCount: result?.status === "sent" ? 1 : 0,
            failedCount: result?.status === "sent" ? 0 : 1,
            status,
            recipient: result?.to ?? undefined,
            detail: result?.reason ?? undefined,
          });
        } catch (error) {
          const message = error instanceof Error ? error.message : "internal_error";
          toast.error(t(`errors.${message}`, { defaultValue: message }));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <Mail className="me-2 h-4 w-4" />}
      {label ?? t("fees.emailDocument")}
    </Button>
  );
}

/**
 * Downloads several billing PDFs in one action. Documents are rendered on the
 * server one at a time (a burst of parallel renders is what makes the worker
 * time out). `mode="zip"` collects the bytes and saves a single archive;
 * `mode="files"` saves each file as it arrives.
 */
export function BulkPdfDownloadButton({
  items,
  label,
  mode = "files",
  filters = {},
  extraFiles = [],
  zipName,
}: {
  items: FeeDocRef[];
  label?: string;
  mode?: "files" | "zip";
  /** Recorded in the export history so the audit trail keeps the narrowing. */
  filters?: Record<string, string | number | boolean | null>;
  /** Extra text files (e.g. the CSV summary) folded into the archive. */
  extraFiles?: ZipEntry[];
  zipName?: string;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  const isZip = mode === "zip";

  return (
    <Button
      variant="outline"
      disabled={busy || items.length === 0}
      onClick={async () => {
        setBusy(true);
        setDone(0);
        const entries: ZipEntry[] = [];
        const okIds: string[] = [];
        const okNumbers: string[] = [];
        let failed = 0;
        for (const item of items) {
          try {
            const doc = await renderDoc(item);
            if (isZip) entries.push({ filename: doc.filename, base64: doc.base64 });
            else downloadBase64(doc.base64, doc.filename);
            okIds.push(item.id);
            if (item.number) okNumbers.push(item.number);
            setDone((n) => n + 1);
            if (!isZip) await new Promise((resolve) => setTimeout(resolve, 350));
          } catch {
            failed += 1;
          }
        }

        if (isZip && (entries.length > 0 || extraFiles.length > 0)) {
          const stamp = new Date().toISOString().slice(0, 10);
          downloadZip([...entries, ...extraFiles], zipName ?? `fees-export-${stamp}.zip`);
        }

        setBusy(false);
        if (failed > 0) toast.error(t("fees.bulkPartial", { failed }));
        else toast.success(t("fees.bulkDone", { count: items.length }));

        await safeLog({
          action: isZip ? "zip_download" : "pdf_download",
          scope: items.length > 0 ? scopeOf(items) : "fees",
          filters,
          documentIds: okIds.slice(0, 500),
          documentNumbers: okNumbers.slice(0, 500),
          documentCount: items.length,
          succeededCount: okIds.length,
          failedCount: failed,
          status: failed === 0 ? "success" : okIds.length > 0 ? "partial" : "failed",
        });
      }}
    >
      {busy ? (
        <Loader2 className="me-2 h-4 w-4 animate-spin" />
      ) : isZip ? (
        <FileArchive className="me-2 h-4 w-4" />
      ) : (
        <Download className="me-2 h-4 w-4" />
      )}
      {busy
        ? t("fees.bulkProgress", { done, total: items.length })
        : (label ??
          (isZip
            ? t("fees.bulkZip", { count: items.length })
            : t("fees.bulkDownload", { count: items.length })))}
    </Button>
  );
}

type SendState = {
  ref: FeeDocRef;
  status: "pending" | "sending" | "sent" | "skipped" | "failed";
  detail?: string;
};

/**
 * Emails a whole selection of invoices and receipts to their students, one send
 * at a time so a provider hiccup only affects one document. Per-document
 * delivery status stays on screen and only the failures are retried.
 */
export function BulkEmailButton({
  items,
  filters = {},
}: {
  items: FeeDocRef[];
  filters?: Record<string, string | number | boolean | null>;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [states, setStates] = useState<SendState[]>([]);

  const run = async (targets: FeeDocRef[]) => {
    setBusy(true);
    // Anything being retried goes back to "sending" while its turn comes up.
    setStates((prev) =>
      prev.map((s) =>
        targets.some((t2) => t2.id === s.ref.id && t2.kind === s.ref.kind)
          ? { ...s, status: "pending", detail: undefined }
          : s,
      ),
    );

    let sent = 0;
    let failed = 0;
    for (const target of targets) {
      const same = (s: SendState) => s.ref.id === target.id && s.ref.kind === target.kind;
      setStates((prev) => prev.map((s) => (same(s) ? { ...s, status: "sending" } : s)));
      try {
        const result: any = await emailFeeDocument({ data: { kind: target.kind, id: target.id } });
        const status: SendState["status"] =
          result?.status === "sent" ? "sent" : result?.status === "skipped" ? "skipped" : "failed";
        if (status === "sent") sent += 1;
        else failed += 1;
        setStates((prev) =>
          prev.map((s) => (same(s) ? { ...s, status, detail: result?.reason ?? undefined } : s)),
        );
      } catch (error) {
        failed += 1;
        const detail = error instanceof Error ? error.message : "internal_error";
        setStates((prev) => prev.map((s) => (same(s) ? { ...s, status: "failed", detail } : s)));
      }
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    setBusy(false);

    if (failed === 0) toast.success(t("fees.bulkEmailDone", { count: sent }));
    else toast.error(t("fees.bulkEmailPartial", { failed }));

    await safeLog({
      action: "email",
      scope: targets.length > 0 ? scopeOf(targets) : "fees",
      filters,
      documentIds: targets.map((x) => x.id).slice(0, 500),
      documentNumbers: targets
        .map((x) => x.number)
        .filter(Boolean)
        .slice(0, 500) as string[],
      documentCount: targets.length,
      succeededCount: sent,
      failedCount: failed,
      status: failed === 0 ? "success" : sent > 0 ? "partial" : "failed",
    });
  };

  const failures = states.filter((s) => s.status === "failed").map((s) => s.ref);

  return (
    <>
      <Button
        variant="outline"
        disabled={items.length === 0}
        onClick={() => {
          setStates(items.map((ref) => ({ ref, status: "pending" })));
          setOpen(true);
          void run(items);
        }}
      >
        <Mail className="me-2 h-4 w-4" />
        {t("fees.bulkEmail", { count: items.length })}
      </Button>

      <Dialog open={open} onOpenChange={(next) => (!busy ? setOpen(next) : null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("fees.bulkEmailTitle")}</DialogTitle>
          </DialogHeader>
          <ul className="max-h-80 space-y-1 overflow-y-auto text-sm">
            {states.map((s) => (
              <li
                key={`${s.ref.kind}-${s.ref.id}`}
                className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2"
              >
                <span className="min-w-0 truncate">
                  {s.ref.number ?? s.ref.id.slice(0, 8)}
                  <span className="ms-2 text-xs text-muted-foreground">
                    {t(`fees.docKinds.${s.ref.kind}`)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  {s.status === "sending" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <Badge
                    variant={
                      s.status === "sent"
                        ? "default"
                        : s.status === "failed"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {t(`fees.sendStates.${s.status}`)}
                  </Badge>
                </span>
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2">
            {failures.length > 0 ? (
              <Button variant="outline" disabled={busy} onClick={() => void run(failures)}>
                <RefreshCw className="me-2 h-4 w-4" />
                {t("fees.retryFailed", { count: failures.length })}
              </Button>
            ) : null}
            <Button variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
              {t("common.close")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
