import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { Pagination } from "@/components/common/Pagination";
import { listFeeExports } from "@/lib/fees-exports.functions";

export const Route = createFileRoute("/_authenticated/fees-exports")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  head: () => ({
    meta: [
      { title: "Fees Export History | Passion International University" },
      {
        name: "description",
        content:
          "Audit trail of every invoice and receipt PDF download, ZIP bundle, CSV export and emailed billing document.",
      },
      { property: "og:title", content: "Fees Export History | Passion International University" },
      {
        property: "og:description",
        content: "Who exported which billing documents, with which filters, and when.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FeesExportHistoryPage,
});

const ACTIONS = ["pdf_download", "zip_download", "csv_export", "email"] as const;

function statusVariant(status: string) {
  if (status === "success") return "default" as const;
  if (status === "partial") return "secondary" as const;
  return "destructive" as const;
}

/** Renders the recorded filter snapshot compactly; empty values are dropped. */
function FilterSummary({ filters }: { filters: Record<string, unknown> | null }) {
  const entries = Object.entries(filters ?? {}).filter(
    ([, v]) => v !== null && v !== undefined && v !== "" && v !== "all",
  );
  if (entries.length === 0) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="text-xs text-muted-foreground">
      {entries.map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}
    </span>
  );
}

function FeesExportHistoryPage() {
  const { t } = useTranslation();
  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();
  const [action, setAction] = useState<"all" | (typeof ACTIONS)[number]>("all");
  const [mine, setMine] = useState(false);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["fee-exports", page, limit, action, mine],
    placeholderData: keepPreviousData,
    queryFn: () => listFeeExports({ data: { action, mine, from, to } }) as Promise<any>,
  });

  const rows: any[] = data?.rows ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("fees.exportHistory")}
        description={t("fees.exportHistoryBody")}
        actions={
          <Button variant="outline" asChild>
            <Link to="/fees">
              <ArrowLeft className="me-2 h-4 w-4" />
              {t("fees.backToFees")}
            </Link>
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-48">
          <Label>{t("fees.exportAction")}</Label>
          <Select
            value={action}
            onValueChange={(v) => {
              setAction(v as typeof action);
              reset();
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("common.all")}</SelectItem>
              {ACTIONS.map((a) => (
                <SelectItem key={a} value={a}>
                  {t(`fees.exportActions.${a}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2 pb-2">
          <Switch
            id="mine"
            checked={mine}
            onCheckedChange={(v) => {
              setMine(v);
              reset();
            }}
          />
          <Label htmlFor="mine">{t("fees.onlyMine")}</Label>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-4">
              <ListSkeleton rows={6} columns={5} />
            </div>
          ) : rows.length === 0 ? (
            <div className="p-4">
              <EmptyState title={t("fees.noExports")} description={t("fees.noExportsBody")} />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("fees.exportWhen")}</TableHead>
                  <TableHead>{t("fees.exportActor")}</TableHead>
                  <TableHead>{t("fees.exportAction")}</TableHead>
                  <TableHead>{t("fees.exportScope")}</TableHead>
                  <TableHead>{t("fees.exportDocuments")}</TableHead>
                  <TableHead>{t("fees.exportFilters")}</TableHead>
                  <TableHead>{t("fees.status")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-sm">
                      {new Date(r.created_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-sm">{r.actor_name ?? "—"}</TableCell>
                    <TableCell>{t(`fees.exportActions.${r.action}`)}</TableCell>
                    <TableCell>{t(`fees.exportScopes.${r.scope}`)}</TableCell>
                    <TableCell className="max-w-xs">
                      <div className="text-sm tabular-nums">
                        {r.succeeded_count}/{r.document_count}
                      </div>
                      {(r.document_numbers ?? []).length > 0 ? (
                        <div className="truncate text-xs text-muted-foreground">
                          {(r.document_numbers as string[]).join(", ")}
                        </div>
                      ) : null}
                      {(r.document_ids ?? []).length > 0 ? (
                        <div className="truncate text-[11px] text-muted-foreground/70">
                          {(r.document_ids as string[]).map((id) => id.slice(0, 8)).join(" ")}
                        </div>
                      ) : null}
                    </TableCell>
                    <TableCell className="max-w-xs">
                      <FilterSummary filters={r.filters} />
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(r.status)}>
                        {t(`fees.exportStatuses.${r.status}`)}
                      </Badge>
                      {r.detail ? (
                        <div className="mt-1 text-xs text-muted-foreground">{r.detail}</div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Pagination
        meta={paginationMeta(page, limit, data?.total ?? 0)}
        isFetching={isFetching}
        onPageChange={setPage}
        onLimitChange={setLimit}
      />
    </div>
  );
}
