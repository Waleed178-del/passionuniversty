import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { IdCard, Printer } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  bulkStudentIdCardsPdf,
  issueStudentIdCard,
  listIdCardPrintJobs,
  listStudentIdCards,
  revokeStudentIdCard,
  studentIdCardPdf,
} from "@/lib/id-cards.functions";
import { BULK_CARD_LIMIT } from "@/lib/id-cards.schemas";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { downloadBase64 } from "@/lib/download";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Pagination } from "@/components/common/Pagination";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { PdfDownloadButton } from "@/components/common/PdfDownloadButton";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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

const TITLE = "ID cards — University Hub";
const DESCRIPTION = "Issue, revoke and bulk-print official student ID cards.";

export const Route = createFileRoute("/_authenticated/id-cards")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: IdCardsAdminPage,
});

function IdCardsAdminPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { page, limit, setPage, setLimit } = usePagination(20);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 300);
  const [includeRevoked, setIncludeRevoked] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const cardsQuery = useQuery({
    queryKey: ["id-cards", debounced, includeRevoked, page, limit],
    queryFn: () =>
      listStudentIdCards({
        data: {
          search: debounced || undefined,
          includeRevoked,
          page,
          pageSize: limit,
        },
      }),
    placeholderData: keepPreviousData,
  });

  const jobsQuery = useQuery({
    queryKey: ["id-card-print-jobs"],
    queryFn: () => listIdCardPrintJobs(),
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["id-cards"] });
    queryClient.invalidateQueries({ queryKey: ["id-card-print-jobs"] });
  };

  const issueMutation = useMutation({
    mutationFn: issueStudentIdCard,
    onSuccess: () => {
      toast.success(t("idCards.issued"));
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const revokeMutation = useMutation({
    mutationFn: revokeStudentIdCard,
    onSuccess: () => {
      toast.success(t("idCards.revoked"));
      invalidate();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const rows = cardsQuery.data?.rows ?? [];
  const meta = paginationMeta(page, limit, cardsQuery.data?.total ?? 0);

  const toggle = (id: string) =>
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const runBulk = async () => {
    setBulkBusy(true);
    try {
      const result = await bulkStudentIdCardsPdf({
        data: { cardIds: selected.slice(0, BULK_CARD_LIMIT), idempotencyKey: crypto.randomUUID() },
      });
      downloadBase64(result.base64, result.filename);
      toast.success(t("idCards.bulkDone", { count: result.count }));
      setSelected([]);
      invalidate();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("common.error"));
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("idCards.title")}
        description={t("idCards.subtitle")}
        actions={<IssueDialog onIssue={(data) => issueMutation.mutate({ data })} />}
      />

      <div className="flex flex-wrap items-center gap-3">
        <Input
          value={search}
          placeholder={t("idCards.searchPlaceholder")}
          className="max-w-xs"
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={includeRevoked}
            onCheckedChange={(value) => {
              setIncludeRevoked(value === true);
              setPage(1);
            }}
          />
          {t("idCards.includeRevoked")}
        </label>
        <Button
          variant="outline"
          disabled={selected.length === 0 || bulkBusy}
          onClick={runBulk}
        >
          <Printer className="me-2 h-4 w-4" />
          {t("idCards.bulkPrint", { count: selected.length })}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("idCards.issuedCards")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {cardsQuery.isLoading ? (
            <div className="p-4">
              <ListSkeleton rows={5} />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4">
              <EmptyState title={t("idCards.emptyTitle")} description={t("idCards.emptyBody")} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10" />
                  <TableHead>{t("idCards.student")}</TableHead>
                  <TableHead>{t("idCard.studentNumber")}</TableHead>
                  <TableHead>{t("idCard.cardNumber")}</TableHead>
                  <TableHead>{t("idCard.expires")}</TableHead>
                  <TableHead className="text-end">{t("common.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((card) => (
                  <TableRow key={card.id}>
                    <TableCell>
                      <Checkbox
                        checked={selected.includes(card.id)}
                        onCheckedChange={() => toggle(card.id)}
                      />
                    </TableCell>
                    <TableCell>{card.full_name_en ?? card.full_name_ar ?? "—"}</TableCell>
                    <TableCell>{card.student_number}</TableCell>
                    <TableCell className="font-mono text-xs">{card.card_number}</TableCell>
                    <TableCell>
                      {card.expires_at ? new Date(card.expires_at).toLocaleDateString() : "—"}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-2">
                        {card.revoked_at ? (
                          <Badge variant="secondary">{t("idCards.revokedBadge")}</Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => revokeMutation.mutate({ data: { cardId: card.id } })}
                          >
                            {t("idCards.revoke")}
                          </Button>
                        )}
                        <PdfDownloadButton
                          label={t("idCards.pdf")}
                          fetchPdf={() => studentIdCardPdf({ data: { cardId: card.id } })}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Pagination meta={meta} onPageChange={setPage} onLimitChange={setLimit} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("idCards.printJobs")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          {(jobsQuery.data ?? []).length === 0 ? (
            <p className="text-muted-foreground">{t("idCards.noJobs")}</p>
          ) : (
            (jobsQuery.data ?? []).map((job) => (
              <div
                key={job.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2 last:border-0"
              >
                <span>{new Date(job.created_at).toLocaleString()}</span>
                <span className="text-muted-foreground">
                  {job.processed_items}/{job.total_items}
                </span>
                <Badge variant={job.status === "done" ? "secondary" : "outline"}>
                  {job.status}
                </Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function IssueDialog({
  onIssue,
}: {
  onIssue: (data: { studentId: string; validMonths: number }) => void;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [studentId, setStudentId] = useState("");
  const [validMonths, setValidMonths] = useState("48");

  const studentsQuery = useQuery({
    queryKey: ["id-cards-students"],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("students")
        .select("id,student_number,user_id")
        .order("student_number")
        .limit(500);
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <IdCard className="me-2 h-4 w-4" />
          {t("idCards.issue")}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("idCards.issue")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>{t("idCards.student")}</Label>
            <Select value={studentId} onValueChange={setStudentId}>
              <SelectTrigger>
                <SelectValue placeholder={t("idCards.selectStudent")} />
              </SelectTrigger>
              <SelectContent>
                {(studentsQuery.data ?? []).map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.student_number}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="valid-months">{t("idCards.validMonths")}</Label>
            <Input
              id="valid-months"
              type="number"
              min={1}
              max={96}
              value={validMonths}
              onChange={(event) => setValidMonths(event.target.value)}
            />
          </div>
          <p className="text-xs text-muted-foreground">{t("idCards.reissueHint")}</p>
        </div>
        <DialogFooter>
          <Button
            disabled={!studentId}
            onClick={() => {
              onIssue({ studentId, validMonths: Number(validMonths) || 48 });
              setStudentId("");
              setOpen(false);
            }}
          >
            {t("idCards.issue")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
