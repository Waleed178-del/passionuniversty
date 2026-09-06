/**
 * Timetable impact of an approved leave.
 *
 * Every class inside the leave gets one mandatory decision: hand it to a
 * substitute, or cancel it (students are notified automatically). The leave is
 * only fully processed when nothing is left pending, which is what this panel
 * makes visible to the scheduler.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarX2, UserCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  listLeaveScheduleTasks,
  resolveLeaveScheduleTask,
} from "@/lib/leave-schedule.functions";

interface Candidate {
  id: string;
  label: string;
}

export function LeaveScheduleTasks({
  requestId,
  canResolve,
  candidates,
}: {
  requestId: string;
  canResolve: boolean;
  candidates: Candidate[];
}) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const listTasks = useServerFn(listLeaveScheduleTasks);
  const resolveTask = useServerFn(resolveLeaveScheduleTask);
  const [substitute, setSubstitute] = useState<Record<string, string>>({});

  const { data: tasks = [] } = useQuery({
    queryKey: ["leave-schedule-tasks", requestId],
    queryFn: () => listTasks({ data: { requestId } }),
  });

  const resolve = useMutation({
    mutationFn: (input: { taskId: string; action: "reassign" | "cancel" }) =>
      resolveTask({
        data: {
          taskId: input.taskId,
          action: input.action,
          substituteInstructorId:
            input.action === "reassign" ? substitute[input.taskId] : undefined,
        },
      }),
    onSuccess: (result) => {
      toast.success(
        result.action === "cancel"
          ? t("requests.leaveTasks.cancelled", { count: result.studentsNotified })
          : t("requests.leaveTasks.reassigned"),
      );
      void qc.invalidateQueries({ queryKey: ["leave-schedule-tasks", requestId] });
      void qc.invalidateQueries({ queryKey: ["requests-queue"] });
    },
    onError: (e: Error) => toast.error(t(`errors.${e.message}`, { defaultValue: e.message })),
  });

  if (tasks.length === 0) return null;
  const pending = tasks.filter((task: any) => task.status === "pending").length;

  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{t("requests.leaveTasks.title")}</p>
        <Badge variant={pending > 0 ? "destructive" : "secondary"}>
          {pending > 0
            ? t("requests.leaveTasks.pending", { count: pending })
            : t("requests.leaveTasks.done")}
        </Badge>
      </div>
      <p className="text-xs text-muted-foreground">{t("requests.leaveTasks.rule")}</p>

      <ul className="space-y-3">
        {tasks.map((task: any) => {
          const session = task.class_sessions;
          const course = task.courses;
          const date = session?.scheduled_date
            ? new Date(session.scheduled_date).toLocaleDateString(
                i18n.language === "ar" ? "ar" : "en-GB",
              )
            : "—";
          return (
            <li key={task.id} className="rounded-md bg-muted/40 p-2 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium">{course?.code ?? "—"}</span> · {date}
                  {session?.start_time ? ` · ${String(session.start_time).slice(0, 5)}` : ""}
                </span>
                {task.status === "pending" ? (
                  <Badge variant="outline">{t("requests.leaveTasks.statusPending")}</Badge>
                ) : (
                  <Badge variant={task.status === "cancelled" ? "destructive" : "secondary"}>
                    {t(`requests.leaveTasks.status_${task.status}`)}
                  </Badge>
                )}
              </div>

              {task.status === "pending" && canResolve && (
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="min-w-52 flex-1">
                    <Label className="text-xs">{t("requests.leaveTasks.substitute")}</Label>
                    <Select
                      value={substitute[task.id] ?? ""}
                      onValueChange={(v) => setSubstitute((s) => ({ ...s, [task.id]: v }))}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t("requests.leaveTasks.choose")} />
                      </SelectTrigger>
                      <SelectContent>
                        {candidates.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={resolve.isPending || !substitute[task.id]}
                    onClick={() => resolve.mutate({ taskId: task.id, action: "reassign" })}
                  >
                    <UserCheck className="me-1 h-4 w-4" />
                    {t("requests.leaveTasks.reassign")}
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={resolve.isPending}
                    onClick={() => resolve.mutate({ taskId: task.id, action: "cancel" })}
                  >
                    <CalendarX2 className="me-1 h-4 w-4" />
                    {t("requests.leaveTasks.cancel")}
                  </Button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
