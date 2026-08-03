/**
 * Staff-side interview administration: publish slots, review booked
 * interviews, record an outcome. Slot publication and outcome recording are
 * server functions so notifications and the audit trail stay attached to the
 * action instead of relying on the browser to remember them.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarPlus, Trash2 } from "lucide-react";
import {
  cancelInterview,
  completeInterview,
  createInterviewSlots,
  deleteInterviewSlot,
  listInterviewSlots,
  listInterviews,
} from "@/lib/admissions-workflow.functions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";

export function InterviewAdmin() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const fetchSlots = useServerFn(listInterviewSlots);
  const fetchInterviews = useServerFn(listInterviews);
  const create = useServerFn(createInterviewSlots);
  const remove = useServerFn(deleteInterviewSlot);
  const complete = useServerFn(completeInterview);
  const cancel = useServerFn(cancelInterview);

  const [starts, setStarts] = useState("");
  const [minutes, setMinutes] = useState("30");
  const [mode, setMode] = useState<"in_person" | "online">("online");
  const [location, setLocation] = useState("");
  const [outcomeFor, setOutcomeFor] = useState<any | null>(null);
  const [result, setResult] = useState<"pass" | "fail" | "inconclusive">("pass");
  const [notes, setNotes] = useState("");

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
  };

  const createMutation = useMutation({
    mutationFn: async () => {
      const start = new Date(starts);
      const end = new Date(start.getTime() + Number(minutes) * 60_000);
      return create({
        data: {
          slots: [
            {
              starts_at: start.toISOString(),
              ends_at: end.toISOString(),
              mode,
              location_or_url: location || null,
            },
          ],
        },
      });
    },
    onSuccess: () => {
      toast.success(t("admissions.slotCreated"));
      setStarts("");
      setLocation("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const completeMutation = useMutation({
    mutationFn: () =>
      complete({ data: { interviewId: outcomeFor.id, result, notes: notes || null } }),
    onSuccess: () => {
      toast.success(t("admissions.outcomeSaved"));
      setOutcomeFor(null);
      setNotes("");
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancel({ data: { id } }),
    onSuccess: invalidate,
    onError: (e: Error) => toast.error(e.message),
  });

  const slots = (slotsQuery.data as any)?.slots ?? [];
  const interviews = (interviewsQuery.data as any)?.interviews ?? [];

  return (
    <div className="mt-6 grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarPlus className="h-4 w-4" />
            {t("admissions.publishSlot")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("admissions.startsAt")}</Label>
              <Input
                type="datetime-local"
                value={starts}
                onChange={(e) => setStarts(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("admissions.durationMinutes")}</Label>
              <Input
                type="number"
                min={10}
                max={180}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
              />
            </div>
          </div>
          <div>
            <Label>{t("admissions.modeLabel")}</Label>
            <Select value={mode} onValueChange={(v) => setMode(v as "in_person" | "online")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="online">{t("admissions.mode.online")}</SelectItem>
                <SelectItem value="in_person">{t("admissions.mode.in_person")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("admissions.locationOrUrl")}</Label>
            <Input value={location} onChange={(e) => setLocation(e.target.value)} />
          </div>
          <Button
            disabled={!starts || createMutation.isPending}
            onClick={() => createMutation.mutate()}
          >
            {t("admissions.publish")}
          </Button>

          <div className="space-y-2 pt-2">
            {slotsQuery.isLoading ? (
              <Skeleton className="h-16 w-full" />
            ) : slots.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("admissions.noSlots")}</p>
            ) : (
              slots.map((s: any) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded-md border border-border p-2 text-sm"
                >
                  <div>
                    <div>{new Date(s.starts_at).toLocaleString()}</div>
                    <div className="text-xs text-muted-foreground">
                      {t(`admissions.mode.${s.mode}`)} · {s.location_or_url ?? "—"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={s.booked_by_student_id ? "default" : "outline"}>
                      {s.booked_by_student_id ? t("admissions.booked") : t("admissions.open")}
                    </Badge>
                    {!s.booked_by_student_id ? (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("common.delete")}
                        onClick={() => deleteMutation.mutate(s.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("admissions.scheduledInterviews")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {interviewsQuery.isLoading ? (
            <Skeleton className="h-16 w-full" />
          ) : interviews.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("admissions.noInterview")}</p>
          ) : (
            interviews.map((i: any) => (
              <div key={i.id} className="rounded-md border border-border p-3 text-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-medium">
                      {i.students?.student_number ?? "—"} · {new Date(i.starts_at).toLocaleString()}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t(`admissions.mode.${i.mode}`)} · {i.location_or_url ?? "—"}
                    </div>
                  </div>
                  <Badge variant={i.status === "completed" ? "default" : "secondary"}>
                    {t(`admissions.interviewStatus.${i.status}`)}
                  </Badge>
                </div>
                {i.status === "scheduled" ? (
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      onClick={() => {
                        setOutcomeFor(i);
                        setResult("pass");
                        setNotes(i.notes ?? "");
                      }}
                    >
                      {t("admissions.recordOutcome")}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => cancelMutation.mutate(i.id)}>
                      {t("common.cancel")}
                    </Button>
                  </div>
                ) : i.result ? (
                  <div className="mt-2 text-xs text-muted-foreground">
                    {t(`admissions.result.${i.result}`)} · {i.notes ?? "—"}
                  </div>
                ) : null}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Dialog open={!!outcomeFor} onOpenChange={(v) => !v && setOutcomeFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("admissions.recordOutcome")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("admissions.resultLabel")}</Label>
              <Select value={result} onValueChange={(v) => setResult(v as typeof result)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="pass">{t("admissions.result.pass")}</SelectItem>
                  <SelectItem value="fail">{t("admissions.result.fail")}</SelectItem>
                  <SelectItem value="inconclusive">
                    {t("admissions.result.inconclusive")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("sis.notes")}</Label>
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
            </div>
          </div>
          <DialogFooter>
            <Button disabled={completeMutation.isPending} onClick={() => completeMutation.mutate()}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
