/**
 * "My scholarships" — read-only for the student, plus the 14-day appeal.
 *
 * Amounts here are never computed in the browser: they are the figures finance
 * approved, and the reduction the student sees on the invoice comes from the
 * waiver line the award wrote.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { fileAppeal, myScholarships } from "@/lib/scholarships.functions";
import { canAppeal } from "@/lib/scholarships.schemas";
import { useMoney } from "@/lib/fees";

export function MyScholarships() {
  const { t, i18n } = useTranslation();
  const money = useMoney();
  const qc = useQueryClient();
  const load = useServerFn(myScholarships);
  const appeal = useServerFn(fileAppeal);
  const [statement, setStatement] = useState("");
  const [openFor, setOpenFor] = useState<string | null>(null);

  const { data } = useQuery({ queryKey: ["my-scholarships"], queryFn: () => load({}) });

  const submit = useMutation({
    mutationFn: (awardId: string) => appeal({ data: { awardId, statement } as never }),
    onSuccess: () => {
      toast.success(t("scholarships.appealSent"));
      setStatement("");
      setOpenFor(null);
      void qc.invalidateQueries({ queryKey: ["my-scholarships"] });
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  const awards = data?.awards ?? [];
  if (awards.length === 0) return null;
  const localised = (row: any) =>
    (i18n.language === "ar" ? row?.name_ar : row?.name_en) ?? row?.name_en ?? row?.name_ar ?? "";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("scholarships.mine")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {awards.map((a: any) => {
          const appealable = canAppeal(a.status, a.appeal_deadline) && !a.appeal;
          return (
            <div key={a.id} className="rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium">{localised(a.programme)}</p>
                  <p className="text-xs text-muted-foreground">{localised(a.term)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm">
                    {money(Number(a.final_amount ?? a.proposed_amount ?? 0), "SYP")}
                  </span>
                  <Badge variant={a.status === "active" ? "default" : "secondary"}>
                    {t(`scholarships.statuses.${a.status}`, { defaultValue: a.status })}
                  </Badge>
                </div>
              </div>

              {a.decision_reason && (
                <p className="mt-2 text-xs text-muted-foreground">{a.decision_reason}</p>
              )}

              {a.appeal && (
                <p className="mt-2 text-xs">
                  {t("scholarships.appealStatus")}:{" "}
                  {t(`scholarships.appealStatuses.${a.appeal.status}`, {
                    defaultValue: a.appeal.status,
                  })}
                  {a.appeal.outcome_reason ? ` — ${a.appeal.outcome_reason}` : ""}
                </p>
              )}

              {appealable && (
                <Dialog
                  open={openFor === a.id}
                  onOpenChange={(o) => setOpenFor(o ? a.id : null)}
                >
                  <DialogTrigger asChild>
                    <Button size="sm" variant="outline" className="mt-2">
                      {t("scholarships.appeal")}
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{t("scholarships.appeal")}</DialogTitle>
                    </DialogHeader>
                    <p className="text-sm text-muted-foreground">{t("scholarships.appealHint")}</p>
                    <Textarea
                      rows={5}
                      value={statement}
                      onChange={(e) => setStatement(e.target.value)}
                      placeholder={t("scholarships.appealPlaceholder")}
                    />
                    <DialogFooter>
                      <Button
                        disabled={statement.trim().length < 20 || submit.isPending}
                        onClick={() => submit.mutate(a.id)}
                      >
                        {t("common.submit", { defaultValue: "Submit" })}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
