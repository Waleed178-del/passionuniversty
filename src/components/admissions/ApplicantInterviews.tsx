/**
 * Applicant-facing interview scheduling and offer response.
 *
 * Booking goes through a server function rather than a direct write: claiming a
 * slot has to be atomic across concurrent applicants, and the interview row,
 * the notifications and the audit entry all belong to the same action.
 */
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarClock, Check, MapPin, Video, X } from "lucide-react";
import {
  bookInterviewSlot,
  cancelInterview,
  listInterviewSlots,
  listInterviews,
  respondToAdmissionOffer,
} from "@/lib/admissions-workflow.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

function when(value: string, locale: string) {
  return new Date(value).toLocaleString(locale, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function ApplicantInterviews({
  admissionId,
  decision,
  conditions,
  offerResponse,
}: {
  admissionId: string | null;
  decision: string | null;
  conditions: string | null;
  offerResponse: string | null;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === "ar" ? "ar-SY" : "en-GB";
  const qc = useQueryClient();
  const fetchSlots = useServerFn(listInterviewSlots);
  const fetchInterviews = useServerFn(listInterviews);
  const book = useServerFn(bookInterviewSlot);
  const cancel = useServerFn(cancelInterview);
  const respond = useServerFn(respondToAdmissionOffer);

  const slotsQuery = useQuery({
    queryKey: ["interview-slots"],
    queryFn: () => fetchSlots({ data: {} }),
  });
  const interviewsQuery = useQuery({
    queryKey: ["interviews"],
    queryFn: () => fetchInterviews({ data: {} }),
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["interview-slots"] });
    qc.invalidateQueries({ queryKey: ["interviews"] });
    qc.invalidateQueries({ queryKey: ["my-admission"] });
    qc.invalidateQueries({ queryKey: ["my-student"] });
  };

  const bookMutation = useMutation({
    mutationFn: (id: string) => book({ data: { id } }),
    onSuccess: () => {
      toast.success(t("admissions.slotBooked"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancel({ data: { id } }),
    onSuccess: () => {
      toast.success(t("admissions.interviewCancelled"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const respondMutation = useMutation({
    mutationFn: (response: "accepted" | "declined") =>
      respond({ data: { admissionId: admissionId!, response } }),
    onSuccess: () => {
      toast.success(t("admissions.offerRecorded"));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const interviews = ((interviewsQuery.data as any)?.interviews ?? []).filter(
    (i: any) => i.status !== "cancelled",
  );
  // Belt-and-braces with the server filter: never render a past slot as
  // bookable, even if the cached query outlives the slot's start time.
  const now = Date.now();
  const slots = ((slotsQuery.data as any)?.slots ?? [])
    .filter(
      (s: any) =>
        s.is_available && !s.booked_by_student_id && new Date(s.starts_at).getTime() > now,
    )
    .sort(
      (a: any, b: any) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
    );
  const hasScheduled = interviews.some((i: any) => i.status === "scheduled");

  return (
    <div className="mt-6 space-y-4">
      {decision === "conditional" && !offerResponse ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">{t("admissions.conditionalOffer")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">{conditions ?? "—"}</p>
            <div className="flex gap-2">
              <Button
                size="sm"
                disabled={respondMutation.isPending}
                onClick={() => respondMutation.mutate("accepted")}
              >
                <Check className="me-1 h-4 w-4" />
                {t("admissions.acceptOffer")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={respondMutation.isPending}
                onClick={() => respondMutation.mutate("declined")}
              >
                <X className="me-1 h-4 w-4" />
                {t("admissions.declineOffer")}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4" />
            {t("admissions.interviews")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {interviewsQuery.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : interviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("admissions.noInterview")}</p>
          ) : (
            interviews.map((i: any) => (
              <div
                key={i.id}
                className="flex items-center justify-between rounded-md border border-border p-3 text-sm"
              >
                <div>
                  <div className="font-medium">{when(i.starts_at, locale)}</div>
                  <div className="flex items-center gap-1 text-xs text-muted-foreground">
                    {i.mode === "online" ? (
                      <Video className="h-3 w-3" />
                    ) : (
                      <MapPin className="h-3 w-3" />
                    )}
                    {i.location_or_url ?? t(`admissions.mode.${i.mode}`)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={i.status === "completed" ? "default" : "secondary"}>
                    {t(`admissions.interviewStatus.${i.status}`)}
                  </Badge>
                  {i.status === "scheduled" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(i.id)}
                    >
                      {t("common.cancel")}
                    </Button>
                  ) : null}
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {!hasScheduled ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("admissions.bookSlot")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {slotsQuery.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("admissions.noSlots")}</p>
            ) : (
              slots.map((s: any) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-md border border-border p-3 text-sm"
                >
                  <div>
                    <div className="font-medium">{when(s.starts_at, locale)}</div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      {s.mode === "online" ? (
                        <Video className="h-3 w-3" />
                      ) : (
                        <MapPin className="h-3 w-3" />
                      )}
                      {s.location_or_url ?? t(`admissions.mode.${s.mode}`)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    disabled={bookMutation.isPending}
                    onClick={() => bookMutation.mutate(s.id)}
                  >
                    {t("admissions.book")}
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
