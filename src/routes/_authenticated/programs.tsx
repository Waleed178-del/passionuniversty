import { createFileRoute } from "@tanstack/react-router";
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

export const Route = createFileRoute("/_authenticated/programs")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProgramsPage,
});

type Program = {
  id: string;
  faculty_id: string;
  name_ar: string;
  name_en: string;
  code: string | null;
  degree_level: string | null;
};
type Faculty = { id: string; name_ar: string; name_en: string };

function ProgramsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["super_admin", "staff"]);
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Program | null>(null);

  const { data: faculties = [] } = useQuery({
    queryKey: ["faculties"],
    queryFn: async () =>
      (await supabase.from("faculties").select("id,name_ar,name_en").order("name_en"))
        .data as Faculty[],
  });

  const { data = [], isLoading } = useQuery({
    queryKey: ["programs"],
    queryFn: async () => {
      const { data, error } = await supabase.from("programs").select("*").order("name_en");
      if (error) throw error;
      return data as Program[];
    },
  });

  const facMap = new Map(faculties.map((f) => [f.id, f]));

  const upsert = useMutation({
    mutationFn: async (row: Partial<Program>) => {
      if (editing) {
        const { error } = await db("programs").update(row).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await db("programs").insert(
          row as { name_ar: string; name_en: string; faculty_id: string },
        );
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["programs"] });
      setOpen(false);
      setEditing(null);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("programs").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["programs"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title={t("nav.programs")}
        actions={
          canManage ? (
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
              <ProgramDialog
                editing={editing}
                faculties={faculties}
                onSubmit={(r) => upsert.mutate(r)}
                pending={upsert.isPending}
              />
            </Dialog>
          ) : undefined
        }
      />
      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.code")}</TableHead>
              <TableHead>{t("sis.program")}</TableHead>
              <TableHead>{t("sis.faculty")}</TableHead>
              <TableHead>{t("sis.degreeLevel")}</TableHead>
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
              data.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-mono text-sm">{p.code ?? "—"}</TableCell>
                  <TableCell>{pick(p)}</TableCell>
                  <TableCell>
                    {facMap.get(p.faculty_id) ? pick(facMap.get(p.faculty_id)!) : "—"}
                  </TableCell>
                  <TableCell>{p.degree_level ?? "—"}</TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setEditing(p);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            if (confirm(t("sis.confirmDelete"))) del.mutate(p.id);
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

function ProgramDialog({
  editing,
  faculties,
  onSubmit,
  pending,
}: {
  editing: Program | null;
  faculties: Faculty[];
  onSubmit: (r: Partial<Program>) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const pick = useLocaleName();
  const [nameAr, setNameAr] = useState(editing?.name_ar ?? "");
  const [nameEn, setNameEn] = useState(editing?.name_en ?? "");
  const [code, setCode] = useState(editing?.code ?? "");
  const [facultyId, setFacultyId] = useState(editing?.faculty_id ?? "");
  const [level, setLevel] = useState(editing?.degree_level ?? "");
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {editing ? t("sis.edit") : t("sis.add")} — {t("sis.program")}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>{t("sis.faculty")}</Label>
          <Select value={facultyId} onValueChange={setFacultyId}>
            <SelectTrigger>
              <SelectValue placeholder="—" />
            </SelectTrigger>
            <SelectContent>
              {faculties.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {pick(f)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("sis.nameAr")}</Label>
          <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.nameEn")}</Label>
          <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>{t("sis.code")}</Label>
            <Input value={code} onChange={(e) => setCode(e.target.value)} />
          </div>
          <div>
            <Label>{t("sis.degreeLevel")}</Label>
            <Select value={level} onValueChange={setLevel}>
              <SelectTrigger>
                <SelectValue placeholder="—" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="diploma">Diploma</SelectItem>
                <SelectItem value="bachelor">Bachelor</SelectItem>
                <SelectItem value="master">Master</SelectItem>
                <SelectItem value="phd">PhD</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !nameAr || !nameEn || !facultyId}
          onClick={() =>
            onSubmit({
              name_ar: nameAr,
              name_en: nameEn,
              code: code || null,
              faculty_id: facultyId,
              degree_level: level || null,
            })
          }
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
