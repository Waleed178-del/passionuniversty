import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useDirection } from "@/hooks/useDirection";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { CalendarDays, Clock, FileText, GraduationCap, Flag } from "lucide-react";
import { getCalendar } from "@/lib/calendar.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { useRealtimeRefresh } from "@/hooks/useRealtimeRefresh";

export const Route = createFileRoute("/_authenticated/calendar")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CalendarPage,
  head: () => ({
    meta: [
      { title: "Calendar — PIU Portal" },
      {
        name: "description",
        content:
          "Your class sessions, assignment deadlines, exams and term milestones in one view.",
      },
      { property: "og:title", content: "Calendar — PIU Portal" },
      {
        property: "og:description",
        content: "Sessions, deadlines, exams and academic milestones for your role.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

const TYPE_META = {
  session: { icon: Clock, className: "bg-primary/10 text-primary" },
  deadline: { icon: FileText, className: "bg-amber-500/15 text-amber-700 dark:text-amber-400" },
  exam: { icon: GraduationCap, className: "bg-destructive text-destructive-foreground" },
  milestone: { icon: Flag, className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" },
} as const;

function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function CalendarPage() {
  const { t, i18n } = useTranslation();
  const { PrevIcon, NextIcon } = useDirection();
  const isAr = i18n.language.startsWith("ar");
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState<string>(() => ymd(new Date()));
  const fetchCalendar = useServerFn(getCalendar);

  const monthStart = ymd(cursor);
  const monthEnd = ymd(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0));

  const { data, isLoading } = useQuery({
    queryKey: ["calendar", monthStart, monthEnd],
    queryFn: () => fetchCalendar({ data: { start: monthStart, end: monthEnd } }),
  });

  useRealtimeRefresh("calendar", [
    { table: "class_sessions", invalidate: [["calendar"]] },
    { table: "assignments", invalidate: [["calendar"]] },
    { table: "exams", invalidate: [["calendar"]] },
  ]);

  const byDay = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const e of (data as any)?.events ?? []) {
      const key = e.start.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(e);
      map.set(key, list);
    }
    return map;
  }, [data]);

  // Grid starts on the week containing the 1st, so cells align with weekday headers.
  const cells = useMemo(() => {
    const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
    const offset = first.getDay();
    const total =
      Math.ceil((offset + new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate()) / 7) *
      7;
    return Array.from({ length: total }, (_, i) => {
      const d = new Date(cursor.getFullYear(), cursor.getMonth(), i - offset + 1);
      return { date: d, key: ymd(d), inMonth: d.getMonth() === cursor.getMonth() };
    });
  }, [cursor]);

  const weekdays = useMemo(() => {
    const fmt = new Intl.DateTimeFormat(isAr ? "ar" : "en", { weekday: "short" });
    return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2024, 8, 1 + i)));
  }, [isAr]);

  const monthLabel = new Intl.DateTimeFormat(isAr ? "ar" : "en", {
    month: "long",
    year: "numeric",
  }).format(cursor);

  const dayEvents = byDay.get(selected) ?? [];

  return (
    <>
      <PageHeader
        title={t("calendar.title")}
        description={t("calendar.subtitle")}
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="icon"
              variant="outline"
              aria-label={t("calendar.prevMonth")}
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
            >
              <PrevIcon className="h-4 w-4" />
            </Button>
            <span className="min-w-40 text-center text-sm font-medium">{monthLabel}</span>
            <Button
              size="icon"
              variant="outline"
              aria-label={t("calendar.nextMonth")}
              onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
            >
              <NextIcon className="h-4 w-4" />
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                const now = new Date();
                setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelected(ymd(now));
              }}
            >
              {t("calendar.today")}
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap gap-3 text-xs">
        {(Object.keys(TYPE_META) as Array<keyof typeof TYPE_META>).map((k) => {
          const Icon = TYPE_META[k].icon;
          return (
            <span
              key={k}
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-1",
                TYPE_META[k].className,
              )}
            >
              <Icon className="h-3 w-3" />
              {t(`calendar.type.${k}`)}
            </span>
          );
        })}
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <CardContent className="p-3">
            {isLoading ? (
              <Skeleton className="h-96 w-full" />
            ) : (
              <>
                <div className="mb-1 hidden grid-cols-7 text-center text-xs text-muted-foreground md:grid">
                  {weekdays.map((w) => (
                    <div key={w} className="py-1">
                      {w}
                    </div>
                  ))}
                </div>
                <div className="hidden grid-cols-7 gap-1 md:grid">
                  {cells.map((c) => {
                    const events = byDay.get(c.key) ?? [];
                    const isToday = c.key === ymd(new Date());
                    return (
                      <button
                        key={c.key}
                        type="button"
                        onClick={() => setSelected(c.key)}
                        className={cn(
                          "min-h-20 rounded-md border border-border p-1.5 text-start align-top transition-colors hover:bg-accent",
                          !c.inMonth && "opacity-40",
                          selected === c.key && "ring-2 ring-primary",
                        )}
                      >
                        <div
                          className={cn(
                            "text-xs font-medium",
                            isToday &&
                              "inline-flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-foreground",
                          )}
                        >
                          {c.date.getDate()}
                        </div>
                        <div className="mt-1 space-y-0.5">
                          {events.slice(0, 3).map((e: any) => (
                            <div
                              key={e.id}
                              className={cn(
                                "truncate rounded px-1 py-0.5 text-[10px]",
                                TYPE_META[e.type as keyof typeof TYPE_META].className,
                              )}
                            >
                              {isAr ? e.titleAr || e.title : e.title}
                            </div>
                          ))}
                          {events.length > 3 ? (
                            <div className="px-1 text-[10px] text-muted-foreground">
                              +{events.length - 3}
                            </div>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Mobile agenda: a compact list of days that have events,
                    replacing the cramped 7-column grid below md. */}
                <div className="space-y-2 md:hidden">
                  {cells.filter((c) => c.inMonth && (byDay.get(c.key)?.length ?? 0) > 0).length ===
                  0 ? (
                    <p className="py-6 text-center text-sm text-muted-foreground">
                      {t("calendar.noEvents")}
                    </p>
                  ) : (
                    cells
                      .filter((c) => c.inMonth && (byDay.get(c.key)?.length ?? 0) > 0)
                      .map((c) => (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => setSelected(c.key)}
                          className={cn(
                            "w-full rounded-md border border-border p-3 text-start transition-colors hover:bg-accent",
                            selected === c.key && "ring-2 ring-primary",
                          )}
                        >
                          <div className="text-xs font-semibold text-muted-foreground">
                            {new Intl.DateTimeFormat(isAr ? "ar" : "en", {
                              weekday: "short",
                              day: "numeric",
                              month: "short",
                            }).format(c.date)}
                          </div>
                          <div className="mt-1.5 space-y-1">
                            {(byDay.get(c.key) ?? []).map((e: any) => (
                              <div
                                key={e.id}
                                className={cn(
                                  "truncate rounded px-1.5 py-0.5 text-xs",
                                  TYPE_META[e.type as keyof typeof TYPE_META].className,
                                )}
                              >
                                {isAr ? e.titleAr || e.title : e.title}
                              </div>
                            ))}
                          </div>
                        </button>
                      ))
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4" />
              {new Intl.DateTimeFormat(isAr ? "ar" : "en", { dateStyle: "full" }).format(
                new Date(`${selected}T00:00:00`),
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {dayEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("calendar.noEvents")}</p>
            ) : (
              dayEvents.map((e: any) => {
                const Icon = TYPE_META[e.type as keyof typeof TYPE_META].icon;
                return (
                  <div key={e.id} className="rounded-md border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
                        <div>
                          <div className="text-sm font-medium">
                            {isAr ? e.titleAr || e.title : e.title}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {e.allDay
                              ? t("calendar.allDay")
                              : new Date(e.start).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                            {e.description ? ` · ${e.description}` : ""}
                          </div>
                        </div>
                      </div>
                      <Badge variant="outline">{t(`calendar.type.${e.type}`)}</Badge>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
