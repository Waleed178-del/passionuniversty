import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLocaleName } from "@/lib/sis";
import { useAccessibleCourses } from "@/lib/lms";
import { WEEK_DAYS, formatTime, groupByDay, type Conflict, type Meeting } from "@/lib/timetable";
import {
  getMyTimetable,
  getRoomUsage,
  getTermOfferings,
  getTimetable,
  listBuildings,
  listRooms,
  removeRoom,
  removeSchedule,
  saveBuilding,
  saveRoom,
  saveSchedule,
  createTermOffering,
} from "@/lib/timetable.functions";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

const TITLE = "Timetable & Rooms — Passion International University";
const DESCRIPTION =
  "Weekly class timetable, room inventory and conflict-checked scheduling for every term.";

export const Route = createFileRoute("/_authenticated/timetable")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: TimetablePage,
});

type MeetingEntry = {
  meeting: Meeting;
  sessionType: string;
  notes: string | null;
  sectionNumber: string | null;
  offeringCapacity: number | null;
  course: { code: string; title_ar: string; title_en: string | null } | null;
  room: { roomNumber: string; capacity: number; buildingCode: string | null } | null;
};

const SESSION_TYPES = ["lecture", "lab", "seminar", "tutorial", "exam"] as const;
const ROOM_KINDS = ["classroom", "lab", "auditorium", "studio", "office", "online"] as const;

