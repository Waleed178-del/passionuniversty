import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadBase64 } from "@/lib/download";

/**
 * Downloads a server-generated PDF. The caller supplies the fetch so this stays
 * agnostic about which document is being produced.
 */
export function PdfDownloadButton({
  fetchPdf,
  label,
  size = "sm",
  variant = "outline",
}: {
  fetchPdf: () => Promise<{ filename: string; base64: string }>;
  label?: string;
  size?: "sm" | "default";
  variant?: "outline" | "default" | "secondary" | "ghost";
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  return (
    <Button
      size={size}
      variant={variant}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          const result = await fetchPdf();
          downloadBase64(result.base64, result.filename);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t("common.error"));
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? (
        <Loader2 className="me-2 h-4 w-4 animate-spin" />
      ) : (
        <Download className="me-2 h-4 w-4" />
      )}
      {label ?? t("documents.downloadPdf")}
    </Button>
  );
}
