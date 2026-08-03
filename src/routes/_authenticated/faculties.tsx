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

export const Route = createFileRoute("/_authenticated/faculties")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: FacultiesPage,
});

type Faculty = { id: string; name_ar: string; name_en: string; code: string | null };

function FacultiesPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const canManage = hasAnyRole(["super_admin", "staff"]);
  const qc = useQueryClient();
  const pick = useLocaleName();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Faculty | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ["faculties"],
    queryFn: async () => {
      const { data, error } = await supabase.from("faculties").select("*").order("name_en");
      if (error) throw error;
      return data as Faculty[];
    },
  });

  const upsert = useMutation({
    mutationFn: async (row: Partial<Faculty>) => {
      if (editing) {
        const { error } = await db("faculties").update(row).eq("id", editing.id);
        if (error) throw error;
      } else {
        const { error } = await db("faculties").insert(row as { name_ar: string; name_en: string });
        if (error) throw error;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["faculties"] });
      setOpen(false);
      setEditing(null);
      toast.success(t("common.save"));
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await db("faculties").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["faculties"] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <>
      <PageHeader
        title={t("nav.faculties")}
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
              <FacultyDialog
                editing={editing}
                onSubmit={(row) => upsert.mutate(row)}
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
              <TableHead>{t("sis.faculty")}</TableHead>
              {canManage && <TableHead className="w-24">{t("sis.actions")}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={3}>{t("common.loading")}</TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow>
                <TableCell colSpan={3} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              data.map((f) => (
                <TableRow key={f.id}>
                  <TableCell className="font-mono text-sm">{f.code ?? "—"}</TableCell>
                  <TableCell>{pick(f)}</TableCell>
                  {canManage && (
                    <TableCell>
                      <div className="flex gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            setEditing(f);
                            setOpen(true);
                          }}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={() => {
                            if (confirm(t("sis.confirmDelete"))) del.mutate(f.id);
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

function FacultyDialog({
  editing,
  onSubmit,
  pending,
}: {
  editing: Faculty | null;
  onSubmit: (r: Partial<Faculty>) => void;
  pending: boolean;
}) {
  const { t } = useTranslation();
  const [nameAr, setNameAr] = useState(editing?.name_ar ?? "");
  const [nameEn, setNameEn] = useState(editing?.name_en ?? "");
  const [code, setCode] = useState(editing?.code ?? "");
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {editing ? t("sis.edit") : t("sis.add")} — {t("sis.faculty")}
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>{t("sis.nameAr")}</Label>
          <Input value={nameAr} onChange={(e) => setNameAr(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.nameEn")}</Label>
          <Input value={nameEn} onChange={(e) => setNameEn(e.target.value)} />
        </div>
        <div>
          <Label>{t("sis.code")}</Label>
          <Input value={code} onChange={(e) => setCode(e.target.value)} />
        </div>
      </div>
      <DialogFooter>
        <Button
          disabled={pending || !nameAr || !nameEn}
          onClick={() => onSubmit({ name_ar: nameAr, name_en: nameEn, code: code || null })}
        >
          {t("common.save")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
