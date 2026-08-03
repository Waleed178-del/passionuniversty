import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Circle, Clock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useLocaleName } from "@/lib/sis";
import { GRADE_POINTS } from "@/lib/grading";
import {
  REQUIREMENT_CATEGORIES,
  type AuditRowStatus,
  type CategorySummary,
} from "@/lib/curriculum";
import {
  addPrerequisiteItem,
  getCoursePrerequisites,
  getDegreeAudit,
  getProgramRequirements,
  removePrerequisiteGroup,
  removePrerequisiteItem,
  removeProgramRequirement,
  savePrerequisiteGroup,
  saveProgramRequirement,
} from "@/lib/curriculum.functions";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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

export const Route = createFileRoute("/_authenticated/curriculum")({
  head: () => ({
    meta: [
      { title: "Curriculum & Degree Audit — University Hub" },
      {
        name: "description",
        content:
          "Program requirements, prerequisite rules and each student's progress toward the degree.",
      },
      { property: "og:title", content: "Curriculum & Degree Audit — University Hub" },
      {
        property: "og:description",
        content:
          "Program requirements, prerequisite rules and each student's progress toward the degree.",
      },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CurriculumPage,
});

function CurriculumPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const isStaff = hasAnyRole(["staff", "super_admin", "registrar", "dean", "department_head"]);

  return (
    <>
      <PageHeader title={t("curric.title")} description={t("curric.subtitle")} />
      {isStaff ? (
        <Tabs defaultValue="requirements" className="mt-4">
          <TabsList>
            <TabsTrigger value="requirements">{t("curric.requirements")}</TabsTrigger>
            <TabsTrigger value="prereqs">{t("curric.prereqs")}</TabsTrigger>
            <TabsTrigger value="audit">{t("curric.audit")}</TabsTrigger>
          </TabsList>
          <TabsContent value="requirements" className="mt-4">
            <RequirementsPanel />
          </TabsContent>
          <TabsContent value="prereqs" className="mt-4">
            <PrereqPanel />
          </TabsContent>
          <TabsContent value="audit" className="mt-4">
            <StaffAuditPanel />
          </TabsContent>
        </Tabs>
      ) : (
        <DegreeAuditView />
      )}
    </>
  );
}

/* --------------------------------- shared -------------------------------- */

function usePrograms() {
  return useQuery({
    queryKey: ["curric-programs"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("programs")
        .select("id, code, name_ar, name_en")
        .order("code")
        .limit(200);
      if (error) throw error;
      return data ?? [];
    },
  });
}

function useCourses() {
  return useQuery({
    queryKey: ["curric-courses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("courses")
        .select("id, code, title_ar, title_en, credits, program_id")
        .order("code")
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });
}

function showError(t: (k: string, o?: any) => string, e: Error) {
  if (e.message.startsWith("prerequisites_not_met")) {
    const missing = e.message.split(":").slice(1).join(":").trim();
    toast.error(t("curric.blocked", { missing }));
    return;
  }
  toast.error(t(`errors.${e.message}`, { defaultValue: e.message }));
}

/* ----------------------------- requirements ------------------------------ */

function RequirementsPanel() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const { data: programs = [] } = usePrograms();
  const [programId, setProgramId] = useState("");

  useEffect(() => {
    if (!programId && programs.length > 0) setProgramId(programs[0].id);
  }, [programs, programId]);

  const { data: requirements = [], isLoading } = useQuery({
    queryKey: ["program-requirements", programId],
    enabled: !!programId,
    queryFn: () => getProgramRequirements({ data: { programId } }) as Promise<any[]>,
  });

  const remove = useMutation({
    mutationFn: (requirementId: string) => removeProgramRequirement({ data: { requirementId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["program-requirements", programId] }),
    onError: (e: Error) => showError(t, e),
  });

  const totalCredits = requirements.reduce(
    (acc: number, r: any) => acc + (r.creditsTowardDegree || r.course?.credits || 0),
    0,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <Label>{t("sis.program")}</Label>
          <Select value={programId} onValueChange={setProgramId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {programs.map((p: any) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.code} — {pick(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {programId ? <RequirementDialog programId={programId} /> : null}
        <Badge variant="secondary">{t("curric.totalCredits", { count: totalCredits })}</Badge>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4">
              <ListSkeleton rows={5} columns={4} />
            </div>
          ) : requirements.length === 0 ? (
            <div className="p-4">
              <EmptyState title={t("curric.noRequirements")} description={t("curric.noRequirementsBody")} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("sis.course")}</TableHead>
                  <TableHead>{t("curric.category")}</TableHead>
                  <TableHead>{t("documents.credits")}</TableHead>
                  <TableHead>{t("curric.term")}</TableHead>
                  <TableHead>{t("curric.required")}</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {requirements.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">
                      {r.course?.code} — {pick(r.course ?? {})}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{t(`curric.categories.${r.category}`)}</Badge>
                    </TableCell>
                    <TableCell>{r.creditsTowardDegree || r.course?.credits || 0}</TableCell>
                    <TableCell>{r.recommendedTermNumber ?? "—"}</TableCell>
                    <TableCell>
                      {r.isRequired ? t("common.yes") : t("common.no")}
                    </TableCell>
                    <TableCell className="text-end">
                      <div className="flex justify-end gap-1">
                        <RequirementDialog programId={programId} existing={r} />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => remove.mutate(r.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function RequirementDialog({
  programId,
  existing,
}: {
  programId: string;
  existing?: any;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const { data: courses = [] } = useCourses();
  const [open, setOpen] = useState(false);
  const [courseId, setCourseId] = useState(existing?.courseId ?? "");
  const [category, setCategory] = useState(existing?.category ?? "core");
  const [credits, setCredits] = useState(String(existing?.creditsTowardDegree ?? 0));
  const [term, setTerm] = useState(
    existing?.recommendedTermNumber ? String(existing.recommendedTermNumber) : "",
  );
  const [isRequired, setIsRequired] = useState(existing?.isRequired ?? true);

  const save = useMutation({
    mutationFn: () =>
      saveProgramRequirement({
        data: {
          id: existing?.id ?? null,
          programId,
          courseId,
          category: category as never,
          isRequired,
          creditsTowardDegree: Number(credits) || 0,
          recommendedTermNumber: term ? Number(term) : null,
        },
      }),
    onSuccess: () => {
      toast.success(t("common.saved"));
      setOpen(false);
      qc.invalidateQueries({ queryKey: ["program-requirements", programId] });
    },
    onError: (e: Error) => showError(t, e),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {existing ? (
          <Button size="sm" variant="outline">
            {t("common.edit")}
          </Button>
        ) : (
          <Button>
            <Plus className="me-2 h-4 w-4" />
            {t("curric.addRequirement")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("curric.addRequirement")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("sis.course")}</Label>
            <Select value={courseId} onValueChange={setCourseId}>
              <SelectTrigger>
                <SelectValue placeholder={t("lms.selectCourse")} />
              </SelectTrigger>
              <SelectContent>
                {courses.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.code} — {pick(c)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("curric.category")}</Label>
            <Select value={category} onValueChange={setCategory}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REQUIREMENT_CATEGORIES.map((c) => (
                  <SelectItem key={c} value={c}>
                    {t(`curric.categories.${c}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("curric.creditsToward")}</Label>
              <Input
                type="number"
                min={0}
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("curric.recommendedTerm")}</Label>
              <Input
                type="number"
                min={1}
                value={term}
                onChange={(e) => setTerm(e.target.value)}
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={isRequired}
              onCheckedChange={(v) => setIsRequired(v === true)}
            />
            {t("curric.required")}
          </label>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={!courseId || save.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ---------------------------- prerequisites ------------------------------ */

function PrereqPanel() {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const { data: courses = [] } = useCourses();
  const [courseId, setCourseId] = useState("");

  useEffect(() => {
    if (!courseId && courses.length > 0) setCourseId(courses[0].id);
  }, [courses, courseId]);

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ["course-prereqs", courseId],
    enabled: !!courseId,
    queryFn: () => getCoursePrerequisites({ data: { courseId } }) as Promise<any[]>,
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["course-prereqs", courseId] });

  const removeGroup = useMutation({
    mutationFn: (groupId: string) => removePrerequisiteGroup({ data: { groupId } }),
    onSuccess: invalidate,
    onError: (e: Error) => showError(t, e),
  });
  const removeItem = useMutation({
    mutationFn: (itemId: string) => removePrerequisiteItem({ data: { itemId } }),
    onSuccess: invalidate,
    onError: (e: Error) => showError(t, e),
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full max-w-sm">
          <Label>{t("sis.course")}</Label>
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c: any) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.code} — {pick(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {courseId ? <GroupDialog courseId={courseId} /> : null}
      </div>

      <p className="text-sm text-muted-foreground">{t("curric.prereqHelp")}</p>

      {isLoading ? (
        <ListSkeleton rows={3} columns={3} />
      ) : groups.length === 0 ? (
        <EmptyState title={t("curric.noPrereqs")} description={t("curric.noPrereqsBody")} />
      ) : (
        <div className="space-y-3">
          {groups.map((g: any) => (
            <Card key={g.id}>
              <CardHeader className="flex flex-row items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-base">
                    {g.label || t("curric.group", { n: g.position + 1 })}
                  </CardTitle>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    <Badge variant="secondary">{t(`curric.logic.${g.logic}`)}</Badge>
                    {g.minCreditsCompleted ? (
                      <Badge variant="outline">
                        {t("curric.minCredits", { count: g.minCreditsCompleted })}
                      </Badge>
                    ) : null}
                    {g.minStandingTerm ? (
                      <Badge variant="outline">
                        {t("curric.minStanding", { count: g.minStandingTerm })}
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <div className="flex gap-1">
                  <ItemDialog groupId={g.id} courseId={courseId} />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={() => removeGroup.mutate(g.id)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {g.items.length === 0 ? (
                  <p className="text-sm text-muted-foreground">{t("curric.noItems")}</p>
                ) : (
                  <ul className="divide-y divide-border text-sm">
                    {g.items.map((i: any) => (
                      <li key={i.id} className="flex items-center justify-between gap-3 py-2">
                        <span>
                          {i.course?.code} — {pick(i.course ?? {})}
                          {i.minGradeLetter ? (
                            <Badge variant="outline" className="ms-2">
                              ≥ {i.minGradeLetter}
                            </Badge>
                          ) : null}
                          {i.isCorequisite ? (
                            <Badge variant="secondary" className="ms-2">
                              {t("curric.corequisite")}
                            </Badge>
                          ) : null}
                        </span>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          onClick={() => removeItem.mutate(i.id)}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function GroupDialog({ courseId }: { courseId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const [logic, setLogic] = useState("all");
  const [minCredits, setMinCredits] = useState("");
  const [minStanding, setMinStanding] = useState("");

  const save = useMutation({
    mutationFn: () =>
      savePrerequisiteGroup({
        data: {
          courseId,
          label: label || null,
          logic: logic as never,
          position: 0,
          minCreditsCompleted: minCredits ? Number(minCredits) : null,
          minStandingTerm: minStanding ? Number(minStanding) : null,
        },
      }),
    onSuccess: () => {
      toast.success(t("common.saved"));
      setOpen(false);
      setLabel("");
      qc.invalidateQueries({ queryKey: ["course-prereqs", courseId] });
    },
    onError: (e: Error) => showError(t, e),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="me-2 h-4 w-4" />
          {t("curric.addGroup")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("curric.addGroup")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("curric.groupLabel")}</Label>
            <Input value={label} onChange={(e) => setLabel(e.target.value)} />
          </div>
          <div>
            <Label>{t("curric.logicLabel")}</Label>
            <Select value={logic} onValueChange={setLogic}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t("curric.logic.all")}</SelectItem>
                <SelectItem value="any">{t("curric.logic.any")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>{t("curric.minCreditsLabel")}</Label>
              <Input
                type="number"
                min={0}
                value={minCredits}
                onChange={(e) => setMinCredits(e.target.value)}
              />
            </div>
            <div>
              <Label>{t("curric.minStandingLabel")}</Label>
              <Input
                type="number"
                min={1}
                value={minStanding}
                onChange={(e) => setMinStanding(e.target.value)}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ItemDialog({ groupId, courseId }: { groupId: string; courseId: string }) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const qc = useQueryClient();
  const { data: courses = [] } = useCourses();
  const [open, setOpen] = useState(false);
  const [prereqCourseId, setPrereqCourseId] = useState("");
  const [minGrade, setMinGrade] = useState("");
  const [isCoreq, setIsCoreq] = useState(false);

  const save = useMutation({
    mutationFn: () =>
      addPrerequisiteItem({
        data: {
          groupId,
          prerequisiteCourseId: prereqCourseId,
          minGradeLetter: minGrade || null,
          isCorequisite: isCoreq,
        },
      }),
    onSuccess: () => {
      toast.success(t("common.saved"));
      setOpen(false);
      setPrereqCourseId("");
      qc.invalidateQueries({ queryKey: ["course-prereqs", courseId] });
    },
    onError: (e: Error) => showError(t, e),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Plus className="me-1 h-4 w-4" />
          {t("curric.addCourse")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("curric.addCourse")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label>{t("sis.course")}</Label>
            <Select value={prereqCourseId} onValueChange={setPrereqCourseId}>
              <SelectTrigger>
                <SelectValue placeholder={t("lms.selectCourse")} />
              </SelectTrigger>
              <SelectContent>
                {courses
                  .filter((c: any) => c.id !== courseId)
                  .map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.code} — {pick(c)}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>{t("curric.minGrade")}</Label>
            <Select value={minGrade} onValueChange={setMinGrade}>
              <SelectTrigger>
                <SelectValue placeholder={t("curric.anyPass")} />
              </SelectTrigger>
              <SelectContent>
                {Object.keys(GRADE_POINTS).map((letter) => (
                  <SelectItem key={letter} value={letter}>
                    {letter}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox checked={isCoreq} onCheckedChange={(v) => setIsCoreq(v === true)} />
            {t("curric.corequisiteHelp")}
          </label>
        </div>
        <DialogFooter>
          <Button onClick={() => save.mutate()} disabled={!prereqCourseId || save.isPending}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------ degree audit ----------------------------- */

function StaffAuditPanel() {
  const { t } = useTranslation();
  const [studentNumber, setStudentNumber] = useState("");
  const [studentId, setStudentId] = useState<string | null>(null);

  const lookup = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id")
        .eq("student_number", studentNumber.trim())
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("not_found");
      return data.id as string;
    },
    onSuccess: (id) => setStudentId(id),
    onError: () => toast.error(t("curric.studentNotFound")),
  });

  return (
    <div className="space-y-4">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (studentNumber.trim()) lookup.mutate();
        }}
      >
        <div className="w-full max-w-xs">
          <Label>{t("sis.studentNumber")}</Label>
          <Input value={studentNumber} onChange={(e) => setStudentNumber(e.target.value)} />
        </div>
        <Button type="submit" disabled={lookup.isPending}>
          {t("sis.search")}
        </Button>
      </form>

      {studentId ? (
        <DegreeAuditView studentId={studentId} />
      ) : (
        <EmptyState title={t("curric.pickStudent")} description={t("curric.pickStudentBody")} />
      )}
    </div>
  );
}

export function DegreeAuditView({ studentId }: { studentId?: string } = {}) {
  const { t } = useTranslation();
  const pick = useLocaleName();

  const { data, isLoading, error } = useQuery({
    queryKey: ["degree-audit", studentId ?? "me"],
    queryFn: () => getDegreeAudit({ data: { studentId: studentId ?? null } }) as Promise<any>,
    retry: false,
  });

  if (isLoading) return <ListSkeleton rows={6} columns={4} />;
  if (error) return <EmptyState title={t("documents.noStudentRecord")} description="" />;

  const audit = data?.audit;
  const categories: CategorySummary[] = audit?.categories ?? [];

  if (!data?.student?.program_id)
    return <EmptyState title={t("curric.noProgram")} description={t("curric.noProgramBody")} />;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {data.student.programs?.code} — {pick(data.student.programs ?? {})}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label={t("curric.creditsEarned")} value={audit.creditsEarned} />
            <Stat label={t("curric.creditsInProgress")} value={audit.creditsInProgress} />
            <Stat label={t("curric.creditsRemaining")} value={audit.creditsRemaining} />
            <Stat label={t("curric.creditsRequired")} value={audit.creditsRequired} />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{t("curric.progress")}</span>
              <span className="font-semibold tabular-nums">{audit.percent.toFixed(1)}%</span>
            </div>
            <Progress value={audit.percent} />
          </div>
        </CardContent>
      </Card>

      {categories.length === 0 ? (
        <EmptyState title={t("curric.noRequirements")} description={t("curric.noRequirementsBody")} />
      ) : (
        categories.map((cat) => (
          <Card key={cat.category}>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">
                {t(`curric.categories.${cat.category}`)}
              </CardTitle>
              <Badge variant="secondary">
                {cat.creditsEarned}/{cat.creditsRequired}
              </Badge>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("sis.course")}</TableHead>
                    <TableHead>{t("curric.status")}</TableHead>
                    <TableHead>{t("documents.grade")}</TableHead>
                    <TableHead>{t("documents.credits")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cat.rows.map((row) => (
                    <TableRow key={row.requirement.id}>
                      <TableCell>
                        {row.requirement.course?.code} — {pick(row.requirement.course ?? {})}
                      </TableCell>
                      <TableCell>
                        <StatusChip status={row.status} />
                      </TableCell>
                      <TableCell>
                        {row.gradeCode ?? row.gradeLetter ?? "—"}
                      </TableCell>
                      <TableCell>
                        {row.creditsEarned}/{row.creditsRequired}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function StatusChip({ status }: { status: AuditRowStatus }) {
  const { t } = useTranslation();
  const map = {
    completed: { icon: CheckCircle2, variant: "default" as const },
    in_progress: { icon: Clock, variant: "secondary" as const },
    failed: { icon: AlertTriangle, variant: "destructive" as const },
    remaining: { icon: Circle, variant: "outline" as const },
  };
  const { icon: Icon, variant } = map[status];
  return (
    <Badge variant={variant} className="gap-1">
      <Icon className="h-3 w-3" />
      {t(`curric.statuses.${status}`)}
    </Badge>
  );
}
