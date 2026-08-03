import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useLocaleName } from "@/lib/sis";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";

export const Route = createFileRoute("/_authenticated/courses/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CoursesPage,
});

type Course = {
  id: string;
  program_id: string;
  code: string;
  title_ar: string;
  title_en: string;
  credits: number;
};
type Program = { id: string; name_ar: string; name_en: string };

function CoursesPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["super_admin", "staff"]);
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Course | null>(null);
  const [filterProgram, setFilterProgram] = useState<string>("all");

  const { data: programs = [] } = useQuery({
    queryKey: ["programs-lite"],
    queryFn: async () =>
      (await supabase.from("programs").select("id,name_ar,name_en").order("name_en"))
        .data as Program[],
  });

  const { data = [], isLoading } = useQuery({
    queryKey: ["courses", filterProgram],
    queryFn: async () => {
      let q = supabase.from("courses").select("*").order("code");
      if (filterProgram !== "all") q = q.eq("program_id", filterProgram);
      const { data, error } = await q;
      if (error) throw error;
      return data as Course[];
    },
  });

  const progMap = new Map(programs.map((p) => [p.id, p]));

  const upsert = useMutation({
    mutationFn: async (row: Partial<Course>) => {
      if (editing) {
        const { error } = await db("courses").update(row).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await db("courses").insert(
          row as {
            code: string;
            title_ar: string;
            title_en: string;
            program_id: string;
            credits: number;
          },
        );
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["courses"] });
      setOpen(false);
      setEditing(null);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("courses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title={t("nav.courses")}
        actions={
          <div className="flex items-center gap-2">
            <Select value={filterProgram} onValueChange={setFilterProgram}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t("sis.program")} — {t("common.language")}
                </SelectItem>
                {programs.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {pick(p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {canManage && (
              <Dialog
                open={open}
                onOpenChange={(v) => {
                  setOpen(v);
                  if (!v) setEditing(null);
                }}
              >
                <DialogTrigger asChild>
                  <Button size="sm">
                    <Plus className="h-4 w-4 me-1" />
                    {t("sis.add")}
                  </Button>
                </DialogTrigger>
                <CourseDialog
                  editing={editing}
                  programs={programs}
                  onSubmit={(r) => upsert.mutate(r)}
                  pending={upsert.isPending}
                />
              </Dialog>
            )}
          </div>
        }
      />
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.code")}</TableHead>
              <TableHead>{t("sis.course")}</TableHead>
              <TableHead>{t("sis.program")}</TableHead>
              <TableHead>{t("sis.credits")}</TableHead>
              {canManage && <TableHead className="w-24">{t("sis.actions")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5}>{t("common.loading")}</TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-sm">
                    <Link
                      to="/courses/$courseId"
                      params={{ courseId: c.id }}
                      className="text-primary underline-offset-2 hover:underline"
                    >
                      {c.code}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/courses/$courseId"
                      params={{ courseId: c.id }}
                      className="hover:underline"
                    >
                      {pick(c)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {progMap.get(c.program_id) ? pick(progMap.get(c.program_id)!) : "—"}
                  </TableCell>
                  <TableCell>{c.credits}</TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setEditing(c);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            if (confirm(t("sis.confirmDelete"))) del.mutate(c.id);
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

function CourseDialog({
  editing,
  programs,
  onSubmit,
  pending,
}: {
  editing: Course | null;
  programs: Program[];
  onSubmit: (r: Partial<Course>) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const [code, setCode] = useState(editing?.code ?? "");
  const [titleAr, setTitleAr] = useState(editing?.title_ar ?? "");
  const [titleEn, setTitleEn] = useState(editing?.title_en ?? "");
  const [credits, setCredits] = useState(String(editing?.credits ?? 3));
  const [programId, setProgramId] = useState(editing?.program_id ?? "");
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {editing ? t("sis.edit") : t("sis.add")} — {t("sis.course")}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>{t("sis.program")}</Label>
          <Select value={programId} onValueChange={setProgramId}>
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {programs.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {pick(p)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("sis.code")}</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div>
            <Label>{t("sis.credits")}</Label>
            <Input
              type="number"
              min={0}
              max={12}
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
            />
          </div>
        </div>
        <div>
          <Label>{t("sis.titleAr")}</Label>
          <Input value={titleAr} onChange={(e) => setTitleAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.titleEn")}</Label>
          <Input value={titleEn} onChange={(e) => setTitleEn(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !titleAr || !titleEn || !code || !programId}
          onClick={() =>
            onSubmit({
              code,
              title_ar: titleAr,
              title_en: titleEn,
              program_id: programId,
              credits: Number(credits),
            })
          }
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
