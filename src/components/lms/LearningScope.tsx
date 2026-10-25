import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { useLocaleName } from "@/lib/sis";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type LearningScopeValue = { term_id: string | null; target_student_ids: string[] | null };
export function LearningScope({
  courseId,
  value,
  onChange,
}: {
  courseId: string;
  value: LearningScopeValue;
  onChange: (value: LearningScopeValue) => void;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const terms = useQuery({
    queryKey: ["learning-scope-terms"],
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
  const students = useQuery({
    queryKey: ["learning-scope-students", courseId, value.term_id],
    enabled: !!value.term_id,
    queryFn: async () => {
      if (!value.term_id) return [];
      const { data, error } = await supabase
        .from("enrollments")
        .select("student_id,students(id,user_id,student_number)")
        .eq("course_id", courseId)
        .eq("term_id", value.term_id)
        .limit(500);
      if (error) throw error;
      const rows = (data ?? []).flatMap((e) => (e.students ? [e.students] : []));
      const ids = rows.map((s) => s.user_id);
      const profiles = ids.length
        ? await supabase.from("profiles").select("id,full_name_ar,full_name_en").in("id", ids)
        : { data: [], error: null };
      if (profiles.error) throw profiles.error;
      const names = new Map((profiles.data ?? []).map((p) => [p.id, p]));
      return rows.map((s) => ({ ...s, profile: names.get(s.user_id) }));
    },
  });
  return (
    <div className="space-y-3">
      <Label>{t("sis.term")}</Label>
      <Select
        value={value.term_id ?? "shared"}
        onValueChange={(term) =>
          onChange({
            term_id: term === "shared" ? null : term,
            target_student_ids: null,
          })
        }
      >
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="shared">{t("academic.shared")}</SelectItem>
          {(terms.data ?? []).map((term) => (
            <SelectItem key={term.id} value={term.id}>
              {pick(term)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value.term_id && (
        <>
          <Label>{t("sis.student")}</Label>
          <Select
            value={value.target_student_ids === null ? "all" : "selected"}
            onValueChange={(mode) =>
              onChange({ ...value, target_student_ids: mode === "all" ? null : [] })
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("academic.allEnrolled")}</SelectItem>
              <SelectItem value="selected">{t("academic.selectedStudents")}</SelectItem>
            </SelectContent>
          </Select>
          {value.target_student_ids !== null && (
            <div className="max-h-44 space-y-2 overflow-y-auto">
              {(students.data ?? []).map((student) => (
                <label key={student.id} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={value.target_student_ids?.includes(student.id)}
                    onCheckedChange={(checked) =>
                      onChange({
                        ...value,
                        target_student_ids: checked
                          ? [...(value.target_student_ids ?? []), student.id]
                          : (value.target_student_ids ?? []).filter((id) => id !== student.id),
                      })
                    }
                  />
                  {student.profile ? pick(student.profile) : "—"} · {student.student_number}
                </label>
              ))}
            </div>
          )}
        </>
      )}
      {(terms.error || students.error) && (
        <p className="text-sm text-destructive">{t("common.error")}</p>
      )}
    </div>
  );
}
