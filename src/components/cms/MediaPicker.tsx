import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { registerMediaAsset } from "@/lib/cms-blocks.functions";
import { CMS_MEDIA_FOLDER, useMediaLibrary } from "@/lib/media";
import { MEDIA_BUCKET, uploadFile } from "@/lib/storage";

export function MediaPicker({
  value,
  onChange,
  optional = false,
  label,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  optional?: boolean;
  label?: string;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: library = [] } = useMediaLibrary();
  const [altAr, setAltAr] = useState("");
  const [altEn, setAltEn] = useState("");
  const [busy, setBusy] = useState(false);
  const selected = library.find((asset) => asset.id === value);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!altAr.trim() || !altEn.trim()) {
      toast.error(t("cms.blocks.altRequired"));
      return;
    }
    setBusy(true);
    try {
      const ref = await uploadFile(MEDIA_BUCKET, file, CMS_MEDIA_FOLDER);
      const asset = await registerMediaAsset({
        data: {
          bucket_path: ref,
          mime_type: file.type || null,
          bytes: file.size,
          alt_ar: altAr.trim(),
          alt_en: altEn.trim(),
        },
      });
      await qc.invalidateQueries({ queryKey: ["media-assets"] });
      onChange((asset as { id: string }).id);
      setAltAr("");
      setAltEn("");
      toast.success(t("cms.blocks.uploaded"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <Label>{label ?? t("cms.blocks.media")}</Label>
        {optional && value ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => onChange(null)}>
            <X className="me-1 h-4 w-4" />
            {t("cms.blocks.removeMedia")}
          </Button>
        ) : null}
      </div>
      <Select
        value={value ?? "none"}
        onValueChange={(next) => onChange(next === "none" ? null : next)}
      >
        <SelectTrigger>
          <SelectValue placeholder={t("cms.blocks.pickMedia")} />
        </SelectTrigger>
        <SelectContent>
          {optional ? <SelectItem value="none">{t("cms.blocks.noMedia")}</SelectItem> : null}
          {library.map((asset) => (
            <SelectItem key={asset.id} value={asset.id}>
              {asset.alt_en || asset.alt_ar}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {selected?.url ? (
        <img
          src={selected.url}
          alt={selected.alt_en || selected.alt_ar}
          className="h-32 w-full rounded-md object-cover"
        />
      ) : null}
      <div className="grid gap-2 md:grid-cols-2">
        <Input
          dir="rtl"
          value={altAr}
          onChange={(event) => setAltAr(event.target.value)}
          placeholder={t("cms.blocks.field.altAr")}
        />
        <Input
          value={altEn}
          onChange={(event) => setAltEn(event.target.value)}
          placeholder={t("cms.blocks.field.altEn")}
        />
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
      >
        {busy ? (
          <Loader2 className="me-2 h-4 w-4 animate-spin" />
        ) : (
          <ImagePlus className="me-2 h-4 w-4" />
        )}
        {t("cms.blocks.upload")}
      </Button>
    </div>
  );
}
