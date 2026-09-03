/**
 * Reviewer queue for instructor / trainer applications.
 * Approval grants the `teacher` role and drops the default `student` role in a
 * single audited server decision — this UI only carries the intent.
 */
import { maskNationalId } from "@/lib/national-id";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataState } from "@/components/common/DataState";
import {
  decideInstructorApplication,
  getInstructorApplication,
  listInstructorApplications,
} from "@/lib/intake.functions";

type Status = "pending" | "approved" | "rejected";

export function InstructorApplicationQueue() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [status, setStatus] = useState<Status>("pending");
  const [openId, setOpenId] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const list = useServerFn(listInstructorApplications);
  const detail = useServerFn(getInstructorApplication);
  const decide = useServerFn(decideInstructorApplication);

  const query = useQuery({
    queryKey: ["instructor-applications", status],
    queryFn: () => list({ data: { status, page: 1, pageSize: 20 } }),
  });

  const detailQuery = useQuery({
    queryKey: ["instructor-application-detail", openId],
    enabled: !!openId,
    queryFn: () => detail({ data: { applicationId: openId! } }),
  });

  const decision = useMutation({
    mutationFn: (approve: boolean) => decide({ data: { applicationId: openId!, approve, note } }),
    onSuccess: () => {
      toast.success(t("intake.review.decided"));
      setOpenId(null);
      setNote("");
      void qc.invalidateQueries({ queryKey: ["instructor-applications"] });
    },
    onError: () => toast.error(t("common.error")),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t("intake.review.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={status} onValueChange={(v) => setStatus(v as Status)}>
          <TabsList>
            <TabsTrigger value="pending">{t("intake.review.pending")}</TabsTrigger>
            <TabsTrigger value="approved">{t("intake.review.approved")}</TabsTrigger>
            <TabsTrigger value="rejected">{t("intake.review.rejected")}</TabsTrigger>
          </TabsList>
        </Tabs>

        <DataState
          isLoading={query.isLoading}
          error={query.error}
          isEmpty={(query.data?.rows.length ?? 0) === 0}
        >
          <ul className="divide-y divide-border">
            {(query.data?.rows ?? []).map((row) => (
              <li key={row.id} className="space-y-2 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{row.full_name}</span>
                  <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                    {row.reference_code}
                  </code>
                  <Badge variant="outline">{t(`intake.review.${row.status}`)}</Badge>
                  <span className="text-xs text-muted-foreground">{row.email}</span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="ms-auto"
                    onClick={() => setOpenId(openId === row.id ? null : row.id)}
                  >
                    {t("intake.review.open")}
                  </Button>
                </div>

                {openId === row.id && (
                  <div className="space-y-3 rounded-md border border-border bg-muted/30 p-3 text-sm">
                    <div className="flex flex-wrap gap-2">
                      {(row.competencies ?? []).map((c) => (
                        <Badge key={c} variant="secondary">
                          {t(`intake.competencies.${c}`, { defaultValue: c })}
                        </Badge>
                      ))}
                    </div>
                    <p className="text-muted-foreground">
                      {t("intake.fields.nationalId")}: {maskNationalId(row.national_id_last4)} ·{" "}
                      {row.phone}
                    </p>
                    <ul className="space-y-1">
                      {(detailQuery.data?.files ?? []).map((f) => (
                        <li key={f.id} className="flex items-center gap-2">
                          <span className="min-w-0 flex-1 truncate">
                            {t(`intake.files.labels.${f.category}`, {
                              defaultValue: f.category,
                            })}
                            {" — "}
                            {f.originalFilename}
                          </span>
                          {f.url ? (
                            <a
                              href={f.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-primary hover:underline"
                            >
                              {t("intake.review.view")}
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                    {row.status === "pending" && (
                      <div className="space-y-2">
                        <Textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder={t("intake.review.notePlaceholder")}
                          maxLength={1000}
                        />
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            size="sm"
                            disabled={decision.isPending}
                            onClick={() => decision.mutate(true)}
                          >
                            {t("intake.review.approve")}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="destructive"
                            disabled={decision.isPending}
                            onClick={() => decision.mutate(false)}
                          >
                            {t("intake.review.reject")}
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </DataState>
      </CardContent>
    </Card>
  );
}
