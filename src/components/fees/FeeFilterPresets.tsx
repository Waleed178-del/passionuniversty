import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookmarkPlus, Loader2, Trash2 } from "lucide-react";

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
import {
  deleteFeeFilterPreset,
  listFeeFilterPresets,
  saveFeeFilterPreset,
} from "@/lib/fees-exports.functions";

export type FeeFilterValue = {
  status: string;
  documentType: "all" | "invoice" | "receipt";
  issuedFrom: string;
  issuedTo: string;
};

/**
 * Saved filter presets for the fees screen. Presets live in the database (not
 * localStorage) so a user's own combinations follow them across sessions and
 * devices; RLS keeps them private per user.
 */
export function FeeFilterPresets({
  value,
  onApply,
}: {
  value: FeeFilterValue;
  onApply: (value: FeeFilterValue) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [name, setName] = useState("");

  const { data: presets } = useQuery({
    queryKey: ["fee-filter-presets"],
    queryFn: () => listFeeFilterPresets() as Promise<any[]>,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["fee-filter-presets"] });

  const save = useMutation({
    mutationFn: () =>
      saveFeeFilterPreset({
        data: {
          name: name.trim(),
          status: value.status,
          documentType: value.documentType,
          issuedFrom: value.issuedFrom || null,
          issuedTo: value.issuedTo || null,
        },
      }),
    onSuccess: () => {
      toast.success(t("fees.presetSaved"));
      setName("");
      invalidate();
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteFeeFilterPreset({ data: { id } }),
    onSuccess: () => {
      toast.success(t("fees.presetDeleted"));
      invalidate();
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const [picked, setPicked] = useState("");

  return (
    <div className="flex flex-wrap items-end gap-3">
      <div className="w-56">
        <Label>{t("fees.presets")}</Label>
        <Select
          value={picked}
          onValueChange={(id) => {
            setPicked(id);
            const preset = (presets ?? []).find((p) => p.id === id);
            if (!preset) return;
            onApply({
              status: preset.status ?? "all",
              documentType: (preset.document_type ?? "all") as FeeFilterValue["documentType"],
              issuedFrom: preset.issued_from ?? "",
              issuedTo: preset.issued_to ?? "",
            });
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder={t("fees.presetPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            {(presets ?? []).length === 0 ? (
              <SelectItem value="none" disabled>
                {t("fees.noPresets")}
              </SelectItem>
            ) : (
              (presets ?? []).map((p: any) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </div>

      {picked && (presets ?? []).some((p: any) => p.id === picked) ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("fees.deletePreset")}
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate(picked);
            setPicked("");
          }}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      ) : null}

      <div className="w-48">
        <Label>{t("fees.presetName")}</Label>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("fees.presetNamePlaceholder")}
        />
      </div>
      <Button
        variant="outline"
        disabled={!name.trim() || save.isPending}
        onClick={() => save.mutate()}
      >
        {save.isPending ? (
          <Loader2 className="me-2 h-4 w-4 animate-spin" />
        ) : (
          <BookmarkPlus className="me-2 h-4 w-4" />
        )}
        {t("fees.savePreset")}
      </Button>
    </div>
  );
}
