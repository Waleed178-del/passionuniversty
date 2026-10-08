/**
 * Data Protection Office: the data subject's own screen.
 *
 * The point of this page is that the answer is honest BEFORE anything is filed.
 * The retention schedule decides whether the government identifier may be
 * deleted, and when it may not, the refusal is shown in the exact wording of the
 * policy — same text, same source, as the refusal recorded on the request when
 * staff execute it. Nothing here is paraphrased.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useState } from "react";
import { Download, ShieldCheck } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { buildExportFilename } from "@/lib/gdpr";
import { exportMyData, myRetentionOutcome, requestAccountErasure } from "@/lib/gdpr.functions";

export const Route = createFileRoute("/_authenticated/data-protection")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Data Protection Office | Passion International University" },
      {
        name: "description",
        content:
          "Download a copy of your personal data, ask for your record to be deleted, and see the retention period the University must keep it for.",
      },
      {
        property: "og:title",
        content: "Data Protection Office | Passion International University",
      },
      {
        property: "og:description",
        content:
          "Your data rights at the University: personal-data copy, deletion requests, and the retention rules that apply to your record.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DataProtectionPage,
});

function DataProtectionPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const fetchOutcome = useServerFn(myRetentionOutcome);
  const runExport = useServerFn(exportMyData);
  const fileRequest = useServerFn(requestAccountErasure);
  const [note, setNote] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["retention-outcome"],
    queryFn: () => fetchOutcome(),
  });

  const exportData = useMutation({
    mutationFn: () => runExport(),
    onSuccess: (bundle) => {
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = buildExportFilename();
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t("privacy.exportReady"));
    },
    onError: () => toast.error(t("common.error")),
  });

  const submit = useMutation({
    mutationFn: () => fileRequest({ data: { note: note.trim() || undefined } }),
    onSuccess: () => {
      setNote("");
      toast.success(t("privacy.erasureRequested"));
      void qc.invalidateQueries({ queryKey: ["retention-outcome"] });
    },
    onError: (e: Error) =>
      toast.error(
        e.message === "invalid_input" ? t("privacy.erasurePending") : t("privacy.erasureGeneric"),
      ),
  });

  const fmt = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language === "ar" ? "ar" : "en-GB");
  const retained = data?.identifier === "retain";

  return (
    <div className="space-y-6">
      <PageHeader title={t("dpo.title")} description={t("dpo.subtitle")} />

      {isLoading ? (
        <ListSkeleton rows={4} />
      ) : (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="h-4 w-4" />
                {t("dpo.outcomeTitle")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Badge variant={retained ? "secondary" : "default"}>
                  {retained ? t("dpo.retained") : t("dpo.erasable")}
                </Badge>
                <span className="text-muted-foreground">
                  {t(`dpo.states.${data?.state ?? "no_record"}`)}
                </span>
                {data?.retainedUntil ? (
                  <span className="text-muted-foreground">
                    {t("dpo.until", { date: fmt(data.retainedUntil) })}
                  </span>
                ) : null}
              </div>

              {/* Verbatim policy wording — deliberately not translated or reworded. */}
              {data?.message ? (
                <p className="rounded-md border bg-muted/40 p-3 text-sm leading-relaxed">
                  {data.message}
                </p>
              ) : null}
              {data?.transcriptNotice ? (
                <p className="rounded-md border bg-muted/40 p-3 text-sm leading-relaxed">
                  {data.transcriptNotice}
                </p>
              ) : null}
              {data?.hold ? (
                <p className="text-xs text-muted-foreground">
                  {t("dpo.holdReason", { reason: data.hold.reason })}
                </p>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t("dpo.contact")}{" "}
                <a className="underline" href={`mailto:${data?.dpoEmail ?? ""}`}>
                  {data?.dpoEmail}
                </a>
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("dpo.requestTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("dpo.requestHint")}</p>
              <div className="space-y-2">
                <Label htmlFor="dpo-note">{t("dpo.noteLabel")}</Label>
                <Textarea
                  id="dpo-note"
                  rows={3}
                  value={note}
                  maxLength={1000}
                  placeholder={t("dpo.notePlaceholder")}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" disabled={submit.isPending || data?.pending}>
                    {data?.pending ? t("dpo.alreadyOpen") : t("dpo.submit")}
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>{t("dpo.submit")}</AlertDialogTitle>
                    <AlertDialogDescription>
                      {retained ? (data?.message ?? t("dpo.confirm")) : t("dpo.confirm")}
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
                    <AlertDialogAction onClick={() => submit.mutate()}>
                      {t("dpo.submit")}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>

              {(data?.history.length ?? 0) > 0 ? (
                <div className="space-y-1 pt-2">
                  <p className="text-sm font-medium">{t("dpo.historyTitle")}</p>
                  {data?.history.map((row: { id: string; status: string; createdAt: string }) => (
                    <p key={row.id} className="text-xs text-muted-foreground">
                      {fmt(row.createdAt)} — {row.status}
                    </p>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">{t("privacy.exportTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{t("privacy.exportHint")}</p>
              <Button
                variant="outline"
                disabled={exportData.isPending}
                onClick={() => exportData.mutate()}
              >
                <Download className="me-2 h-4 w-4" />
                {t("privacy.exportTitle")}
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
