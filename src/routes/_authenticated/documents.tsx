import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { db } from "@/lib/db";
import { useAuth } from "@/contexts/AuthContext";
import { useStudentId } from "@/lib/lms";
import { generateTranscript } from "@/lib/admin.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState, NoStudentRecordState } from "@/components/common/EmptyState";
import { FileUpload, FileLink } from "@/components/common/FileUpload";
import { DOCS_BUCKET, deleteStoredFile } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { FileText, Plus, Printer, Trash2 } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { PdfDownloadButton } from "@/components/common/PdfDownloadButton";
import { transcriptPdfDocument } from "@/lib/pdf-docs.functions";

export const Route = createFileRoute("/_authenticated/documents")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: DocumentsPage,
});

type Snapshot = {
  student_number: string;
  full_name_ar: string | null;
  full_name_en: string | null;
  program_ar: string | null;
  program_en: string | null;
  total_credits: number;
  gpa: number;
  courses: Array<{
    code: string;
    title_ar: string;
    title_en: string;
    credits: number;
    grade: number | null;
    grade_letter: string | null;
    term_ar: string;
    term_en: string;
  }>;
};

function DocumentsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const isStaff = hasAnyRole(["staff", "super_admin"]);
  const { data: myStudentId } = useStudentId();
  const [selected, setSelected] = useState<string | null>(null);

  const studentId = isStaff ? selected : (myStudentId ?? null);

  return (
    <>
      <PageHeader title={t("nav.documents")} description={t("documents.subtitle")} />
      {isStaff && <StudentPicker value={selected} onChange={setSelected} />}
      {!studentId ? (
        isStaff ? (
          <EmptyState title={t("documents.pickStudent")} description="" />
        ) : (
          <NoStudentRecordState />
        )
      ) : (
        <Tabs defaultValue="transcripts" className="mt-4">
          <TabsList>
            <TabsTrigger value="transcripts">{t("documents.transcripts")}</TabsTrigger>
            <TabsTrigger value="files">{t("documents.personal")}</TabsTrigger>
          </TabsList>
          <TabsContent value="transcripts" className="mt-4">
            <Transcripts studentId={studentId} />
          </TabsContent>
          <TabsContent value="files" className="mt-4">
            <PersonalDocs studentId={studentId} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
}

function StudentPicker({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["doc-students", search],
    queryFn: async () => {
      let q = supabase
        .from("students")
        .select("id, student_number")
        .order("student_number")
        .limit(20);
      if (search) q = q.ilike("student_number", `%${search}%`);
      const { data, error } = await q;
      if (error) throw error;
      return data;
    },
  });
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <Input
        className="w-56"
        placeholder={t("sis.search")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {data.map((s) => (
        <Button
          key={s.id}
          size="sm"
          variant={value === s.id ? "default" : "outline"}
          onClick={() => onChange(s.id)}
        >
          {s.student_number}
        </Button>
      ))}
    </div>
  );
}

function Transcripts({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const isAr = i18n.language.startsWith("ar");
  const qc = useQueryClient();
  const generate = useServerFn(generateTranscript);

  const { data = [] } = useQuery({
    queryKey: ["transcripts", studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("transcripts")
        .select("*")
        .eq("student_id", studentId)
        .order("generated_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

  const create = useMutation({
    mutationFn: () => generate({ data: { studentId } }),
    onSuccess: () => {
      toast.success(t("documents.generated"));
      qc.invalidateQueries({ queryKey: ["transcripts", studentId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <Button onClick={() => create.mutate()} disabled={create.isPending}>
        <FileText className="me-2 h-4 w-4" />
        {t("documents.generate")}
      </Button>
      {data.length === 0 ? (
        <EmptyState title={t("documents.noTranscripts")} description="" />
      ) : (
        data.map((row) => {
          const snap = row.snapshot_json as unknown as Snapshot;
          return (
            <Card key={row.id} className="print:shadow-none">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">
                  {snap.student_number} — {t("documents.gpa")} {snap.gpa} · {snap.total_credits}{" "}
                  {t("documents.credits")}
                </CardTitle>
                <div className="flex items-center gap-2 print:hidden">
                  <span className="text-xs text-muted-foreground">
                    {new Date(row.generated_at).toLocaleString()}
                  </span>
                  <PdfDownloadButton
                    fetchPdf={() =>
                      transcriptPdfDocument({ data: { studentId, transcriptId: row.id } })
                    }
                  />
                  <Button size="sm" variant="outline" onClick={() => window.print()}>
                    <Printer className="me-2 h-4 w-4" />
                    {t("reports.print")}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <table className="w-full text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr className="border-b border-border">
                      <th className="p-2 text-start">{t("sis.course")}</th>
                      <th className="p-2 text-start">{t("sis.term")}</th>
                      <th className="p-2 text-start">{t("documents.credits")}</th>
                      <th className="p-2 text-start">{t("documents.grade")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snap.courses.map((c, i) => (
                      <tr key={i} className="border-b border-border/50">
                        <td className="p-2">
                          {c.code} — {isAr ? c.title_ar : c.title_en}
                        </td>
                        <td className="p-2">{isAr ? c.term_ar : c.term_en}</td>
                        <td className="p-2">{c.credits}</td>
                        <td className="p-2">
                          {c.grade_letter ? (
                            <Badge variant="secondary">{c.grade_letter}</Badge>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          );
        })
      )}
    </div>
  );
}

function PersonalDocs({ studentId }: { studentId: string }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("other");
  const [path, setPath] = useState("");

  const { data = [] } = useQuery({
    queryKey: ["student-documents", studentId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("student_documents")
        .select("*")
        .eq("student_id", studentId)
        .order("created_at", { ascending: false })
        .limit(100);
      if (error) throw error;
      return data;
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      const { error } = await db("student_documents").insert({
        student_id: studentId,
        uploaded_by: user!.id,
        title,
        kind,
        file_path: path,
      });
      // Compensating delete: never leave an uploaded object without a DB row.
      if (error) {
        await deleteStoredFile(path).catch(() => undefined);
        throw error;
      }
    },
    onSuccess: () => {
      setOpen(false);
      setTitle("");
      setPath("");
      setKind("other");
      qc.invalidateQueries({ queryKey: ["student-documents", studentId] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (doc: { id: string; file_path: string | null }) => {
      const { error } = await db("student_documents").delete().eq("id", doc.id);
      if (error) throw error;
      // Row is gone, so drop the object too rather than orphaning it.
      if (doc.file_path) await deleteStoredFile(doc.file_path).catch(() => undefined);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["student-documents", studentId] }),
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button>
            <Plus className="me-2 h-4 w-4" />
            {t("documents.upload")}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("documents.upload")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label>{t("documents.docTitle")}</Label>
              <Input value={title} onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div>
              <Label>{t("documents.kind")}</Label>
              <select
                className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
                value={kind}
                onChange={(e) => setKind(e.target.value)}
              >
                {["id", "certificate", "photo", "other"].map((k) => (
                  <option key={k} value={k}>
                    {t(`documents.kinds.${k}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label>{t("documents.file")}</Label>
              <FileUpload
                bucket={DOCS_BUCKET}
                folder={`${user?.id}/documents`}
                value={path}
                onChange={setPath}
                allowUrl={false}
              />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => add.mutate()} disabled={!title || !path || add.isPending}>
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {data.length === 0 ? (
        <EmptyState title={t("documents.noFiles")} description="" />
      ) : (
        <Card>
          <CardContent className="divide-y divide-border p-0">
            {data.map((d) => (
              <div key={d.id} className="flex items-center gap-3 p-3 text-sm">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <div className="flex-1">
                  <p className="font-medium">{d.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {t(`documents.kinds.${d.kind}`, { defaultValue: d.kind })} ·{" "}
                    {new Date(d.created_at).toLocaleDateString()}
                  </p>
                </div>
                <FileLink value={d.file_path} />
                <Button
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8"
                  onClick={() => remove.mutate({ id: d.id, file_path: d.file_path })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
