import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { useLocaleName } from "@/lib/sis";
import { ComponentMarksInput, componentOutcome } from "@/lib/component-grades";
import { saveComponentMarksFn } from "@/lib/component-grades.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
type Marks = Database["public"]["Tables"]["enrollment_marks"]["Row"];

export function ComponentGradebook({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const [termId, setTermId] = useState("");
  const [studentId, setStudentId] = useState("all");
  const terms = useQuery({
    queryKey: ["component-terms"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("academic_terms")
        .select("id,name_ar,name_en")
        .order("start_date", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data ?? [];
    },
  });
  const rows = useQuery({
    queryKey: ["component-gradebook", courseId, termId],
    enabled: !!termId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("enrollments")
        .select("id,student_id,students(user_id,student_number),enrollment_marks(*)")
        .eq("course_id", courseId)
        .eq("term_id", termId)
        .limit(500);
      if (error) throw error;
      const ids = (data ?? []).flatMap((r) => (r.students ? [r.students.user_id] : []));
      const profiles = ids.length
        ? await supabase.from("profiles").select("id,full_name_ar,full_name_en").in("id", ids)
        : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      const names = new Map((profiles.data ?? []).map((p) => [p.id, pick(p)]));
      return (data ?? []).map((r) => ({
        ...r,
        name: r.students ? (names.get(r.students.user_id) ?? "—") : "—",
      }));
    },
  });
  return (
    <section className="space-y-4">
      <h2 className="font-semibold">{t("academic.componentGrades")}</h2>
      <div className="flex flex-wrap gap-3">
        <Select
          value={termId}
          onValueChange={(value) => {
            setTermId(value);
            setStudentId("all");
          }}
        >
          <SelectTrigger className="w-56">
            <SelectValue placeholder={t("sis.term")} />
          </SelectTrigger>
          <SelectContent>
            {(terms.data ?? []).map((term) => (
              <SelectItem key={term.id} value={term.id}>
                {pick(term)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={studentId} onValueChange={setStudentId}>
          <SelectTrigger className="w-64">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("academic.allEnrolled")}</SelectItem>
            {(rows.data ?? []).map((r) => (
              <SelectItem key={r.id} value={r.student_id}>
                {r.name} · {r.students?.student_number}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {(rows.error || terms.error) && <p className="text-destructive">{t("common.error")}</p>}
      {(rows.data ?? [])
        .filter((r) => studentId === "all" || r.student_id === studentId)
        .map((r) => (
          <MarksRow
            key={`${r.id}-${r.enrollment_marks?.updated_at ?? "new"}`}
            enrollmentId={r.id}
            name={`${r.name} · ${r.students?.student_number ?? ""}`}
            marks={r.enrollment_marks}
          />
        ))}
    </section>
  );
}
function MarksRow({
  enrollmentId,
  name,
  marks,
}: {
  enrollmentId: string;
  name: string;
  marks: Marks | null;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [pMax, setPMax] = useState(String(marks?.practical_max ?? 40));
  const [tMax, setTMax] = useState(String(marks?.theoretical_max ?? 60));
  const [pScore, setPScore] = useState(
    marks?.practical_score == null ? "" : String(marks.practical_score),
  );
  const [tScore, setTScore] = useState(
    marks?.theoretical_score == null ? "" : String(marks.theoretical_score),
  );
  const [released, setReleased] = useState(marks?.released ?? false);
  const value = {
    enrollmentId,
    practicalMax: Number(pMax),
    theoreticalMax: Number(tMax),
    practicalScore: pScore === "" ? null : Number(pScore),
    theoreticalScore: tScore === "" ? null : Number(tScore),
    released,
  };
  const valid = pMax !== "" && tMax !== "" && ComponentMarksInput.safeParse(value).success;
  const save = useMutation({
    mutationFn: () => saveComponentMarksFn({ data: value }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["component-gradebook"] });
      void qc.invalidateQueries({ queryKey: ["student-record"] });
      void qc.invalidateQueries({ queryKey: ["gradebook-enrollments"] });
      void qc.invalidateQueries({ queryKey: ["dashboard"] });
      void qc.invalidateQueries({ queryKey: ["enrollments"] });
      toast.success(t("enroll.gradeSaved"));
    },
    onError: () => toast.error(t("common.error")),
  });
  return (
    <div className="space-y-3 border-b border-border pb-4">
      <p className="font-medium">{name}</p>
      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { key: "practicalMax", value: pMax, set: setPMax },
          { key: "practicalScore", value: pScore, set: setPScore },
          { key: "theoreticalMax", value: tMax, set: setTMax },
          { key: "theoreticalScore", value: tScore, set: setTScore },
        ].map((field) => (
          <div key={field.key}>
            <Label htmlFor={`${enrollmentId}-${field.key}`}>{t(`academic.${field.key}`)}</Label>
            <Input
              id={`${enrollmentId}-${field.key}`}
              type="number"
              min={0}
              max={100}
              step="0.01"
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <span>
          {t("grading.total")}: {marks?.total ?? "—"} ·{" "}
          {marks?.total == null ? "—" : t(`academic.${componentOutcome(marks.total)}`)}
        </span>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={released} onCheckedChange={(v) => setReleased(v === true)} />
          {t("grading.releaseFinal")}
        </label>
        <Button onClick={() => save.mutate()} disabled={!valid || save.isPending}>
          {t("common.save")}
        </Button>
        {!valid && <span className="text-xs text-destructive">{t("academic.invalidMarks")}</span>}
      </div>
    </div>
  );
}
