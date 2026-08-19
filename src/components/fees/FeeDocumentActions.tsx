import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2, Mail } from "lucide-react";

import { Button } from "@/components/ui/button";
import { emailFeeDocument } from "@/lib/pdf-docs.functions";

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
