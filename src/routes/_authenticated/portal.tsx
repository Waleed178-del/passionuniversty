/**
 * Student portal.
 *
 * One place for the three things an enrolled student does with their teachers:
 * read the broadcasts sent to their classes, answer them in a PRIVATE thread
 * (never visible to classmates), and book an office-hours meeting.
 *
 * No new authorisation lives here: the inbox is resolved by RLS at read time,
 * the thread is scoped server-side to the caller, and double booking is
 * refused by the database.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { CalendarClock, Megaphone, MessageSquare, Send } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  listAnnouncements,
  myAnnouncementThread,
  replyToAnnouncement,
} from "@/lib/announcements.functions";
import {
  bookOfficeHourSlot,
  cancelOfficeHourBooking,
  listMyOfficeHourBookings,
  listOfficeHourSlots,
} from "@/lib/office-hours.functions";

export const Route = createFileRoute("/_authenticated/portal")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Student Portal | Passion International University" },
      {
        name: "description",
        content:
          "Read class broadcasts, reply privately to your teachers and book an office-hours meeting from one student page.",
      },
      { property: "og:title", content: "Student Portal | Passion International University" },
      {
        property: "og:description",
        content:
          "Class broadcasts, private replies to teachers and office-hours booking for enrolled students.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StudentPortalPage,
});

function StudentPortalPage() {
  const { t } = useTranslation();
  return (
    <>
      <PageHeader title={t("portal.title")} description={t("portal.subtitle")} />
      <Tabs defaultValue="broadcasts">
        <TabsList className="mb-4">
          <TabsTrigger value="broadcasts">
            <Megaphone className="me-2 h-4 w-4" />
            {t("portal.tabs.broadcasts")}
          </TabsTrigger>
          <TabsTrigger value="meetings">
            <CalendarClock className="me-2 h-4 w-4" />
            {t("portal.tabs.meetings")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="broadcasts">
          <Broadcasts />
        </TabsContent>
        <TabsContent value="meetings">
          <Meetings />
        </TabsContent>
      </Tabs>
    </>
  );
}

/* ------------------------------------------------------------- broadcasts */

function Broadcasts() {
  const { t, i18n } = useTranslation();
  const arabic = i18n.language.startsWith("ar");
  const fetchList = useServerFn(listAnnouncements);
  const [openThread, setOpenThread] = useState<string | null>(null);

  const list = useQuery({
    queryKey: ["announcements", "inbox"],
    queryFn: () => fetchList({ data: { scope: "inbox", limit: 50 } }),
  });

  if (list.isPending) return <ListSkeleton rows={4} />;
  const rows = list.data ?? [];
  if (!rows.length) {
    return (
      <EmptyState title={t("portal.noBroadcasts")} description={t("portal.noBroadcastsBody")} />
    );
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <Card key={row.id}>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{arabic ? row.title_ar : row.title_en}</CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              {row.course
                ? `${row.course.code} · ${arabic ? row.course.title_ar : row.course.title_en}`
                : t("portal.campusWide")}
              {" · "}
              {new Date(row.publish_at).toLocaleString(i18n.language)}
            </p>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p className="whitespace-pre-wrap">{arabic ? row.body_ar : row.body_en}</p>
            {row.reply_allowed ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setOpenThread(openThread === row.id ? null : row.id)}
              >
                <MessageSquare className="me-2 h-4 w-4" />
                {t("portal.privateReply")}
              </Button>
            ) : (
              <p className="text-xs">{t("portal.repliesClosed")}</p>
            )}
            {openThread === row.id && <PrivateThread announcementId={row.id} />}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