function useTerms() {
  return useQuery({
    queryKey: ["timetable", "terms"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("academic_terms")
        .select("id, name_ar, name_en, is_active")
        .order("start_date", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Turns the server's conflict payload back into readable reasons. */
function conflictsFromError(error: unknown): Conflict[] | null {
  const message = error instanceof Error ? error.message : "";
  const marker = message.indexOf("SCHEDULE_CONFLICT:");
  if (marker < 0) return null;
  try {
    return JSON.parse(message.slice(marker + "SCHEDULE_CONFLICT:".length)) as Conflict[];
  } catch {
    return [];
  }
}

function TimetablePage() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["staff", "super_admin", "registrar", "dean", "department_head"]);

  const { data: terms, isLoading: termsLoading } = useTerms();
  const [termId, setTermId] = useState<string>("");
  const activeTermId = termId || terms?.find((term) => term.is_active)?.id || terms?.[0]?.id || "";

  return (
    <div className="space-y-6">
      <PageHeader title={t("timetable.title")} description={t("timetable.subtitle")} />

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 pt-6">
          <div className="min-w-[240px] space-y-1.5">
            <Label>{t("timetable.term")}</Label>
            <Select value={activeTermId} onValueChange={setTermId}>
              <SelectTrigger>
                <SelectValue placeholder={t("timetable.term")} />
              </SelectTrigger>
              <SelectContent>
                {(terms ?? []).map((term) => (
                  <SelectItem key={term.id} value={term.id}>
                    {pick(term)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {termsLoading ? (
        <ListSkeleton />
      ) : !activeTermId ? (
        <EmptyState title={t("timetable.noTerms")} description={t("timetable.noTermsHint")} />
      ) : (
        <Tabs defaultValue="mine">
          <TabsList>
            <TabsTrigger value="mine">{t("timetable.tabs.mine")}</TabsTrigger>
            {canManage && <TabsTrigger value="grid">{t("timetable.tabs.grid")}</TabsTrigger>}
            {canManage && <TabsTrigger value="rooms">{t("timetable.tabs.rooms")}</TabsTrigger>}
          </TabsList>

          <TabsContent value="mine" className="pt-4">
            <MyTimetable termId={activeTermId} />
          </TabsContent>

          {canManage && (
            <TabsContent value="grid" className="pt-4">
              <ScheduleManager termId={activeTermId} />
            </TabsContent>
          )}

          {canManage && (
            <TabsContent value="rooms" className="pt-4">
              <RoomManager termId={activeTermId} />
            </TabsContent>
          )}
        </Tabs>
      )}
    </div>
  );
}

/* ------------------------------- weekly grid ------------------------------ */

function WeekGrid({ entries, emptyLabel }: { entries: MeetingEntry[]; emptyLabel: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const byDay = useMemo(() => groupByDay(entries.map((entry) => entry.meeting)), [entries]);
  const lookup = useMemo(
    () => new Map(entries.map((entry) => [entry.meeting.id, entry])),
    [entries],
  );

  if (entries.length === 0) return <EmptyState title={emptyLabel} />;

  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {WEEK_DAYS.map((day) => (
        <Card key={day}>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">{t(`timetable.days.${day}`)}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {byDay[day].length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("timetable.free")}</p>
            ) : (
              byDay[day].map((meeting) => {
                const entry = lookup.get(meeting.id)!;
                return (
                  <div key={meeting.id} className="rounded-md border p-3 text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {entry.course?.code ?? "—"}
                        {entry.sectionNumber ? ` · ${entry.sectionNumber}` : ""}
                      </span>
                      <Badge variant="secondary">
                        {t(`timetable.sessionType.${entry.sessionType}`)}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">
                      {entry.course ? pick(entry.course as never) : ""}
                    </p>
                    <p className="mt-1 font-mono text-xs">
                      {formatTime(meeting.startTime)}–{formatTime(meeting.endTime)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {entry.room
                        ? `${entry.room.buildingCode ? `${entry.room.buildingCode} ` : ""}${entry.room.roomNumber}`
                        : t("timetable.noRoom")}
                      {" · "}
                      {t("timetable.weeksRange", {
                        from: meeting.weeksStart,
                        to: meeting.weeksEnd,
                      })}
                    </p>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function MyTimetable({ termId }: { termId: string }) {
  const { t } = useTranslation();
  const { data, isLoading } = useQuery({
    queryKey: ["timetable", "mine", termId],
    queryFn: () => getMyTimetable({ data: { termId } }) as Promise<MeetingEntry[]>,
  });

  if (isLoading) return <ListSkeleton />;
  return <WeekGrid entries={data ?? []} emptyLabel={t("timetable.emptyMine")} />;
}

/* ----------------------------- schedule manager --------------------------- */

function ScheduleManager({ termId }: { termId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const queryClient = useQueryClient();
  const [roomFilter, setRoomFilter] = useState<string>("all");

  const { data: rooms } = useQuery({
    queryKey: ["timetable", "rooms"],
    queryFn: () => listRooms({ data: {} }) as Promise<any[]>,
  });
  const { data: entries, isLoading } = useQuery({
    queryKey: ["timetable", "grid", termId, roomFilter],
    queryFn: () =>
      getTimetable({
        data: { termId, roomId: roomFilter === "all" ? null : roomFilter },
      }) as Promise<MeetingEntry[]>,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["timetable"] });
  };

  const remove = useMutation({
    mutationFn: (scheduleId: string) => removeSchedule({ data: { scheduleId } }),
    onSuccess: () => {
      toast.success(t("timetable.removed"));
      invalidate();
    },
    onError: () => toast.error(t("common.error")),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-[240px] space-y-1.5">
          <Label>{t("timetable.filterRoom")}</Label>
          <Select value={roomFilter} onValueChange={setRoomFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("timetable.allRooms")}</SelectItem>
              {(rooms ?? []).map((room) => (
                <SelectItem key={room.id} value={room.id}>
                  {room.buildings?.code ? `${room.buildings.code} ` : ""}
                  {room.room_number}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <ScheduleDialog termId={termId} rooms={rooms ?? []} onSaved={invalidate} />
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : (
        <WeekGrid entries={entries ?? []} emptyLabel={t("timetable.emptyGrid")} />
      )}

      {(entries ?? []).length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("timetable.allMeetings")}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("timetable.course")}</TableHead>
                  <TableHead>{t("timetable.day")}</TableHead>
                  <TableHead>{t("timetable.time")}</TableHead>
                  <TableHead>{t("timetable.room")}</TableHead>
                  <TableHead>{t("timetable.weeks")}</TableHead>
                  <TableHead className="text-end">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(entries ?? []).map((entry) => (
                  <TableRow key={entry.meeting.id}>
                    <TableCell>
                      <div className="font-medium">{entry.course?.code ?? "—"}</div>
                      <div className="text-xs text-muted-foreground">
                        {entry.course ? pick(entry.course as never) : ""}
                        {entry.sectionNumber ? ` · ${entry.sectionNumber}` : ""}
                      </div>
                    </TableCell>
                    <TableCell>{t(`timetable.days.${entry.meeting.dayOfWeek}`)}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {formatTime(entry.meeting.startTime)}–{formatTime(entry.meeting.endTime)}
                    </TableCell>
                    <TableCell>
                      {entry.room
                        ? `${entry.room.buildingCode ? `${entry.room.buildingCode} ` : ""}${entry.room.roomNumber}`
                        : t("timetable.noRoom")}
                    </TableCell>
                    <TableCell className="text-xs">
                      {entry.meeting.weeksStart}–{entry.meeting.weeksEnd}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("common.delete")}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(entry.meeting.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function ScheduleDialog({
  termId,
  rooms,
  onSaved,
}: {
  termId: string;
  rooms: any[];
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const [open, setOpen] = useState(false);
  const [offeringId, setOfferingId] = useState("");
  const [roomId, setRoomId] = useState("none");
  const [dayOfWeek, setDayOfWeek] = useState("1");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("10:30");
  const [weeksStart, setWeeksStart] = useState("1");
  const [weeksEnd, setWeeksEnd] = useState("14");
  const [sessionType, setSessionType] = useState<string>("lecture");
  const [conflicts, setConflicts] = useState<Conflict[]>([]);
  const queryClient = useQueryClient();
  const { data: courses = [] } = useAccessibleCourses();
  const [creating, setCreating] = useState(false);
  const [newCourse, setNewCourse] = useState("");
  const [section, setSection] = useState("01");
  const [capacity, setCapacity] = useState("30");
  const [status, setStatus] = useState<"open" | "draft" | "closed" | "waitlist" | "cancelled">(
    "open",
  );
  const createSection = useMutation({
    mutationFn: () =>
      createTermOffering({
        data: {
          courseId: newCourse,
          termId,
          sectionNumber: section,
          capacity: Number(capacity),
          enrollmentStatus: status,
        },
      }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: ["timetable", "offerings", termId] });
      setOfferingId(result.id);
      setCreating(false);
      toast.success(t("academic.sectionCreated"));
    },
    onError: (error: Error) =>
      toast.error(
        error.message.includes("DUPLICATE_SECTION")
          ? t("academic.duplicateSection")
          : t("common.error"),
      ),
  });

  const { data: offerings } = useQuery({
    queryKey: ["timetable", "offerings", termId],
    queryFn: () => getTermOfferings({ data: { termId } }) as Promise<any[]>,
    enabled: open,
  });

  const save = useMutation({
    mutationFn: () =>
      saveSchedule({
        data: {
          offeringId,
          roomId: roomId === "none" ? null : roomId,
          dayOfWeek: Number(dayOfWeek),
          startTime,
          endTime,
          weeksStart: Number(weeksStart),
          weeksEnd: Number(weeksEnd),
          sessionType: sessionType as (typeof SESSION_TYPES)[number],
        },
      }),
    onSuccess: (result: any) => {
      const capacityWarning = (result?.warnings ?? []).some(
        (warning: Conflict) => warning.kind === "capacity",
      );
      toast.success(capacityWarning ? t("timetable.savedWithCapacity") : t("timetable.saved"));
      setConflicts([]);
      setOpen(false);
      onSaved();
    },
    onError: (error) => {
      const detected = conflictsFromError(error);
      if (detected) {
        setConflicts(detected);
        toast.error(t("timetable.conflictToast"));
        return;
      }
      toast.error(t("common.error"));
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setConflicts([]);
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 h-4 w-4" />
          {t("timetable.addMeeting")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("timetable.addMeeting")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>{t("timetable.section")}</Label>
            <Select value={offeringId} onValueChange={setOfferingId}>
              <SelectTrigger>
                <SelectValue placeholder={t("timetable.selectSection")} />
              </SelectTrigger>
              <SelectContent>
                {(offerings ?? []).map((offering) => (
                  <SelectItem key={offering.id} value={offering.id}>
                    {offering.courses?.code} · {offering.section_number} ·{" "}
                    {offering.courses ? pick(offering.courses) : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" onClick={() => setCreating(!creating)}>
              <Plus className="me-2 h-4 w-4" />
              {t("academic.createSection")}
            </Button>
            {creating && (
              <div className="space-y-3 border-s-2 border-border ps-3">
                <Label>{t("timetable.course")}</Label>
                <Select value={newCourse} onValueChange={setNewCourse}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("lms.selectCourse")} />
                  </SelectTrigger>
                  <SelectContent>
                    {courses.map((course) => (
                      <SelectItem key={course.id} value={course.id}>
                        {course.code} · {pick(course)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="new-section">{t("timetable.section")}</Label>
                    <Input
                      id="new-section"
                      value={section}
                      onChange={(e) => setSection(e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="new-capacity">{t("academic.capacity")}</Label>
                    <Input
                      id="new-capacity"
                      type="number"
                      min={1}
                      max={5000}
                      value={capacity}
                      onChange={(e) => setCapacity(e.target.value)}
                    />
                  </div>
                </div>
                <Label>{t("academic.enrollmentStatus")}</Label>
                <Select value={status} onValueChange={(value) => setStatus(value as typeof status)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["open", "draft", "closed", "waitlist", "cancelled"] as const).map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {t(`academic.status.${value}`)}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
                <Button
                  disabled={
                    !newCourse || !section.trim() || Number(capacity) < 1 || createSection.isPending
                  }
                  onClick={() => createSection.mutate()}
                >
                  {t("common.save")}
                </Button>
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("timetable.room")}</Label>
              <Select value={roomId} onValueChange={setRoomId}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("timetable.noRoom")}</SelectItem>
                  {rooms.map((room) => (
                    <SelectItem key={room.id} value={room.id}>
                      {room.buildings?.code ? `${room.buildings.code} ` : ""}
                      {room.room_number} ({room.capacity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("timetable.sessionTypeLabel")}</Label>
              <Select value={sessionType} onValueChange={setSessionType}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SESSION_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {t(`timetable.sessionType.${type}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("timetable.day")}</Label>
              <Select value={dayOfWeek} onValueChange={setDayOfWeek}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WEEK_DAYS.map((day) => (
                    <SelectItem key={day} value={String(day)}>
                      {t(`timetable.days.${day}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <Label htmlFor="start-time">{t("timetable.start")}</Label>
                <Input
                  id="start-time"
                  type="time"
                  value={startTime}
                  onChange={(event) => setStartTime(event.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="end-time">{t("timetable.end")}</Label>
                <Input
                  id="end-time"
                  type="time"
                  value={endTime}
                  onChange={(event) => setEndTime(event.target.value)}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weeks-start">{t("timetable.weeksStart")}</Label>
              <Input
                id="weeks-start"
                type="number"
                min={1}
                max={60}
                value={weeksStart}
                onChange={(event) => setWeeksStart(event.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weeks-end">{t("timetable.weeksEnd")}</Label>
              <Input
                id="weeks-end"
                type="number"
                min={1}
                max={60}
                value={weeksEnd}
                onChange={(event) => setWeeksEnd(event.target.value)}
              />
            </div>
          </div>

          {conflicts.length > 0 && (
            <div className="space-y-1 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              <p className="font-medium text-destructive">{t("timetable.conflictTitle")}</p>
              <ul className="list-disc ps-5 text-muted-foreground">
                {conflicts.map((conflict, index) => (
                  <li key={`${conflict.kind}-${index}`}>
                    {t(`timetable.conflict.${conflict.kind}`)}
                    {conflict.with
                      ? ` — ${t(`timetable.days.${conflict.with.dayOfWeek}`)} ${formatTime(conflict.with.startTime)}–${formatTime(conflict.with.endTime)}`
                      : conflict.detail
                        ? ` — ${conflict.detail}`
                        : ""}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button disabled={!offeringId || save.isPending} onClick={() => save.mutate()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ room manager ------------------------------ */

function RoomManager({ termId }: { termId: string }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: usage, isLoading } = useQuery({
    queryKey: ["timetable", "usage", termId],
    queryFn: () => getRoomUsage({ data: { termId } }) as Promise<any[]>,
  });
  const { data: buildings } = useQuery({
    queryKey: ["timetable", "buildings"],
    queryFn: () => listBuildings() as Promise<any[]>,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["timetable"] });

  const remove = useMutation({
    mutationFn: (roomId: string) => removeRoom({ data: { roomId } }),
    onSuccess: () => {
      toast.success(t("timetable.roomRemoved"));
      invalidate();
    },
    onError: (error) => {
      const message = error instanceof Error ? error.message : "";
      toast.error(message.includes("ROOM_IN_USE") ? t("timetable.roomInUse") : t("common.error"));
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <BuildingDialog onSaved={invalidate} />
        <RoomDialog buildings={buildings ?? []} onSaved={invalidate} />
      </div>

      {isLoading ? (
        <ListSkeleton />
      ) : (usage ?? []).length === 0 ? (
        <EmptyState title={t("timetable.noRooms")} description={t("timetable.noRoomsHint")} />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("timetable.utilization")}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("timetable.room")}</TableHead>
                  <TableHead>{t("timetable.kind")}</TableHead>
                  <TableHead>{t("timetable.capacity")}</TableHead>
                  <TableHead>{t("timetable.meetings")}</TableHead>
                  <TableHead className="min-w-[160px]">{t("timetable.usage")}</TableHead>
                  <TableHead className="text-end">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(usage ?? []).map((row) => (
                  <TableRow key={row.room.id}>
                    <TableCell className="font-medium">
                      {row.room.buildingCode ? `${row.room.buildingCode} ` : ""}
                      {row.room.roomNumber}
                      {!row.room.isActive && (
                        <Badge variant="outline" className="ms-2">
                          {t("timetable.inactive")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>{t(`timetable.roomKind.${row.room.kind}`)}</TableCell>
                    <TableCell>{row.room.capacity}</TableCell>
                    <TableCell>{row.usage.meetings}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={row.usage.percent} className="h-2" />
                        <span className="w-10 text-xs text-muted-foreground">
                          {Math.round(row.usage.percent)}%
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("common.delete")}
                        disabled={remove.isPending}
                        onClick={() => remove.mutate(row.room.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function BuildingDialog({ onSaved }: { onSaved: () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [nameAr, setNameAr] = useState("");
  const [nameEn, setNameEn] = useState("");
  const [address, setAddress] = useState("");

  const save = useMutation({
    mutationFn: () =>
      saveBuilding({
        data: { code, nameAr, nameEn: nameEn || null, address: address || null },
      }),
    onSuccess: () => {
      toast.success(t("timetable.buildingSaved"));
      setOpen(false);
      setCode("");
      setNameAr("");
      setNameEn("");
      setAddress("");
      onSaved();
    },
    onError: () => toast.error(t("common.error")),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Plus className="me-2 h-4 w-4" />
          {t("timetable.addBuilding")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("timetable.addBuilding")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="building-code">{t("timetable.code")}</Label>
            <Input id="building-code" value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="building-name-ar">{t("timetable.nameAr")}</Label>
            <Input
              id="building-name-ar"
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="building-name-en">{t("timetable.nameEn")}</Label>
            <Input
              id="building-name-en"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="building-address">{t("timetable.address")}</Label>
            <Input
              id="building-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button disabled={!code || !nameAr || save.isPending} onClick={() => save.mutate()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RoomDialog({ buildings, onSaved }: { buildings: any[]; onSaved: () => void }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const [open, setOpen] = useState(false);
  const [buildingId, setBuildingId] = useState("none");
  const [roomNumber, setRoomNumber] = useState("");
  const [kind, setKind] = useState<string>("classroom");
  const [capacity, setCapacity] = useState("30");
  const [isActive, setIsActive] = useState(true);

  const save = useMutation({
    mutationFn: () =>
      saveRoom({
        data: {
          buildingId: buildingId === "none" ? null : buildingId,
          roomNumber,
          kind: kind as (typeof ROOM_KINDS)[number],
          capacity: Number(capacity),
          isActive,
        },
      }),
    onSuccess: () => {
      toast.success(t("timetable.roomSaved"));
      setOpen(false);
      setRoomNumber("");
      onSaved();
    },
    onError: () => toast.error(t("common.error")),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 h-4 w-4" />
          {t("timetable.addRoom")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("timetable.addRoom")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>{t("timetable.building")}</Label>
            <Select value={buildingId} onValueChange={setBuildingId}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("timetable.noBuilding")}</SelectItem>
                {buildings.map((building) => (
                  <SelectItem key={building.id} value={building.id}>
                    {building.code} · {pick(building)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="room-number">{t("timetable.roomNumber")}</Label>
            <Input
              id="room-number"
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>{t("timetable.kind")}</Label>
            <Select value={kind} onValueChange={setKind}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROOM_KINDS.map((roomKind) => (
                  <SelectItem key={roomKind} value={roomKind}>
                    {t(`timetable.roomKind.${roomKind}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="room-capacity">{t("timetable.capacity")}</Label>
            <Input
              id="room-capacity"
              type="number"
              min={0}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-between rounded-md border p-3">
            <Label htmlFor="room-active">{t("timetable.active")}</Label>
            <Switch id="room-active" checked={isActive} onCheckedChange={setIsActive} />
          </div>
        </div>
        <DialogFooter>
          <Button disabled={!roomNumber || save.isPending} onClick={() => save.mutate()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
