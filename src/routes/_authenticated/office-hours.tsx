/**
 * Office hours.
 *
 * Hosts (teachers, admins) manage weekly availability and one-off slots and see
 * who booked them. Everyone else browses open upcoming slots and books one.
 * Double-booking is refused by the database, so the UI only has to phrase the
 * refusal kindly — the list is refetched on failure so the taken slot vanishes.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarClock, MapPin, Plus, Trash2, Video } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import {
  bookOfficeHourSlot,
  cancelOfficeHourBooking,
  deleteOfficeHourSlot,
  deleteOfficeHourTemplate,
  listMyOfficeHourBookings,
  listOfficeHourSlots,
  listOfficeHourTemplates,
  saveOfficeHourSlot,
  saveOfficeHourTemplate,
} from "@/lib/office-hours.functions";

export const Route = createFileRoute("/_authenticated/office-hours")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Office Hours & Meetings | Passion International University" },
      {
        name: "description",
        content:
          "Book a meeting with a teacher: weekly office-hour availability, one-off slots, instant confirmation and a cancellation window.",
      },
      {
        property: "og:title",
        content: "Office Hours & Meetings | Passion International University",
      },
      {
        property: "og:description",
        content: "Teacher availability and student meeting booking for the university platform.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OfficeHoursPage,
});

type TemplateDraft = {
  id?: string;
  weekday: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  mode: "online" | "in_person";
  locationOrUrl: string;
  horizonDays: number;
  isActive: boolean;
};

type SlotDraft = {
  startsAt: string;
  endsAt: string;
  mode: "online" | "in_person";
  locationOrUrl: string;
  note: string;
  isOpen: boolean;
};

const EMPTY_TEMPLATE: TemplateDraft = {
  weekday: 1,
  startTime: "10:00",
  endTime: "12:00",
  slotMinutes: 30,
  mode: "online",
  locationOrUrl: "",
  horizonDays: 28,
  isActive: true,
};

const EMPTY_SLOT: SlotDraft = {
  startsAt: "",
  endsAt: "",
  mode: "online",
  locationOrUrl: "",
  note: "",
  isOpen: true,
};

/** `datetime-local` has no zone; treat it as the viewer's local time. */
function toIso(value: string): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function OfficeHoursPage() {
  const { t, i18n } = useTranslation();
  const { hasAnyRole } = useAuth();
  const qc = useQueryClient();

  const isHost = hasAnyRole([
    "teacher",
    "trainer",
    "staff",
    "registrar",
    "admin",
    "super_admin",
    "department_head",
    "dean",
  ]);
  const [tab, setTab] = useState<"available" | "mine">(isHost ? "mine" : "available");
  const [template, setTemplate] = useState<TemplateDraft | null>(null);
  const [slot, setSlot] = useState<SlotDraft | null>(null);
  const [booking, setBooking] = useState<{ slotId: string; topic: string } | null>(null);

  const fetchSlots = useServerFn(listOfficeHourSlots);
  const fetchTemplates = useServerFn(listOfficeHourTemplates);
  const fetchBookings = useServerFn(listMyOfficeHourBookings);
  const persistTemplate = useServerFn(saveOfficeHourTemplate);
  const removeTemplate = useServerFn(deleteOfficeHourTemplate);
  const persistSlot = useServerFn(saveOfficeHourSlot);
  const removeSlot = useServerFn(deleteOfficeHourSlot);
  const book = useServerFn(bookOfficeHourSlot);
  const cancel = useServerFn(cancelOfficeHourBooking);

  const slots = useQuery({
    queryKey: ["office-hour-slots", tab],
    queryFn: () => fetchSlots({ data: { scope: tab, limit: 100 } }),
  });

  const templates = useQuery({
    queryKey: ["office-hour-templates"],
    enabled: isHost && tab === "mine",
    queryFn: () => fetchTemplates(),
  });

  const bookings = useQuery({
    queryKey: ["office-hour-bookings"],
    enabled: tab === "available",
    queryFn: () => fetchBookings(),
  });

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ["office-hour-slots"] });
    void qc.invalidateQueries({ queryKey: ["office-hour-templates"] });
    void qc.invalidateQueries({ queryKey: ["office-hour-bookings"] });
  };

  const onError = (error: Error) =>
    toast.error(t(`office.errors.${error.message}`, t("office.saveFailed")));

  const templateMutation = useMutation({
    mutationFn: (value: TemplateDraft) =>
      persistTemplate({
        data: {
          ...(value.id ? { id: value.id } : {}),
          weekday: value.weekday,
          startTime: value.startTime,
          endTime: value.endTime,
          slotMinutes: value.slotMinutes,
          mode: value.mode,
          locationOrUrl: value.locationOrUrl.trim() || null,
          horizonDays: value.horizonDays,
          isActive: value.isActive,
        },
      }),
    onSuccess: (result) => {
      setTemplate(null);
      toast.success(t("office.templateSaved", { count: result.created }));
      invalidate();
    },
    onError,
  });

  const slotMutation = useMutation({
    mutationFn: (value: SlotDraft) => {
      const startsAt = toIso(value.startsAt);
      const endsAt = toIso(value.endsAt);
      if (!startsAt || !endsAt) throw new Error("invalid_input");
      return persistSlot({
        data: {
          startsAt,
          endsAt,
          mode: value.mode,
          locationOrUrl: value.locationOrUrl.trim() || null,
          note: value.note.trim() || null,
          isOpen: value.isOpen,
        },
      });
    },
    onSuccess: () => {
      setSlot(null);
      toast.success(t("office.slotSaved"));
      invalidate();
    },
    onError,
  });

  const bookMutation = useMutation({
    mutationFn: (value: { slotId: string; topic: string }) =>
      book({ data: { slotId: value.slotId, topic: value.topic.trim() || undefined } }),
    onSuccess: () => {
      setBooking(null);
      toast.success(t("office.booked"));
      invalidate();
    },
    onError: (error: Error) => {
      onError(error);
      invalidate();
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => cancel({ data: { bookingId } }),
    onSuccess: () => {
      toast.success(t("office.cancelled"));
      invalidate();
    },
    onError,
  });

  const weekdays = useMemo(
    () => [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, label: t(`office.weekday.${day}`) })),
    [t],
  );

  const rows = slots.data ?? [];
  const visible = tab === "available" ? rows.filter((row) => !row.booking) : rows;
  const activeBookings = (bookings.data ?? []).filter((row) => row.status === "booked");

  return (
    <>
      <PageHeader
        title={t("office.title")}
        description={t("office.subtitle")}
        actions={
          isHost && tab === "mine" ? (
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setTemplate({ ...EMPTY_TEMPLATE })}
              >
                <CalendarClock className="me-2 h-4 w-4" />
                {t("office.newTemplate")}
              </Button>
              <Button size="sm" onClick={() => setSlot({ ...EMPTY_SLOT })}>
                <Plus className="me-2 h-4 w-4" />
                {t("office.newSlot")}
              </Button>
            </div>
          ) : null
        }
      />

      {isHost && (
        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as "available" | "mine")}
          className="mb-4"
        >
          <TabsList>
            <TabsTrigger value="mine">{t("office.tabs.mine")}</TabsTrigger>
            <TabsTrigger value="available">{t("office.tabs.available")}</TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {tab === "available" && activeBookings.length > 0 && (
        <Card className="mb-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("office.myBookings")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {activeBookings.map((row) => (
              <div key={row.id} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {row.slot ? new Date(row.slot.starts_at).toLocaleString(i18n.language) : "—"}
                  {row.slot?.teacher_name ? ` · ${row.slot.teacher_name}` : ""}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => cancelMutation.mutate(row.id)}
                  disabled={cancelMutation.isPending}
                >
                  {t("office.cancel")}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {isHost && tab === "mine" && (templates.data ?? []).length > 0 && (
        <Card className="mb-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t("office.weekly")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {(templates.data ?? []).map((row) => (
              <div key={row.id as string} className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {t(`office.weekday.${row.weekday as number}`)} ·{" "}
                  {String(row.start_time).slice(0, 5)}–{String(row.end_time).slice(0, 5)} ·{" "}
                  {t("office.everyMinutes", { count: row.slot_minutes as number })}
                  {row.is_active ? "" : ` · ${t("office.paused")}`}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={t("common.delete")}
                  onClick={() => removeTemplateMutation(row.id as string)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {slots.isPending ? (
        <ListSkeleton rows={4} />
      ) : visible.length === 0 ? (
        <EmptyState title={t("office.empty")} description={t("office.emptyBody")} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((row) => (
            <Card key={row.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  {new Date(row.starts_at).toLocaleString(i18n.language)}
                </CardTitle>
                <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                  {row.mode === "online" ? (
                    <Video className="h-3 w-3" />
                  ) : (
                    <MapPin className="h-3 w-3" />
                  )}
                  {row.location_or_url || t(`office.mode.${row.mode}`)}
                </p>
              </CardHeader>
              <CardContent className="space-y-3 text-xs text-muted-foreground">
                {tab === "available" && row.teacher_name && (
                  <p className="text-foreground">{row.teacher_name}</p>
                )}
                {row.note && <p className="whitespace-pre-wrap">{row.note}</p>}

                {tab === "mine" ? (
                  <div className="flex items-center justify-between gap-2">
                    {row.booking ? (
                      <Badge variant="secondary">
                        {row.booking.student_name || t("office.bookedBadge")}
                      </Badge>
                    ) : (
                      <Badge variant="outline">{t("office.free")}</Badge>
                    )}
                    {row.booking ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => cancelMutation.mutate(row.booking!.id)}
                      >
                        {t("office.cancel")}
                      </Button>
                    ) : (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={t("common.delete")}
                        onClick={() => removeSlotMutation(row.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    )}
                  </div>
                ) : (
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => setBooking({ slotId: row.id, topic: "" })}
                  >
                    {t("office.book")}
                  </Button>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Weekly availability */}
      <Dialog open={!!template} onOpenChange={(open) => !open && setTemplate(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("office.newTemplate")}</DialogTitle>
          </DialogHeader>
          {template && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{t("office.day")}</Label>
                <Select
                  value={String(template.weekday)}
                  onValueChange={(value) => setTemplate({ ...template, weekday: Number(value) })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {weekdays.map((day) => (
                      <SelectItem key={day.day} value={String(day.day)}>
                        {day.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("office.slotMinutes")}</Label>
                <Input
                  className="mt-1"
                  type="number"
                  min={10}
                  max={240}
                  value={template.slotMinutes}
                  onChange={(event) =>
                    setTemplate({ ...template, slotMinutes: Number(event.target.value) })
                  }
                />
              </div>
              <div>
                <Label>{t("office.from")}</Label>
                <Input
                  className="mt-1"
                  type="time"
                  value={template.startTime}
                  onChange={(event) => setTemplate({ ...template, startTime: event.target.value })}
                />
              </div>
              <div>
                <Label>{t("office.to")}</Label>
                <Input
                  className="mt-1"
                  type="time"
                  value={template.endTime}
                  onChange={(event) => setTemplate({ ...template, endTime: event.target.value })}
                />
              </div>
              <div>
                <Label>{t("office.modeLabel")}</Label>
                <Select
                  value={template.mode}
                  onValueChange={(value) =>
                    setTemplate({ ...template, mode: value as TemplateDraft["mode"] })
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="online">{t("office.mode.online")}</SelectItem>
                    <SelectItem value="in_person">{t("office.mode.in_person")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("office.place")}</Label>
                <Input
                  className="mt-1"
                  value={template.locationOrUrl}
                  onChange={(event) =>
                    setTemplate({ ...template, locationOrUrl: event.target.value })
                  }
                />
              </div>
              <div className="sm:col-span-2 flex items-center justify-between rounded-md border p-3">
                <div>
                  <Label>{t("office.active")}</Label>
                  <p className="text-xs text-muted-foreground">{t("office.horizonHint")}</p>
                </div>
                <Switch
                  checked={template.isActive}
                  onCheckedChange={(checked) => setTemplate({ ...template, isActive: checked })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplate(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={templateMutation.isPending}
              onClick={() => template && templateMutation.mutate(template)}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* One-off slot */}
      <Dialog open={!!slot} onOpenChange={(open) => !open && setSlot(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("office.newSlot")}</DialogTitle>
          </DialogHeader>
          {slot && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>{t("office.from")}</Label>
                <Input
                  className="mt-1"
                  type="datetime-local"
                  value={slot.startsAt}
                  onChange={(event) => setSlot({ ...slot, startsAt: event.target.value })}
                />
              </div>
              <div>
                <Label>{t("office.to")}</Label>
                <Input
                  className="mt-1"
                  type="datetime-local"
                  value={slot.endsAt}
                  onChange={(event) => setSlot({ ...slot, endsAt: event.target.value })}
                />
              </div>
              <div>
                <Label>{t("office.modeLabel")}</Label>
                <Select
                  value={slot.mode}
                  onValueChange={(value) => setSlot({ ...slot, mode: value as SlotDraft["mode"] })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="online">{t("office.mode.online")}</SelectItem>
                    <SelectItem value="in_person">{t("office.mode.in_person")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{t("office.place")}</Label>
                <Input
                  className="mt-1"
                  value={slot.locationOrUrl}
                  onChange={(event) => setSlot({ ...slot, locationOrUrl: event.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <Label>{t("office.note")}</Label>
                <Textarea
                  className="mt-1"
                  value={slot.note}
                  onChange={(event) => setSlot({ ...slot, note: event.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSlot(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={slotMutation.isPending}
              onClick={() => slot && slotMutation.mutate(slot)}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Booking */}
      <Dialog open={!!booking} onOpenChange={(open) => !open && setBooking(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("office.book")}</DialogTitle>
          </DialogHeader>
          {booking && (
            <div>
              <Label>{t("office.topic")}</Label>
              <Textarea
                className="mt-1"
                value={booking.topic}
                placeholder={t("office.topicPlaceholder")}
                onChange={(event) => setBooking({ ...booking, topic: event.target.value })}
              />
              <p className="mt-2 text-xs text-muted-foreground">{t("office.cancelHint")}</p>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setBooking(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={bookMutation.isPending}
              onClick={() => booking && bookMutation.mutate(booking)}
            >
              {t("office.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );

  function removeTemplateMutation(id: string) {
    removeTemplate({ data: { id } })
      .then(() => {
        toast.success(t("office.deleted"));
        invalidate();
      })
      .catch(onError);
  }

  function removeSlotMutation(id: string) {
    removeSlot({ data: { id } })
      .then(() => {
        toast.success(t("office.deleted"));
        invalidate();
      })
      .catch(onError);
  }
}