/** The student's own conversation with the author — classmates never see it. */
function PrivateThread({ announcementId }: { announcementId: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const fetchThread = useServerFn(myAnnouncementThread);
  const reply = useServerFn(replyToAnnouncement);
  const [body, setBody] = useState("");

  const thread = useQuery({
    queryKey: ["my-announcement-thread", announcementId],
    queryFn: () => fetchThread({ data: { id: announcementId } }),
  });

  const send = useMutation({
    mutationFn: (value: string) => reply({ data: { id: announcementId, body: value } }),
    onSuccess: () => {
      setBody("");
      toast.success(t("portal.replySent"));
      void qc.invalidateQueries({ queryKey: ["my-announcement-thread", announcementId] });
    },
    onError: (error: Error) => toast.error(t(`errors.${error.message}`, t("portal.replyFailed"))),
  });

  const messages = thread.data?.messages ?? [];

  return (
    <div className="space-y-3 rounded-md border border-border p-3">
      <p className="text-xs font-medium text-foreground">
        {t("portal.threadWith", { name: thread.data?.authorName ?? t("portal.yourTeacher") })}
      </p>
      <p className="text-xs text-muted-foreground">{t("portal.privateHint")}</p>
      {messages.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("portal.noMessages")}</p>
      ) : (
        <ul className="space-y-2">
          {messages.map((message) => (
            <li
              key={message.id}
              className={`rounded-md p-2 text-xs ${
                message.mine ? "bg-primary/10 text-foreground" : "bg-muted text-foreground"
              }`}
            >
              <p className="whitespace-pre-wrap">{message.body}</p>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {new Date(message.created_at).toLocaleString(i18n.language)}
              </p>
            </li>
          ))}
        </ul>
      )}
      <div className="flex items-end gap-2">
        <Textarea
          aria-label={t("portal.replyPlaceholder")}
          placeholder={t("portal.replyPlaceholder")}
          className="min-h-16"
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <Button
          size="icon"
          aria-label={t("portal.send")}
          disabled={!body.trim() || send.isPending}
          onClick={() => send.mutate(body.trim())}
        >
          <Send className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- meetings */

function Meetings() {
  const { t, i18n } = useTranslation();
  const arabic = i18n.language.startsWith("ar");
  const qc = useQueryClient();
  const fetchSlots = useServerFn(listOfficeHourSlots);
  const fetchBookings = useServerFn(listMyOfficeHourBookings);
  const book = useServerFn(bookOfficeHourSlot);
  const cancel = useServerFn(cancelOfficeHourBooking);
  const [pending, setPending] = useState<{ id: string; topic: string } | null>(null);

  const slots = useQuery({
    queryKey: ["office-hour-slots", "available"],
    queryFn: () => fetchSlots({ data: { scope: "available", limit: 100 } }),
  });

  const bookings = useQuery({
    queryKey: ["office-hour-bookings", "mine"],
    queryFn: () => fetchBookings(),
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["office-hour-slots"] });
    void qc.invalidateQueries({ queryKey: ["office-hour-bookings"] });
  };

  const bookMutation = useMutation({
    mutationFn: (value: { id: string; topic: string }) =>
      book({ data: { slotId: value.id, ...(value.topic ? { topic: value.topic } : {}) } }),
    onSuccess: () => {
      setPending(null);
      toast.success(t("office.booked"));
      refresh();
    },
    onError: (error: Error) =>
      toast.error(t(`office.errors.${error.message}`, t("office.saveFailed"))),
  });

  const cancelMutation = useMutation({
    mutationFn: (bookingId: string) => cancel({ data: { bookingId } }),
    onSuccess: () => {
      toast.success(t("office.cancelled"));
      refresh();
    },
    onError: (error: Error) =>
      toast.error(t(`office.errors.${error.message}`, t("office.saveFailed"))),
  });

  const mine = (bookings.data ?? []).filter((row) => row.status !== "cancelled");
  const open = (slots.data ?? []).filter((slot) => !slot.booking);

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-2 text-sm font-semibold">{t("office.myBookings")}</h2>
        {bookings.isPending ? (
          <ListSkeleton rows={2} />
        ) : mine.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("portal.noBookings")}</p>
        ) : (
          <div className="space-y-2">
            {mine.map((row) => (
              <Card key={row.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {row.slot
                        ? new Date(row.slot.starts_at).toLocaleString(i18n.language)
                        : t("portal.slotRemoved")}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.slot?.teacher_name ?? t("portal.yourTeacher")}
                      {row.slot ? ` · ${t(`office.mode.${row.slot.mode}`)}` : ""}
                      {row.slot?.location_or_url ? ` · ${row.slot.location_or_url}` : ""}
                    </p>
                    {row.topic && <p className="mt-1 text-xs text-muted-foreground">{row.topic}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{t("office.bookedBadge")}</Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(row.id)}
                    >
                      {t("office.cancel")}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">{t("office.cancelHint")}</p>
      </section>

      <section>
        <h2 className="mb-2 text-sm font-semibold">{t("office.tabs.available")}</h2>
        {slots.isPending ? (
          <ListSkeleton rows={4} />
        ) : open.length === 0 ? (
          <EmptyState title={t("office.empty")} description={t("office.emptyBody")} />
        ) : (
          <div className="space-y-2">
            {open.map((slot) => (
              <Card key={slot.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {new Date(slot.starts_at).toLocaleString(i18n.language)} –{" "}
                      {new Date(slot.ends_at).toLocaleTimeString(i18n.language, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {slot.teacher_name ?? t("portal.yourTeacher")}
                      {` · ${t(`office.mode.${slot.mode}`)}`}
                      {slot.course
                        ? ` · ${slot.course.code} ${arabic ? slot.course.title_ar : slot.course.title_en}`
                        : ""}
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setPending({ id: slot.id, topic: "" })}>
                    {t("office.book")}
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Dialog open={!!pending} onOpenChange={(isOpen) => !isOpen && setPending(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("office.confirm")}</DialogTitle>
          </DialogHeader>
          {pending && (
            <div>
              <Label htmlFor="topic">{t("office.topic")}</Label>
              <Input
                id="topic"
                className="mt-1"
                placeholder={t("office.topicPlaceholder")}
                value={pending.topic}
                onChange={(event) => setPending({ ...pending, topic: event.target.value })}
              />
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              disabled={!pending || bookMutation.isPending}
              onClick={() => pending && bookMutation.mutate(pending)}
            >
              {t("office.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
