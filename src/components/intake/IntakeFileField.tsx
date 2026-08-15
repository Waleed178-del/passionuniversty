/**
 * Multi-file intake field with drag-and-drop.
 *
 * Every acceptance rule comes from `intake-files.ts`, so what the browser
 * blocks and what the server re-checks can never drift.
 */
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Loader2, Paperclip, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { uploadFile, DOCS_BUCKET } from "@/lib/storage";
import { acceptFor, checkIntakeFile, ruleFor, type IntakeFileCategory } from "@/lib/intake-files";
import type { IntakeFileDescriptorValue } from "@/lib/intake.schemas";

interface Props {
  category: IntakeFileCategory;
  value: IntakeFileDescriptorValue[];
  onChange: (files: IntakeFileDescriptorValue[]) => void;
  folder: string;
}

function formatSize(bytes: number) {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function IntakeFileField({ category, value, onChange, folder }: Props) {
  const { t } = useTranslation();
  const rule = ruleFor(category);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);

  async function accept(files: FileList | null) {
    if (!files || files.length === 0) return;
    const incoming = Array.from(files).slice(0, rule.maxFiles - value.length);
    if (value.length + files.length > rule.maxFiles) {
      toast.error(t("intake.files.tooMany", { count: rule.maxFiles }));
      if (incoming.length === 0) return;
    }
    setBusy(true);
    try {
      const added: IntakeFileDescriptorValue[] = [];
      for (const file of incoming) {
        const issue = checkIntakeFile(category, file);
        if (issue) {
          toast.error(
            t(`intake.files.${issue}`, {
              types: rule.extensions.join(", ").toUpperCase(),
              size: formatSize(rule.maxBytes),
              count: rule.maxFiles,
            }),
          );
          continue;
        }
        const storageRef = await uploadFile(DOCS_BUCKET, file, folder);
        added.push({
          originalFilename: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          storageRef,
        });
      }
      if (added.length > 0) onChange([...value, ...added]);
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      toast.error(
        code === "UPLOAD_RATE_LIMITED"
          ? t("upload.rateLimited")
          : code === "UPLOAD_NOT_PERMITTED"
            ? t("upload.notPermitted")
            : t("upload.failed"),
      );
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  const full = value.length >= rule.maxFiles;

  return (
    <div className="space-y-2">
      <input
        ref={inputRef}
        type="file"
        multiple={rule.multiple}
        accept={acceptFor(category)}
        className="hidden"
        onChange={(e) => void accept(e.target.files)}
      />

      {!full && (
        <div
          role="button"
          tabIndex={0}
          aria-label={t(`intake.files.labels.${category}`)}
          onClick={() => inputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void accept(e.dataTransfer.files);
          }}
          className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed p-4 text-center text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
            dragging ? "border-primary bg-primary/5" : "border-border bg-muted/30"
          }`}
        >
          {busy ? (
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          ) : (
            <UploadCloud className="h-5 w-5 text-muted-foreground" />
          )}
          <span className="font-medium">{t("intake.files.dropHint")}</span>
          <span className="text-xs text-muted-foreground">
            {rule.extensions.join(", ").toUpperCase()} · {formatSize(rule.maxBytes)}
            {rule.multiple ? ` · ${t("intake.files.upTo", { count: rule.maxFiles })}` : ""}
          </span>
        </div>
      )}

      {value.length > 0 && (
        <ul className="space-y-1">
          {value.map((f) => (
            <li
              key={f.storageRef}
              className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm"
            >
              <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{f.originalFilename}</span>
              <span className="shrink-0 text-xs text-muted-foreground">
                {formatSize(f.sizeBytes)}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                aria-label={t("common.delete")}
                onClick={() => onChange(value.filter((x) => x.storageRef !== f.storageRef))}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
