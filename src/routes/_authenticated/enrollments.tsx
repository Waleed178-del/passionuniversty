import { enrollmentResult } from "@/lib/enrollment-result";
import { TableSkeleton } from "@/components/common/DataState";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { Pagination } from "@/components/common/Pagination";

import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { useLocaleName } from "@/lib/sis";
import { letterForGrade } from "@/lib/grading";

import { useAccessibleCourses, useStudentId } from "@/lib/lms";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, NoStudentRecordState } from "@/components/common/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { AlertTriangle, Plus, Trash2 } from "lucide-react";
import { enrollWithPrerequisiteCheck } from "@/lib/curriculum.functions";
import { cleanStudentSearch } from "@/lib/enrollment-search";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";

import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/enrollments")({
  head: () => ({
    meta: [
      { title: "Course Enrollment — Passion International University" },
      { name: "description", content: "Student course registration and academic history by term." },
      { property: "og:title", content: "Course Enrollment — Passion International University" },
      {
        property: "og:description",
        content: "Student course registration and academic history by term.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: EnrollmentsPage,
});

function useTerms() {
  return useQuery({
    queryKey: ["terms"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("academic_terms")
        .select("id, name_ar, name_en, is_active")
        .order("start_date", { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });
}

function EnrollmentsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const isStaff = hasAnyRole(["staff", "super_admin", "teacher", "trainer"]);
  return (
    <>
      <PageHeader title={t("enroll.title")} description={t("enroll.subtitle")} />
      {isStaff ? <StaffView /> : <StudentView />}
    </>
  );
}

type StudentEnrollmentRow = {
  id: string;
  grade: number | null;
  grade_letter: string | null;
  courses?: {
    code: string;
    title_ar: string;
    title_en: string;
    credits: number | null;
  } | null;
  academic_terms?: { name_ar: string; name_en: string } | null;
};

function StudentView() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const { data: studentId } = useStudentId();

  const { data = [], isLoading } = useQuery({
    queryKey: ["my-enrollments", studentId],
    enabled: !!studentId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select(
          "id, grade, grade_letter, enrollment_marks(*), courses(code,title_ar,title_en,credits), academic_terms:term_id(name_ar,name_en)",
        )
        .eq("student_id", studentId!)
        .limit(200);
      if (error) throw error;
      return (data ?? []).map(enrollmentResult) as unknown as StudentEnrollmentRow[];
    },
  });

  if (!studentId && !isLoading) return <NoStudentRecordState />;
  if (data.length === 0) return <EmptyState title={t("enroll.none")} description="" />;

  return (
    <Card className="mt-4">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.course")}</TableHead>
              <TableHead>{t("sis.term")}</TableHead>
              <TableHead>{t("documents.credits")}</TableHead>
              <TableHead>{t("documents.grade")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  {r.courses?.code} — {pick(r.courses ?? {})}
                </TableCell>
                <TableCell>{pick(r.academic_terms ?? {})}</TableCell>
                <TableCell>{r.courses?.credits}</TableCell>
                <TableCell>
                  {r.grade_letter ? (
                    <Badge variant="secondary">{r.grade_letter}</Badge>
                  ) : r.grade != null ? (
                    r.grade
                  ) : (
                    "—"
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function StaffView() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const { hasAnyRole } = useAuth();
  const canEnroll = hasAnyRole(["staff", "super_admin"]);
  const { data: courses = [] } = useAccessibleCourses();
  const { data: terms = [] } = useTerms();
  const [courseId, setCourseId] = useState("");
  const [termId, setTermId] = useState("");
  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();

  // Switching course/term restarts the roster from page 1.
  useEffect(() => {
    reset();
  }, [courseId, termId, reset]);

  type RosterRow = {
    id: string;
    grade: number | null;
    grade_letter: string | null;
    student_id: string;
    students?: { student_number: string } | null;
  };
  type RosterPage = { rows: RosterRow[]; meta: ReturnType<typeof paginationMeta> };

  const rosterKey = ["roster", courseId, termId, page, limit] as const;

  const rosterQuery = useQuery({
    queryKey: rosterKey,
    enabled: !!courseId && !!termId,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("enrollments")
        .select(
          "id, grade, grade_letter, enrollment_marks(*), student_id, students(student_number)",
          {
            count: "exact",
          },
        )
        .eq("course_id", courseId)
        .eq("term_id", termId)
        .order("created_at", { ascending: true })
        .range(from, to);
      if (error) throw error;
      return {
        rows: (data ?? []).map(enrollmentResult) as unknown as RosterRow[],
        meta: paginationMeta(page, limit, count ?? 0),
      } satisfies RosterPage;
    },
  });

  const roster = rosterQuery.data?.rows ?? [];

  // Seats are capped in the database; showing the count keeps officers from
  // discovering a full section only when the insert is refused.
  const seatsQuery = useQuery({
    queryKey: ["offering-seats", courseId, termId],
    enabled: !!courseId && !!termId,
    queryFn: async () => {
      const [offerings, taken] = await Promise.all([
        supabase
          .from("course_offerings")
          .select("capacity")
          .eq("course_id", courseId)
          .eq("term_id", termId),
        supabase
          .from("enrollments")
          .select("id", { count: "exact", head: true })
          .eq("course_id", courseId)
          .eq("term_id", termId),
      ]);
      if (offerings.error) throw offerings.error;
      if (taken.error) throw taken.error;
      const capacity = (offerings.data ?? []).reduce((sum, o) => sum + (o.capacity ?? 0), 0);
      return { capacity, taken: taken.count ?? 0 };
    },
  });

  const setGrade = useMutation({
    mutationFn: async ({ id, grade }: { id: string; grade: number | null }) => {
      const letter = grade == null ? null : letterForGrade(grade);
      const { error } = await supabase
        .from("enrollments")
        .update({ grade, grade_letter: letter })
        .eq("id", id);
      if (error) throw error;
    },
    // Optimistic: paint the new grade and its letter immediately, snapshot the
    // page so a failed write can be rolled back exactly.
    onMutate: async ({ id, grade }) => {
      await qc.cancelQueries({ queryKey: rosterKey });
      const previous = qc.getQueryData<RosterPage>(rosterKey);
      qc.setQueryData<RosterPage>(rosterKey, (old) =>
        old
          ? {
              ...old,
              rows: old.rows.map((r) =>
                r.id === id
                  ? {
                      ...r,
                      grade,
                      grade_letter: grade == null ? null : letterForGrade(grade),
                    }
                  : r,
              ),
            }
          : old,
      );
      return { previous };
    },
    onError: (e: Error, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(rosterKey, ctx.previous);
      toast.error(e.message);
    },
    onSuccess: () => toast.success(t("enroll.gradeSaved")),
    onSettled: () => qc.invalidateQueries({ queryKey: ["roster"] }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("enrollments").delete().eq("id", id);
      if (error) throw error;
    },
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: rosterKey });
      const previous = qc.getQueryData<RosterPage>(rosterKey);
      qc.setQueryData<RosterPage>(rosterKey, (old) =>
        old
          ? {
              ...old,
              rows: old.rows.filter((r) => r.id !== id),
              meta: { ...old.meta, total: Math.max(0, old.meta.total - 1) },
            }
          : old,
      );
      return { previous };
    },
    onError: (e: Error, _id, ctx) => {
      if (ctx?.previous) qc.setQueryData(rosterKey, ctx.previous);
      toast.error(e.message);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["roster"] }),
  });

  return (
    <Tabs defaultValue="roster" className="mt-4">
      <TabsList>
        <TabsTrigger value="roster">
          {t("enroll.tabRoster", { defaultValue: "Roster by course" })}
        </TabsTrigger>
        <TabsTrigger value="all">
          {t("enroll.tabAll", { defaultValue: "All enrollments" })}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="roster">
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger className="w-64">
                <SelectValue placeholder={t("lms.selectCourse")} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} — {pick(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={termId} onValueChange={setTermId}>
              <SelectTrigger className="w-56">
                <SelectValue placeholder={t("sis.term")} />
              </SelectTrigger>
              <SelectContent>
                {terms.map((tm) => (
                  <SelectItem key={tm.id} value={tm.id}>
                    {pick(tm)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {seatsQuery.data && seatsQuery.data.capacity > 0 ? (
              <Badge
                variant={
                  seatsQuery.data.taken >= seatsQuery.data.capacity ? "destructive" : "secondary"
                }
              >
                {t("enroll.seats", {
                  taken: seatsQuery.data.taken,
                  capacity: seatsQuery.data.capacity,
                })}
              </Badge>
            ) : null}
            {canEnroll && courseId && termId && (
              <EnrollDialog courseId={courseId} termId={termId} />
            )}
          </div>

          {!courseId || !termId ? (
            <EmptyState title={t("enroll.pick")} description="" />
          ) : roster.length === 0 ? (
            <EmptyState title={t("enroll.none")} description="" />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("sis.studentNumber")}</TableHead>
                      <TableHead>{t("documents.grade")}</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {roster.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell>{r.students?.student_number}</TableCell>
                        <TableCell className="flex items-center gap-2">
                          <Input
                            type="number"
                            className="w-24"
                            defaultValue={r.grade ?? ""}
                            onBlur={(e) => {
                              const v = e.target.value === "" ? null : Number(e.target.value);
                              if (v !== (r.grade == null ? null : Number(r.grade))) {
                                setGrade.mutate({ id: r.id, grade: v });
                              }
                            }}
                          />
                          {r.grade_letter && <Badge variant="secondary">{r.grade_letter}</Badge>}
                        </TableCell>
                        <TableCell className="text-end">
                          {canEnroll && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => remove.mutate(r.id)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Pagination
                  meta={rosterQuery.data?.meta}
                  onPageChange={setPage}
                  onLimitChange={setLimit}
                  isFetching={rosterQuery.isFetching}
                />
              </CardContent>
            </Card>
          )}
        </div>
      </TabsContent>
      <TabsContent value="all">
        <AllEnrollments />
      </TabsContent>
    </Tabs>
  );
}

/**
 * General enrollment register for staff: every enrollment across courses and
 * terms, most recent first, with the student name resolved from profiles
 * (which sits behind auth.users and cannot be joined by PostgREST).
 */
function AllEnrollments() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const { page, limit, setPage, setLimit, from, to } = usePagination();

  type Row = {
    id: string;
    grade: number | null;
    grade_letter: string | null;
    created_at: string;
    students: { student_number: string; user_id: string } | null;
    courses: { code: string; title_en: string; title_ar: string } | null;
    academic_terms: { name_en: string; name_ar: string } | null;
  };

  const query = useQuery({
    queryKey: ["all-enrollments", page, limit],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const { data, error, count } = await supabase
        .from("enrollments")
        .select(
          "id, grade, grade_letter, enrollment_marks(*), created_at, students(student_number, user_id), courses(code, title_en, title_ar), academic_terms(name_en, name_ar)",
          { count: "exact" },
        )
        .order("created_at", { ascending: false })
        .range(from, to);
      if (error) throw error;
      const rows = (data ?? []).map(enrollmentResult) as unknown as Row[];
      const userIds = [
        ...new Set(rows.map((r) => r.students?.user_id).filter(Boolean)),
      ] as string[];
      const nameByUserId = new Map<string, string>();
      if (userIds.length > 0) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id, full_name_en, full_name_ar")
          .in("id", userIds);
        for (const p of profs ?? []) nameByUserId.set(p.id, pick(p));
      }
      return { rows, meta: paginationMeta(page, limit, count ?? 0), nameByUserId };
    },
  });

  const rows = query.data?.rows ?? [];

  return (
    <Card className="mt-4">
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.studentName", { defaultValue: "Student name" })}</TableHead>
              <TableHead>{t("sis.studentNumber")}</TableHead>
              <TableHead>{t("lms.course", { defaultValue: "Course" })}</TableHead>
              <TableHead>{t("sis.term")}</TableHead>
              <TableHead>{t("documents.grade")}</TableHead>
              <TableHead>{t("sis.created")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isLoading ? (
              <TableSkeleton columns={6} />
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  {t("enroll.none")}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-sm font-medium">
                    {(r.students && query.data?.nameByUserId.get(r.students.user_id)) || "—"}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {r.students?.student_number ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {r.courses ? `${r.courses.code} — ${pick(r.courses)}` : "—"}
                  </TableCell>
                  <TableCell className="text-sm">
                    {r.academic_terms ? pick(r.academic_terms) : "—"}
                  </TableCell>
                  <TableCell>
                    {r.grade != null ? (
                      <span className="flex items-center gap-2">
                        {r.grade}
                        {r.grade_letter && <Badge variant="secondary">{r.grade_letter}</Badge>}
                      </span>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    {new Date(r.created_at).toLocaleDateString()}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination
          meta={query.data?.meta}
          onPageChange={setPage}
          onLimitChange={setLimit}
          isFetching={query.isFetching}
        />
      </CardContent>
    </Card>
  );
}

/**
 * Enrolment goes through the server function so the prerequisite engine decides
 * eligibility. A refusal is shown with the exact missing course codes, and a
 * registrar may waive it — the waiver and its reason are written to the audit log.
 */
function EnrollDialog({ courseId, termId }: { courseId: string; termId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [blocked, setBlocked] = useState<{ studentId: string; missing: string } | null>(null);
  const [reason, setReason] = useState("");
  const searchTerm = useDebouncedValue(cleanStudentSearch(search), 250);

  const { data: students = [] } = useQuery({
    queryKey: ["enroll-students", searchTerm],
    enabled: open,
    queryFn: async () => {
      const matchedProfiles = searchTerm
        ? await supabase
            .from("profiles")
            .select("id")
            .or(`full_name_ar.ilike.%${searchTerm}%,full_name_en.ilike.%${searchTerm}%`)
            .limit(100)
        : { data: [], error: null };
      if (matchedProfiles.error) throw matchedProfiles.error;
      let q = supabase
        .from("students")
        .select("id, user_id, student_number, programs(name_ar,name_en,faculties(name_ar,name_en))")
        .order("student_number")
        .limit(20);
      if (searchTerm) {
        const ids = (matchedProfiles.data ?? []).map((p) => p.id);
        q = ids.length
          ? q.or(`student_number.ilike.%${searchTerm}%,user_id.in.(${ids.join(",")})`)
          : q.ilike("student_number", `%${searchTerm}%`);
      }
      const { data, error } = await q;
      if (error) throw error;
      const userIds = (data ?? []).map((s) => s.user_id);
      const profiles = userIds.length
        ? await supabase.from("profiles").select("id,full_name_ar,full_name_en").in("id", userIds)
        : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p]));
      return (data ?? []).map((s) => ({ ...s, profile: names.get(s.user_id) }));
    },
  });

  const enroll = useMutation({
    mutationFn: (vars: { studentId: string; override: boolean }) =>
      enrollWithPrerequisiteCheck({
        data: {
          studentId: vars.studentId,
          courseId,
          termId,
          override: vars.override,
          overrideReason: vars.override ? reason || null : null,
        },
      }) as Promise<{ overridden: boolean }>,
    onSuccess: (result) => {
      toast.success(result?.overridden ? t("curric.overrideDone") : t("enroll.enrolled"));
      setBlocked(null);
      setReason("");
      qc.invalidateQueries({ queryKey: ["roster"] });
    },
    onError: (e: Error, vars) => {
      if (e.message.startsWith("prerequisites_not_met")) {
        const missing = e.message.split(":").slice(1).join(":").trim();
        setBlocked({ studentId: vars.studentId, missing });
        toast.error(t("curric.blocked", { missing }));
        return;
      }
      toast.error(t(`errors.${e.message}`, { defaultValue: e.message }));
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) {
          setBlocked(null);
          setReason("");
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 h-4 w-4" />
          {t("enroll.add")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("enroll.add")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("sis.search")}</Label>
            <Input
              aria-label={t("sis.search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="max-h-64 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {students.map((s) => (
              <div key={s.id} className="flex items-center justify-between p-2 text-sm">
                <span className="min-w-0 space-y-1">
                  <span className="block font-medium">{s.profile ? pick(s.profile) : "—"}</span>
                  <span className="block font-mono text-xs">{s.student_number}</span>
                  <span className="block text-xs text-muted-foreground">
                    {s.programs?.faculties ? pick(s.programs.faculties) : ""}
                    {s.programs ? ` · ${pick(s.programs)}` : ""}
                  </span>
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={enroll.isPending}
                  onClick={() => {
                    setBlocked(null);
                    enroll.mutate({ studentId: s.id, override: false });
                  }}
                >
                  {t("enroll.add")}
                </Button>
              </div>
            ))}
          </div>

          {blocked ? (
            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p className="flex items-center gap-2 text-sm font-medium text-destructive">
                <AlertTriangle className="h-4 w-4" />
                {t("curric.blocked", { missing: blocked.missing })}
              </p>
              <div>
                <Label>{t("curric.overrideReason")}</Label>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} />
              </div>
              <Button
                size="sm"
                variant="destructive"
                disabled={reason.trim().length < 3 || enroll.isPending}
                onClick={() => enroll.mutate({ studentId: blocked.studentId, override: true })}
              >
                {t("curric.overrideEnroll")}
              </Button>
            </div>
          ) : null}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("common.back")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
