import { enrollmentResult } from "@/lib/enrollment-result";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Trash2, RefreshCw } from "lucide-react";
import {
  recomputeCourseTotals,
  releaseFinalGrades,
  setSpecialGrade,
} from "@/lib/grading.functions";
import { SPECIAL_GRADE_CODES } from "@/lib/grading";
import { useLocaleName } from "@/lib/sis";
import { useAccessibleCourses } from "@/lib/lms";
import {
  CourseGateMessage,
  CourseSelect,
  useAutoSelectSingleCourse,
} from "@/components/common/CourseGate";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { ComponentGradebook } from "@/components/lms/ComponentGradebook";

export const Route = createFileRoute("/_authenticated/gradebook")({
  head: () => ({
    meta: [
      { title: "Gradebook — Passion International University" },
      {
        name: "description",
        content: "Practical and theoretical course marks and released student results.",
      },
      { property: "og:title", content: "Gradebook — Passion International University" },
      {
        property: "og:description",
        content: "Practical and theoretical course marks and released student results.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: GradebookPage,
});

type Category = {
  id: string;
  course_id: string;
  name_ar: string;
  name_en: string | null;
  weight: number;
  position: number;
};

type Row = {
  id: string;
  student_id: string;
  computed_total: number | null;
  grade_letter: string | null;
  grade_code: string | null;
  final_released: boolean;
};

function GradebookPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["teacher", "trainer", "staff", "super_admin"]);
  const isRegistrar = hasAnyRole(["staff", "super_admin"]);
  const { data: courses = [], isLoading } = useAccessibleCourses();
  const [courseId, setCourseId] = useState("");
  useAutoSelectSingleCourse(courses, courseId, setCourseId);

  if (!canManage) {
    return (
      <>
        <PageHeader title={t("grading.gradebook")} />
        <EmptyState title={t("errors.forbiddenTitle")} description={t("errors.forbiddenBody")} />
      </>
    );
  }

  if (isLoading) return <ListSkeleton rows={5} />;

  return (
    <>
      <PageHeader
        title={t("grading.gradebook")}
        actions={<CourseSelect courses={courses} courseId={courseId} onChange={setCourseId} />}
      />
      {!courseId ? (
        <CourseGateMessage courses={courses} courseId={courseId} />
      ) : (
        <div className="mt-4 space-y-6">
          <ComponentGradebook key={courseId} courseId={courseId} />
          <CategoriesCard courseId={courseId} />
          <TotalsCard courseId={courseId} isRegistrar={isRegistrar} />
        </div>
      )}
    </>
  );
}

/* ---------------- Weighted categories ---------------- */

function CategoriesCard({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [nameAr, setNameAr] = useState("");
  const [weight, setWeight] = useState("");

  const { data: categories = [], isLoading } = useQuery({
    queryKey: ["grade-categories", courseId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_grade_categories")
        .select("*")
        .eq("course_id", courseId)
        .order("position");
      if (error) throw error;
      return data as Category[];
    },
  });

  const totalWeight = categories.reduce((s, c) => s + Number(c.weight), 0);

  const add = useMutation({
    mutationFn: async () => {
      const w = Number(weight);
      if (Number.isNaN(w) || w <= 0) throw new Error(t("grading.invalidWeight"));
      const { error } = await db("course_grade_categories").insert({
        course_id: courseId,
        name_ar: nameAr,
        weight: w,
        position: categories.length,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["grade-categories", courseId] });
      setNameAr("");
      setWeight("");
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("course_grade_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["grade-categories", courseId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">{t("grading.categories")}</h2>
        <Badge variant={totalWeight > 100 ? "destructive" : "secondary"}>{totalWeight}%</Badge>
      </div>
      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : (
        <div className="mt-3 space-y-2">
          {categories.length === 0 && (
            <p className="text-xs text-muted-foreground">{t("grading.noCategories")}</p>
          )}
          {categories.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-md border border-border p-2 text-sm"
            >
              <span>{pick({ title_ar: c.name_ar, title_en: c.name_en })}</span>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{Number(c.weight)}%</Badge>
                <Button size="icon" variant="ghost" onClick={() => del.mutate(c.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_8rem_auto] md:items-end">
        <div>
          <Label>{t("sis.titleAr")}</Label>
          <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("grading.weight")}</Label>
          <Input
            type="number"
            min={1}
            max={100}
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
          />
        </div>
        <Button disabled={!nameAr || !weight || add.isPending} onClick={() => add.mutate()}>
          {t("grading.addCategory")}
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{t("grading.weightsMustTotal")}</p>
    </section>
  );
}

/* ---------------- Student totals ---------------- */

function TotalsCard({ courseId, isRegistrar }: { courseId: string; isRegistrar: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["gradebook-rows", courseId],
    queryFn: async () => {
      const { data: rows, error } = await supabase
        .from("enrollments")
        .select(
          "id, student_id, computed_total, grade_letter, grade_code, final_released, enrollment_marks(*)",
        )
        .eq("course_id", courseId);
      if (error) throw error;
      const ids = [...new Set((rows ?? []).map((r) => r.student_id))];
      const { data: students } = ids.length
        ? await supabase.from("students").select("id, student_number").in("id", ids)
        : { data: [] as { id: string; student_number: string }[] };
      const byId = new Map((students ?? []).map((s) => [s.id, s.student_number]));
      return (rows ?? [])
        .map(enrollmentResult)
        .map((r) => ({ ...r, studentNumber: byId.get(r.student_id) ?? "" }));
    },
  });

  const rows = data ?? [];
  const released = rows.length > 0 && rows.every((r) => r.final_released);

  const invalidate = () => qc.invalidateQueries({ queryKey: ["gradebook-rows", courseId] });

  const recompute = useMutation({
    mutationFn: async () => await recomputeCourseTotals({ data: { courseId } }),
    onSuccess: (res) => {
      invalidate();
      if (res.reason === "no_categories") toast.error(t("grading.noCategories"));
      else toast.success(t("grading.recomputed", { count: res.updated }));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleFinal = useMutation({
    mutationFn: async () => await releaseFinalGrades({ data: { courseId, released: !released } }),
    onSuccess: () => {
      invalidate();
      toast.success(t("grading.released"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const special = useMutation({
    mutationFn: async (vars: { enrollmentId: string; code: string | null }) =>
      await setSpecialGrade({
        data: {
          enrollmentId: vars.enrollmentId,
          code: vars.code as "I" | "P" | "NC" | "AU" | null,
        },
      }),
    onSuccess: () => {
      invalidate();
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">{t("grading.total")}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={recompute.isPending}
            onClick={() => recompute.mutate()}
          >
            <RefreshCw className="h-4 w-4 me-1" />
            {t("grading.recompute")}
          </Button>
          <Button size="sm" onClick={() => toggleFinal.mutate()} disabled={rows.length === 0}>
            {released ? t("grading.hideFinal") : t("grading.releaseFinal")}
          </Button>
        </div>
      </div>

      {isLoading ? (
        <ListSkeleton rows={5} />
      ) : rows.length === 0 ? (
        <EmptyState title={t("lms.noStudents")} />
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-start text-xs text-muted-foreground">
              <tr>
                <th className="p-2 text-start">{t("sis.studentNumber")}</th>
                <th className="p-2 text-start">{t("grading.total")}</th>
                <th className="p-2 text-start">{t("sis.gradeLetter")}</th>
                <th className="p-2 text-start">{t("grading.gradeCode")}</th>
                <th className="p-2 text-start">{t("grading.releaseFinal")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-t border-border">
                  <td className="p-2 font-mono text-xs">{r.studentNumber}</td>
                  <td className="p-2">
                    {r.computed_total === null ? "—" : Number(r.computed_total).toFixed(1)}
                  </td>
                  <td className="p-2">{r.grade_letter ?? "—"}</td>
                  <td className="p-2">
                    {isRegistrar ? (
                      <Select
                        value={r.grade_code ?? "none"}
                        onValueChange={(v) =>
                          special.mutate({
                            enrollmentId: r.id,
                            code: v === "none" ? null : v,
                          })
                        }
                      >
                        <SelectTrigger className="w-28">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">—</SelectItem>
                          {SPECIAL_GRADE_CODES.map((c) => (
                            <SelectItem key={c} value={c}>
                              {c}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      (r.grade_code ?? "—")
                    )}
                  </td>
                  <td className="p-2">
                    {r.final_released ? (
                      <Badge>{t("exams.finalized")}</Badge>
                    ) : (
                      <Badge variant="secondary">{t("exams.gradePending")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
