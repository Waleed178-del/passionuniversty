/**
 * Qualified-substitute picker (leave → timetable, Phase 2).
 *
 * The list is not "every teacher" any more. It is the eligibility model's answer
 * for this specific class: someone who holds a competency the course requires or
 * has taught it before, who is not on leave that day and has no clashing class.
 * When the list is empty the approved rule applies — cancel the class.
 *
 * Assigning anyone outside the list is still possible, but only with a written
 * reason, which is recorded in the audit trail.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, History } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { suggestSubstitutes } from "@/lib/competencies.functions";

export interface Candidate {
  id: string;
  label: string;
}

export function SubstitutePicker({
  taskId,
  fallbackCandidates,
  value,
  onChange,
  overrideReason,
  onOverrideReasonChange,
}: {
  taskId: string;
  /** Everyone teaching-capable, used only when the scheduler overrides. */
  fallbackCandidates: Candidate[];
  value: string;
  onChange: (userId: string) => void;
  overrideReason: string;
  onOverrideReasonChange: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const suggest = useServerFn(suggestSubstitutes);
  const [showAll, setShowAll] = useState(false);

  const { data: eligible = [], isLoading } = useQuery({
    queryKey: ["substitute-suggestions", taskId],
    queryFn: () => suggest({ data: { taskId } }),
  });

  const eligibleIds = new Set(eligible.map((c) => c.userId));
  const overriding = showAll && !!value && !eligibleIds.has(value);

  return (
    <div className="min-w-52 flex-1 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label className="text-xs">{t("requests.leaveTasks.substitute")}</Label>
        <button
          type="button"
          className="text-xs text-muted-foreground underline"
          onClick={() => setShowAll((s) => !s)}
        >
          {showAll ? t("requests.leaveTasks.onlyQualified") : t("requests.leaveTasks.showAll")}
        </button>
      </div>

      {!showAll && !isLoading && eligible.length === 0 && (
        <p className="text-xs text-destructive">{t("requests.leaveTasks.noneQualified")}</p>
      )}

      <Select value={value} onValueChange={onChange}>
        <SelectTrigger>
          <SelectValue placeholder={t("requests.leaveTasks.choose")} />
        </SelectTrigger>
        <SelectContent>
          {(showAll
            ? fallbackCandidates.map((c) => ({
                userId: c.id,
                fullName: c.label,
                competencyMatch: false,
                taughtBefore: false,
                matchedCompetencies: [] as string[],
                score: 0,
              }))
            : eligible
          ).map((c) => (
            <SelectItem key={c.userId} value={c.userId}>
              <span className="flex items-center gap-2">
                <span>{c.fullName || c.userId.slice(0, 8)}</span>
                {c.competencyMatch && (
                  <Badge variant="secondary" className="gap-1 text-[10px]">
                    <GraduationCap className="h-3 w-3" />
                    {t("requests.leaveTasks.qualified")}
                  </Badge>
                )}
                {c.taughtBefore && (
                  <Badge variant="outline" className="gap-1 text-[10px]">
                    <History className="h-3 w-3" />
                    {t("requests.leaveTasks.taughtBefore")}
                  </Badge>
                )}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      {overriding && (
        <div className="space-y-1">
          <Label className="text-xs text-destructive">
            {t("requests.leaveTasks.overrideReason")}
          </Label>
          <Textarea
            rows={2}
            value={overrideReason}
            onChange={(e) => onOverrideReasonChange(e.target.value)}
            placeholder={t("requests.leaveTasks.overridePlaceholder")}
          />
        </div>
      )}
    </div>
  );
}
