import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Download, Eye, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { downloadBase64 } from "@/lib/download";

/**
 * Opens a server-generated PDF in an in-page viewer before download.
 * The document is fetched only when the viewer is opened and the blob URL is
 * revoked on close so nothing leaks between openings.
 */
export function PdfPreviewButton({
  fetchPdf,
  title,
  label,
  size = "sm",
  variant = "outline",
}: {
  fetchPdf: () => Promise<{ filename: string; base64: string }>;
  title?: string;
  label?: string;
  size?: "sm" | "default";
  variant?: "outline" | "default" | "secondary" | "ghost";
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [doc, setDoc] = useState<{ filename: string; base64: string; url: string } | null>(null);
  const urlRef = useRef<string | null>(null);

  const release = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setDoc(null);
  };

  useEffect(() => release, []);

  const load = async () => {
    setBusy(true);
    try {
      const result = await fetchPdf();
      const binary = atob(result.base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      urlRef.current = url;
      setDoc({ ...result, url });
      setOpen(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button size={size} variant={variant} disabled={busy} onClick={load}>
        {busy ? (
          <Loader2 className="me-2 h-4 w-4 animate-spin" />
        ) : (
          <Eye className="me-2 h-4 w-4" />
        )}
        {label ?? t("documents.preview")}
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) release();
        }}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="min-w-0 truncate">
              {title ?? doc?.filename ?? t("documents.preview")}
            </DialogTitle>
          </DialogHeader>
          {doc ? (
            <>
              <iframe
                src={doc.url}
                title={doc.filename}
                className="h-[65vh] w-full rounded-md border border-border bg-muted"
              />
              <div className="flex justify-end">
                <Button onClick={() => downloadBase64(doc.base64, doc.filename)}>
                  <Download className="me-2 h-4 w-4" />
                  {t("documents.downloadPdf")}
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
