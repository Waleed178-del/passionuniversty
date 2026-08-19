import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, Loader2, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  emailFeeDocument,
  invoicePdfDocument,
  receiptPdfDocument,
} from "@/lib/pdf-docs.functions";
import { downloadBase64 } from "@/lib/download";

/**
 * Emails an invoice or receipt PDF to the student. Staff-only surface: the
 * server function re-checks the role, this only reports the outbox outcome.
 */
export function EmailDocumentButton({
  kind,
  id,
  label,
}: {
  kind: "invoice" | "receipt";
  id: string;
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
          if (result?.status === "sent") toast.success(t("fees.emailSent"));
          else if (result?.status === "skipped")
            toast.warning(t("fees.emailSkipped", { defaultValue: t("fees.emailSkipped") }));
          else toast.error(t("fees.emailFailed"));
        } catch (error) {
          const message = error instanceof Error ? error.message : "internal_error";
          toast.error(t(`errors.${message}`, { defaultValue: message }));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? (
        <Loader2 className="me-2 h-4 w-4 animate-spin" />
      ) : (
        <Mail className="me-2 h-4 w-4" />
      )}
      {label ?? t("fees.emailDocument")}
    </Button>
  );
}

/**
 * Downloads several billing PDFs in one action. Documents are rendered on the
 * server one at a time (a burst of parallel renders is what makes the worker
 * time out) and each file is saved as it arrives, with a short gap so the
 * browser does not collapse the downloads into one.
 */
export function BulkPdfDownloadButton({
  items,
  label,
}: {
  items: { kind: "invoice" | "receipt"; id: string }[];
  label?: string;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);

  return (
    <Button
      variant="outline"
      disabled={busy || items.length === 0}
      onClick={async () => {
        setBusy(true);
        setDone(0);
        let failed = 0;
        for (const item of items) {
          try {
            const doc =
              item.kind === "invoice"
                ? await invoicePdfDocument({ data: { invoiceId: item.id } })
                : await receiptPdfDocument({ data: { receiptId: item.id } });
            downloadBase64(doc.base64, doc.filename);
            setDone((n) => n + 1);
            await new Promise((resolve) => setTimeout(resolve, 350));
          } catch {
            failed += 1;
          }
        }
        setBusy(false);
        if (failed > 0) toast.error(t("fees.bulkPartial", { failed }));
        else toast.success(t("fees.bulkDone", { count: items.length }));
      }}
    >
      {busy ? (
        <Loader2 className="me-2 h-4 w-4 animate-spin" />
      ) : (
        <Download className="me-2 h-4 w-4" />
      )}
      {busy
        ? t("fees.bulkProgress", { done, total: items.length })
        : (label ?? t("fees.bulkDownload", { count: items.length }))}
    </Button>
  );
}
