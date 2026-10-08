/**
 * Where operations alerts go, and the escalation trail.
 *
 * Approved decision: one dedicated group mailbox, never individuals and never a
 * list derived from job titles. Nothing is sent until the group exists AND
 * holds at least two named members, so this card is literally the switch that
 * unblocks alerting — the banner states plainly which of the two is missing.
 */
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { MailCheck, MailWarning } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { alertRouting, saveAlertRouting } from "@/lib/ops.functions";

export function AlertRoutingCard() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const fetchRouting = useServerFn(alertRouting);
  const save = useServerFn(saveAlertRouting);

  const { data } = useQuery({
    queryKey: ["ops-alert-routing"],
    queryFn: () => fetchRouting(),
  });

  const [group, setGroup] = useState("");
  const [members, setMembers] = useState("");
  const [escalation, setEscalation] = useState("");

  // Seed the form from the stored configuration once it arrives.
  useEffect(() => {
    if (!data) return;
    setGroup(data.config.groupAddress ?? "");
    setMembers((data.config.groupMembers ?? []).join("\n"));
    setEscalation(data.config.escalationAddress ?? "");
  }, [data]);

  const mutation = useMutation({
    mutationFn: () =>
      save({
        data: {
          groupAddress: group.trim(),
          members: members
            .split(/[\n,;]+/)
            .map((m) => m.trim())
            .filter(Boolean),
          escalationAddress: escalation.trim(),
        },
      }),
    onSuccess: () => {
      toast.success(t("ops.routing.saved"));
      void qc.invalidateQueries({ queryKey: ["ops-alert-routing"] });
    },
    onError: (e: Error) =>
      toast.error(
        e.message === "invalid_input" ? t("ops.routing.invalid") : t("ops.routing.saveFailed"),
      ),
  });

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language === "ar" ? "ar" : "en-GB");
  const routing = data?.routing;
  const delivering = routing?.deliver === true;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {delivering ? (
            <MailCheck className="h-4 w-4 text-primary" />
          ) : (
            <MailWarning className="h-4 w-4 text-destructive" />
          )}
          {t("ops.routing.title")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div
          className={
            delivering
              ? "rounded-md border border-primary/40 bg-primary/5 p-3 text-sm"
              : "rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
          }
        >
          <p className="font-medium">
            {delivering ? t("ops.routing.active") : t("ops.routing.blocked")}
          </p>
          <p className="mt-1 text-muted-foreground">
            {delivering
              ? t("ops.routing.activeDetail", {
                  address: routing.to,
                  count: routing.memberCount,
                  hours: data?.ackDeadlineHours ?? 4,
                })
              : (routing?.detail ?? t("ops.routing.blockedUnknown"))}
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="ops-group">{t("ops.routing.groupAddress")}</Label>
            <Input
              id="ops-group"
              type="email"
              value={group}
              placeholder="ops-alerts@piu-syr.education"
              onChange={(e) => setGroup(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">{t("ops.routing.groupHint")}</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="ops-escalation">{t("ops.routing.escalationAddress")}</Label>
            <Input
              id="ops-escalation"
              type="email"
              value={escalation}
              placeholder="cto@piu-syr.education"
              onChange={(e) => setEscalation(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {t("ops.routing.escalationHint", { hours: data?.ackDeadlineHours ?? 4 })}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="ops-members">
            {t("ops.routing.members", { min: data?.minMembers ?? 2 })}
          </Label>
          <Textarea
            id="ops-members"
            rows={3}
            value={members}
            placeholder={"rania@piu-syr.education\nomar@piu-syr.education"}
            onChange={(e) => setMembers(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            {t("ops.routing.membersHint", { min: data?.minMembers ?? 2 })}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>
            {t("ops.routing.save")}
          </Button>
          {data?.updatedAt ? (
            <span className="text-xs text-muted-foreground">
              {t("ops.routing.updatedAt", { when: fmt(data.updatedAt) })}
            </span>
          ) : null}
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">{t("ops.routing.escalationLog")}</p>
          {(data?.escalationLog.length ?? 0) === 0 ? (
            <p className="text-xs text-muted-foreground">{t("ops.routing.escalationLogEmpty")}</p>
          ) : (
            <div className="space-y-2">
              {data?.escalationLog.map((row) => (
                <div key={row.id} className="rounded-md border p-2 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={row.level === "error" ? "destructive" : "secondary"}>
                      {row.event === "ops.alert_escalated"
                        ? t("ops.routing.eventEscalated")
                        : t("ops.routing.eventUnrouted")}
                    </Badge>
                    <span className="font-mono">
                      {String(
                        (row.detail as Record<string, unknown> | null)?.["alertKey"] ??
                          (row.detail as Record<string, unknown> | null)?.["pending"] ??
                          "",
                      )}
                    </span>
                    <span className="text-muted-foreground">{fmt(row.created_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
