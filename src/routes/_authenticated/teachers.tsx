import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { useLocaleName } from "@/lib/sis";
import { Trash2, UserPlus, BookPlus } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/teachers")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: TeachersPage,
});

type Profile = {
  id: string;
  full_name_ar: string | null;
  full_name_en: string | null;
  email: string | null;
};
type Assignment = {
  id: string;
  teacher_id: string;
  course_id: string;
  term_id: string;
  courses: { id: string; code: string; title_ar: string; title_en: string } | null;
  academic_terms: { id: string; name_ar: string; name_en: string } | null;
};

function TeachersPage() {
  const { t } = useTranslation();
  const { hasAnyRole, hasRole } = useAuth();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const canView = hasAnyRole(["super_admin", "staff"]);
  const isAdmin = hasRole("super_admin");
  const [search, setSearch] = useState("");
  const [assignFor, setAssignFor] = useState<Profile | null>(null);
  const [promoteOpen, setPromoteOpen] = useState(false);

  const { data: teachers = [], isLoading } = useQuery({
    queryKey: ["teachers-list"],
    enabled: canView,
    queryFn: async () => {
      const { data: roles, error } = await supabase
        .from("user_roles")
        .select("user_id")
        .eq("role", "teacher");
      if (error) throw error;
      const ids = (roles ?? []).map((r) => r.user_id);
      if (!ids.length) return [] as Profile[];
      const { data: profs, error: pe } = await supabase
        .from("profiles")
        .select("id,full_name_ar,full_name_en,email")
        .in("id", ids);
      if (pe) throw pe;
      return (profs ?? []) as Profile[];
    },
  });

  const { data: assignments = [] } = useQuery({
    queryKey: ["teacher-assignments"],
    enabled: canView,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("course_instructors")
        .select(
          "id,teacher_id,course_id,term_id, courses(id,code,title_ar,title_en), academic_terms(id,name_ar,name_en)",
        );
      if (error) throw error;
      return (data ?? []) as unknown as Assignment[];
    },
  });

  if (!canView)
    return (
      <>
        <PageHeader title={t("nav.teachers")} />
        <EmptyState title={t("analytics.restricted")} />
      </>
    );

  const filtered = teachers.filter((r) => {
    const q = search.toLowerCase();
    if (!q) return true;
    return [r.full_name_ar, r.full_name_en, r.email]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const assignmentsByTeacher = new Map<string, Assignment[]>();
  assignments.forEach((a) => {
    const list = assignmentsByTeacher.get(a.teacher_id) ?? [];
    list.push(a);
    assignmentsByTeacher.set(a.teacher_id, list);
  });

  return (
    <>
      <PageHeader
        title={t("nav.teachers")}
        actions={
          <div className="flex gap-2">
            <Input
              placeholder={t("sis.search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-56"
            />
            {isAdmin && (
              <Button onClick={() => setPromoteOpen(true)}>
                <UserPlus className="h-4 w-4 me-2" />
                {t("teachers.promote")}
              </Button>
            )}
          </div>
        }
      />

      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.student")}</TableHead>
              <TableHead>{t("common.email")}</TableHead>
              <TableHead>{t("teachers.assignedCourses")}</TableHead>
              <TableHead className="text-end">{t("sis.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={4}>{t("common.loading")}</TableCell>
              </TableRow>
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((p) => {
                const list = assignmentsByTeacher.get(p.id) ?? [];
                return (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{pick(p)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.email}</TableCell>
                    <TableCell>
                      {list.length === 0 ? (
                        <span className="text-muted-foreground text-sm">—</span>
                      ) : (
                        <div className="flex flex-wrap gap-1">
                          {list.map((a) => (
                            <Badge key={a.id} variant="secondary" className="gap-2">
                              <span>
                                {a.courses?.code} ·{" "}
                                {a.courses
                                  ? pick({
                                      full_name_ar: a.courses.title_ar,
                                      full_name_en: a.courses.title_en,
                                    })
                                  : ""}
                              </span>
                              <span className="text-xs opacity-70">
                                ({a.academic_terms ? pick(a.academic_terms) : ""})
                              </span>
                              <button
                                onClick={async () => {
                                  if (!confirm(t("sis.confirmDelete"))) return;
                                  const { error } = await db("course_instructors")
                                    .delete()
                                    .eq("id", a.id);
                                  if (error) return toast.error(error.message);
                                  toast.success(t("teachers.unassigned"));
                                  qc.invalidateQueries({ queryKey: ["teacher-assignments"] });
                                }}
                                className="hover:text-destructive"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </Badge>
                          ))}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button size="sm" variant="outline" onClick={() => setAssignFor(p)}>
                        <BookPlus className="h-4 w-4 me-2" />
                        {t("teachers.assign")}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {assignFor && <AssignDialog teacher={assignFor} onClose={() => setAssignFor(null)} />}
      {promoteOpen && <PromoteDialog onClose={() => setPromoteOpen(false)} />}
    </>
  );
}

function AssignDialog({ teacher, onClose }: { teacher: Profile; onClose: () => void }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState("");
  const [termId, setTermId] = useState("");

  const { data: courses = [] } = useQuery({
    queryKey: ["all-courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id,code,title_ar,title_en")
        .order("code");
      if (error) throw error;
      return data ?? [];
    },
  });
  const { data: terms = [] } = useQuery({
    queryKey: ["all-terms"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("academic_terms")
        .select("id,name_ar,name_en,is_active")
        .order("start_date", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await db("course_instructors").insert({
        teacher_id: teacher.id,
        course_id: courseId,
        term_id: termId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success(t("teachers.assigned"));
      qc.invalidateQueries({ queryKey: ["teacher-assignments"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("teachers.assignTo", { name: pick(teacher) })}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("sis.course")}</Label>
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger>
                <SelectValue placeholder={t("sis.course")} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} · {pick({ full_name_ar: c.title_ar, full_name_en: c.title_en })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("sis.term")}</Label>
            <Select value={termId} onValueChange={setTermId}>
              <SelectTrigger>
                <SelectValue placeholder={t("sis.term")} />
              </SelectTrigger>
              <SelectContent>
                {terms.map((tr) => (
                  <SelectItem key={tr.id} value={tr.id}>
                    {pick(tr)}
                    {tr.is_active ? " •" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button disabled={!courseId || !termId || save.isPending} onClick={() => save.mutate()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PromoteDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [email, setEmail] = useState("");

  const promote = useMutation({
    mutationFn: async () => {
      const { data: prof, error: pe } = await supabase
        .from("profiles")
        .select("id")
        .eq("email", email.trim().toLowerCase())
        .maybeSingle();
      if (pe) throw pe;
      if (!prof) throw new Error(t("messaging.notFound"));
      const { error } = await db("user_roles").insert({ user_id: prof.id, role: "teacher" });
      if (error && !error.message.includes("duplicate")) throw error;
    },
    onSuccess: () => {
      toast.success(t("teachers.promoted"));
      qc.invalidateQueries({ queryKey: ["teachers-list"] });
      onClose();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("teachers.promote")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2">
          <Label>{t("messaging.userEmail")}</Label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teacher@piu.edu"
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button disabled={!email || promote.isPending} onClick={() => promote.mutate()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
