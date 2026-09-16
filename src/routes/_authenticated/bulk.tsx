import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, FileUp, Upload, XCircle } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import {
  checkRow,
  IMPORT_HEADERS,
  IMPORT_SCHEMAS,
  importTemplate,
  missingHeaders,
  rowsFromCsv,
  toCsv,
  type ImportEntity,
  type RowCheck,
} from "@/lib/bulk";
import { downloadCsv } from "@/lib/fees-csv";
import {
  bulkCourseGradebook,
  bulkCourseRoster,
  bulkExportTargets,
  bulkImportApplications,
  bulkImportCourses,
  bulkImportEnrollments,
  bulkImportStudents,
} from "@/lib/bulk.functions";
import type { BulkCommitSummary } from "@/lib/bulk";

export const Route = createFileRoute("/_authenticated/bulk")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Bulk Import & Export | Passion International University" },
      {
        name: "description",
        content:
          "Staff bulk tools: CSV import of students, courses and enrollments with row-level validation, plus roster and gradebook CSV exports with an audit trail.",
      },
      { property: "og:title", content: "Bulk Import & Export | Passion International University" },
      {
        property: "og:description",
        content: "Validate, preview and commit bulk CSV imports; export rosters and gradebooks.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: BulkToolsPage,
});

const STAFF = ["staff", "registrar", "super_admin", "dean", "department_head"] as const;
const PREVIEW_LIMIT = 100;

type ParsedFile = {
  fileName: string;
  headers: string[];
  records: Record<string, string>[];
  malformed: { line: number; cells: number }[];
  missing: string[];
};

function BulkToolsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const isStaff = hasAnyRole([...STAFF]);
  const canExport = isStaff || hasAnyRole(["teacher", "trainer"]);

  if (!isStaff && !canExport) {
    return (
      <div className="p-6">
        <EmptyState title={t("bulk.forbidden")} />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 sm:p-6 min-w-0">
      <PageHeader title={t("bulk.title")} description={t("bulk.subtitle")} />
      <Tabs defaultValue={isStaff ? "import" : "export"}>
        <TabsList>
          {isStaff && <TabsTrigger value="import">{t("bulk.importTab")}</TabsTrigger>}
          <TabsTrigger value="export">{t("bulk.exportTab")}</TabsTrigger>
        </TabsList>
        {isStaff && (
          <TabsContent value="import">
            <ImportPanel />
          </TabsContent>
        )}
        <TabsContent value="export">
          <ExportPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Import
 * ------------------------------------------------------------------ */

const COMMITTERS = {
  students: bulkImportStudents,
  courses: bulkImportCourses,
  enrollments: bulkImportEnrollments,
  applications: bulkImportApplications,
} as const;

function ImportPanel() {
  const { t } = useTranslation();
  const [entity, setEntity] = useState<ImportEntity>("students");
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [summary, setSummary] = useState<BulkCommitSummary | null>(null);

  const checks: RowCheck<unknown>[] = useMemo(() => {
    if (!parsed) return [];
    const schema = IMPORT_SCHEMAS[entity];
    return parsed.records.map((record) => checkRow(schema as never, record));
  }, [parsed, entity]);

  const validCount = checks.filter((c) => c.ok).length;

  const commit = useMutation({
    mutationFn: async () => {
      if (!parsed) throw new Error("no_file");
      return (await COMMITTERS[entity]({
        data: { rows: parsed.records },
      })) as BulkCommitSummary;
    },
    onSuccess: (result) => {
      setSummary(result);
      if (result.failed === 0) toast.success(t("bulk.allImported", { count: result.succeeded }));
      else toast.warning(t("bulk.someFailed", { count: result.failed }));
    },
    onError: () => toast.error(t("errors.generic")),
  });

  const onEntityChange = (value: ImportEntity) => {
    setEntity(value);
    setParsed(null);
    setSummary(null);
  };

  const onFile = async (file: File | null) => {
    setSummary(null);
    if (!file) {
      setParsed(null);
      return;
    }
    try {
      const result = rowsFromCsv(await file.text());
      setParsed({
        fileName: file.name,
        headers: result.headers,
        records: result.records.slice(0, 500),
        malformed: result.malformed,
        missing: missingHeaders(entity, result.headers),
      });
    } catch {
      setParsed(null);
      toast.error(t("bulk.emptyFile"));
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="flex flex-wrap items-end gap-4 p-4">
          <div className="space-y-2 min-w-48">
            <Label>{t("bulk.entity")}</Label>
            <Select value={entity} onValueChange={(v) => onEntityChange(v as ImportEntity)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="students">{t("bulk.students")}</SelectItem>
                <SelectItem value="courses">{t("bulk.courses")}</SelectItem>
                <SelectItem value="enrollments">{t("bulk.enrollments")}</SelectItem>
                <SelectItem value="applications">{t("bulk.applications")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            onClick={() => downloadCsv(importTemplate(entity), `${entity}-template.csv`)}
          >
            <Download className="h-4 w-4" />
            {t("bulk.downloadTemplate")}
          </Button>
          <div className="space-y-2">
            <Label htmlFor="bulk-file">{t("bulk.chooseFile")}</Label>
            <input
              id="bulk-file"
              type="file"
              accept=".csv,text/csv"
              className="block text-sm file:me-3 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-1.5 file:text-sm hover:file:bg-accent"
              onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
            />
          </div>
        </CardContent>
      </Card>

      {entity === "students" && (
        <p className="text-sm text-muted-foreground">{t("bulk.studentNote")}</p>
      )}

      {parsed && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0">
            <CardTitle className="text-base">
              {t("bulk.preview")} — {parsed.fileName}
            </CardTitle>
            <div className="flex items-center gap-2">
              <Badge variant="default">{t("bulk.valid", { count: validCount })}</Badge>
              <Badge variant="destructive">
                {t("bulk.invalid", { count: checks.length - validCount })}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {parsed.missing.length > 0 && (
              <p className="text-sm text-destructive">
                {t("bulk.missingHeaders", { list: parsed.missing.join(", ") })}
              </p>
            )}
            {parsed.malformed.length > 0 && (
              <p className="text-sm text-muted-foreground">
                {t("bulk.malformed", { count: parsed.malformed.length })}
              </p>
            )}
            <div className="overflow-x-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">{t("bulk.row")}</TableHead>
                    {IMPORT_HEADERS[entity].slice(0, 4).map((h) => (
                      <TableHead key={h}>{h}</TableHead>
                    ))}
                    <TableHead>{t("bulk.status")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsed.records.slice(0, PREVIEW_LIMIT).map((record, i) => {
                    const check = checks[i];
                    return (
                      <TableRow key={i}>
                        <TableCell className="tabular-nums">{i + 1}</TableCell>
                        {IMPORT_HEADERS[entity].slice(0, 4).map((h) => (
                          <TableCell key={h} className="max-w-48 truncate">
                            {record[h] ?? ""}
                          </TableCell>
                        ))}
                        <TableCell>
                          {check?.ok ? (
                            <span className="inline-flex items-center gap-1 text-primary">
                              <CheckCircle2 className="h-4 w-4" />
                              {t("bulk.rowValid")}
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-destructive"
                              title={check?.ok === false ? check.errors.join("; ") : undefined}
                            >
                              <XCircle className="h-4 w-4" />
                              {check?.ok === false
                                ? check.errors.slice(0, 2).join("; ")
                                : t("bulk.rowInvalid")}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <Button
              disabled={parsed.missing.length > 0 || validCount === 0 || commit.isPending}
              onClick={() => commit.mutate()}
            >
              <Upload className="h-4 w-4" />
              {commit.isPending
                ? t("bulk.committing")
                : t("bulk.commit", { count: validCount })}
            </Button>
          </CardContent>
        </Card>
      )}

      {summary && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">{t("bulk.resultTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex gap-2">
              <Badge variant="default">{t("bulk.succeeded", { count: summary.succeeded })}</Badge>
              <Badge variant={summary.failed > 0 ? "destructive" : "secondary"}>
                {t("bulk.failed", { count: summary.failed })}
              </Badge>
            </div>
            {summary.results.some((r) => !r.ok) && (
              <div className="overflow-x-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-16">{t("bulk.row")}</TableHead>
                      <TableHead>{t("bulk.error")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {summary.results
                      .filter((r) => !r.ok)
                      .map((r) => (
                        <TableRow key={r.row}>
                          <TableCell className="tabular-nums">{r.row}</TableCell>
                          <TableCell className="text-destructive">{r.error}</TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Export
 * ------------------------------------------------------------------ */

function ExportPanel() {
  const { t, i18n } = useTranslation();
  const [courseId, setCourseId] = useState("");
  const [termId, setTermId] = useState("");

  const targets = useQuery({
    queryKey: ["bulk-export-targets"],
    queryFn: () => bulkExportTargets() as Promise<{
      terms: { id: string; name_en: string; name_ar: string }[];
      courses: { id: string; code: string; title_en: string; title_ar: string }[];
    }>,
  });

  const exporter = useMutation({
    mutationFn: async (kind: "roster" | "gradebook") => {
      if (kind === "roster") {
        const rows = (await bulkCourseRoster({ data: { courseId, termId } })) as Array<{
          studentNumber: string;
          fullNameEn: string;
          fullNameAr: string;
        }>;
        return {
          filename: `roster-${courseId}.csv`,
          csv: toCsv(
            ["student_number", "full_name_en", "full_name_ar"],
            rows.map((r) => [r.studentNumber, r.fullNameEn, r.fullNameAr]),
          ),
        };
      }
      const rows = (await bulkCourseGradebook({ data: { courseId, termId } })) as Array<{
        student_number: string;
        full_name_en: string;
        full_name_ar: string;
        grade: number | null;
        grade_letter: string | null;
        grade_code: string | null;
        computed_total: number | null;
        final_released: boolean;
      }>;
      return {
        filename: `gradebook-${courseId}.csv`,
        csv: toCsv(
          [
            "student_number",
            "full_name_en",
            "full_name_ar",
            "grade",
            "grade_letter",
            "grade_code",
            "computed_total",
            "final_released",
          ],
          rows.map((r) => [
            r.student_number,
            r.full_name_en,
            r.full_name_ar,
            r.grade,
            r.grade_letter,
            r.grade_code,
            r.computed_total,
            r.final_released ? "yes" : "no",
          ]),
        ),
      };
    },
    onSuccess: ({ filename, csv }) => {
      downloadCsv(csv, filename);
      toast.success(t("bulk.exportReady"));
    },
    onError: () => toast.error(t("errors.generic")),
  });

  const terms = targets.data?.terms ?? [];
  const courses = targets.data?.courses ?? [];
  const ready = courseId !== "" && termId !== "" && !exporter.isPending;

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-4 p-4">
        <div className="space-y-2 min-w-56">
          <Label>{t("bulk.exportCourse")}</Label>
          <Select value={courseId} onValueChange={setCourseId}>
            <SelectTrigger>
              <SelectValue placeholder={t("bulk.exportCourse")} />
            </SelectTrigger>
            <SelectContent>
              {courses.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.code} — {i18n.language.startsWith("ar") ? c.title_ar : c.title_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2 min-w-48">
          <Label>{t("bulk.exportTerm")}</Label>
          <Select value={termId} onValueChange={setTermId}>
            <SelectTrigger>
              <SelectValue placeholder={t("bulk.exportTerm")} />
            </SelectTrigger>
            <SelectContent>
              {terms.map((term) => (
                <SelectItem key={term.id} value={term.id}>
                  {i18n.language.startsWith("ar") ? term.name_ar : term.name_en}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <Button variant="outline" disabled={!ready} onClick={() => exporter.mutate("roster")}>
          <FileUp className="h-4 w-4" />
          {t("bulk.roster")}
        </Button>
        <Button variant="outline" disabled={!ready} onClick={() => exporter.mutate("gradebook")}>
          <FileUp className="h-4 w-4" />
          {t("bulk.gradebook")}
        </Button>
        {targets.data && courses.length === 0 && (
          <p className="text-sm text-muted-foreground">{t("bulk.noTargets")}</p>
        )}
      </CardContent>
    </Card>
  );
}
