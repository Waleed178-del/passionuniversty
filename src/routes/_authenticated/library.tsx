import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { RotateCcw } from "lucide-react";

import { useAuth, type AppRole } from "@/contexts/AuthContext";
import { useFormatDate } from "@/lib/format-date";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { Pagination } from "@/components/common/Pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  cancelReservation,
  deskOverview,
  lendCopy,
  myLibrary,
  renewLoan,
  reserveTitle,
  returnCopy,
  searchCatalogue,
} from "@/lib/library.functions";
import { LIBRARY_STAFF_ROLE_NAMES, isOverdueDate } from "@/lib/library-client";

export const Route = createFileRoute("/_authenticated/library")({
  head: () => ({
    meta: [
      { title: "Library — Passion International University" },
      {
        name: "description",
        content:
          "Search the university library catalogue, reserve titles, and track your loans and due dates.",
      },
      { property: "og:title", content: "Library — Passion International University" },
      {
        property: "og:description",
        content: "Catalogue search, reservations and loan due dates for students and staff.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LibraryPage,
});

function LibraryPage() {
  const { t, i18n } = useTranslation();
  const { hasRole } = useAuth();
  const isLibrarian = LIBRARY_STAFF_ROLE_NAMES.some((r) => hasRole(r as AppRole));
  const ar = i18n.language.startsWith("ar");

  return (
    <div className="space-y-6">
      <PageHeader title={t("library.title")} description={t("library.intro")} />
      <Tabs defaultValue="catalogue">
        <TabsList>
          <TabsTrigger value="catalogue">{t("library.catalogue")}</TabsTrigger>
          <TabsTrigger value="mine">{t("library.mine")}</TabsTrigger>
          {isLibrarian && <TabsTrigger value="desk">{t("library.desk")}</TabsTrigger>}
        </TabsList>
        <TabsContent value="catalogue" className="mt-4">
          <Catalogue ar={ar} />
        </TabsContent>
        <TabsContent value="mine" className="mt-4">
          <MyShelf ar={ar} />
        </TabsContent>
        {isLibrarian && (
          <TabsContent value="desk" className="mt-4">
            <Desk ar={ar} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function titleOf(row: any, ar: boolean) {
  return (ar ? row?.title_ar : row?.title_en) || row?.title_en || row?.title_ar || "";
}

function Catalogue({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 300);
  const { page, limit, setPage, setLimit } = usePagination(20);
  const run = useServerFn(searchCatalogue);
  const reserve = useServerFn(reserveTitle);

  const query = useQuery({
    queryKey: ["library-catalogue", debounced, page, limit],
    queryFn: () => run({ data: { search: debounced || undefined, page, pageSize: limit } }),
    placeholderData: keepPreviousData,
  });

  const reserveMutation = useMutation({
    mutationFn: (titleId: string) => reserve({ data: { titleId } }),
    onSuccess: () => {
      toast.success(t("library.reserved"));
      qc.invalidateQueries({ queryKey: ["library-mine"] });
    },
    onError: () => toast.error(t("library.reserveFailed")),
  });

  const rows = query.data?.rows ?? [];

  return (
    <div className="space-y-4">
      <div className="max-w-md">
        <Label htmlFor="library-search">{t("library.search")}</Label>
        <Input
          id="library-search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder={t("library.searchPlaceholder")}
        />
      </div>
      {query.isLoading ? (
        <ListSkeleton />
      ) : rows.length === 0 ? (
        <EmptyState title={t("library.noTitles")} />
      ) : (
        <div className="space-y-3">
          {rows.map((row: any) => (
            <Card key={row.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-medium">{titleOf(row, ar)}</p>
                  <p className="text-sm text-muted-foreground">
                    {[row.author, row.subject, row.shelf_location].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Badge variant={row.copies_available > 0 ? "secondary" : "outline"}>
                    {t("library.availableOf", {
                      available: row.copies_available,
                      total: row.copies_total,
                    })}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={reserveMutation.isPending}
                    onClick={() => reserveMutation.mutate(row.id)}
                  >
                    {t("library.reserve")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          <Pagination
            meta={paginationMeta(page, limit, query.data?.total ?? rows.length)}
            onPageChange={setPage}
            onLimitChange={setLimit}
            isFetching={query.isFetching}
          />
        </div>
      )}
    </div>
  );
}

function MyShelf({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const qc = useQueryClient();
  const load = useServerFn(myLibrary);
  const renew = useServerFn(renewLoan);
  const cancel = useServerFn(cancelReservation);

  const query = useQuery({ queryKey: ["library-mine"], queryFn: () => load({}) });

  const renewMutation = useMutation({
    mutationFn: (loanId: string) => renew({ data: { loanId } }),
    onSuccess: () => {
      toast.success(t("library.renewed"));
      qc.invalidateQueries({ queryKey: ["library-mine"] });
    },
    onError: () => toast.error(t("library.renewFailed")),
  });

  const cancelMutation = useMutation({
    mutationFn: (reservationId: string) => cancel({ data: { reservationId } }),
    onSuccess: () => {
      toast.success(t("library.reservationCancelled"));
      qc.invalidateQueries({ queryKey: ["library-mine"] });
    },
  });

  if (query.isLoading) return <ListSkeleton />;
  const loans = query.data?.loans ?? [];
  const reservations = query.data?.reservations ?? [];

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("library.myLoans")}</h2>
        {loans.length === 0 ? (
          <EmptyState title={t("library.noLoans")} />
        ) : (
          loans.map((loan: any) => {
            const overdue = loan.status === "active" && isOverdueDate(loan.due_on);
            const blocked = loan.reservations_waiting > 0;
            return (
              <Card key={loan.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <p className="font-medium">
                      {titleOf(loan.library_copies?.library_titles, ar)}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t("library.due", { date: formatDate(loan.due_on) })}
                      {loan.renewals > 0
                        ? ` · ${t("library.renewals", { count: loan.renewals })}`
                        : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {overdue && <Badge variant="destructive">{t("library.overdue")}</Badge>}
                    {loan.status === "returned" ? (
                      <Badge variant="outline">{t("library.returned")}</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={overdue || blocked || renewMutation.isPending}
                        title={blocked ? t("library.renewBlocked") : undefined}
                        onClick={() => renewMutation.mutate(loan.id)}
                      >
                        <RotateCcw className="me-1 h-4 w-4" />
                        {t("library.renew")}
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t("library.myReservations")}</h2>
        {reservations.length === 0 ? (
          <EmptyState title={t("library.noReservations")} />
        ) : (
          reservations.map((r: any) => (
            <Card key={r.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">{titleOf(r.library_titles, ar)}</p>
                  <p className="text-sm text-muted-foreground">
                    {r.status === "ready_for_pickup"
                      ? t("library.readyUntil", { date: formatDate(r.hold_expires_at) })
                      : t("library.waiting")}
                  </p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => cancelMutation.mutate(r.id)}>
                  {t("library.cancelReservation")}
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}

function Desk({ ar }: { ar: boolean }) {
  const { t } = useTranslation();
  const formatDate = useFormatDate();
  const qc = useQueryClient();
  const load = useServerFn(deskOverview);
  const lend = useServerFn(lendCopy);
  const give = useServerFn(returnCopy);

  const [barcode, setBarcode] = useState("");
  const [borrowerId, setBorrowerId] = useState("");

  const query = useQuery({ queryKey: ["library-desk"], queryFn: () => load({}) });

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["library-desk"] });
    qc.invalidateQueries({ queryKey: ["library-catalogue"] });
  };

  const lendMutation = useMutation({
    mutationFn: () => lend({ data: { barcode: barcode.trim(), borrowerId: borrowerId.trim() } }),
    onSuccess: () => {
      toast.success(t("library.lent"));
      setBarcode("");
      setBorrowerId("");
      refresh();
    },
    onError: () => toast.error(t("library.lendRefused")),
  });

  const returnMutation = useMutation({
    mutationFn: (code: string) => give({ data: { barcode: code } }),
    onSuccess: () => {
      toast.success(t("library.returnedOk"));
      setBarcode("");
      refresh();
    },
    onError: () => toast.error(t("library.returnFailed")),
  });

  const loans = query.data?.loans ?? [];
  const overdueCount = useMemo(
    () => loans.filter((l: any) => isOverdueDate(l.due_on)).length,
    [loans],
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3 sm:items-end">
          <div>
            <Label htmlFor="desk-barcode">{t("library.barcode")}</Label>
            <Input id="desk-barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          </div>
          <div>
            <Label htmlFor="desk-borrower">{t("library.borrowerId")}</Label>
            <Input
              id="desk-borrower"
              value={borrowerId}
              onChange={(e) => setBorrowerId(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              disabled={!barcode.trim() || !borrowerId.trim() || lendMutation.isPending}
              onClick={() => lendMutation.mutate()}
            >
              {t("library.lend")}
            </Button>
            <Button
              variant="outline"
              disabled={!barcode.trim() || returnMutation.isPending}
              onClick={() => returnMutation.mutate(barcode.trim())}
            >
              {t("library.return")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {t("library.onLoan")} · {t("library.overdueCount", { count: overdueCount })}
        </h2>
        {query.isLoading ? (
          <ListSkeleton />
        ) : loans.length === 0 ? (
          <EmptyState title={t("library.noLoans")} />
        ) : (
          loans.map((loan: any) => (
            <Card key={loan.id}>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-medium">{titleOf(loan.library_copies?.library_titles, ar)}</p>
                  <p className="text-sm text-muted-foreground">
                    {loan.library_copies?.barcode} ·{" "}
                    {t("library.due", { date: formatDate(loan.due_on) })}
                  </p>
                </div>
                {isOverdueDate(loan.due_on) && (
                  <Badge variant="destructive">{t("library.overdue")}</Badge>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </section>
    </div>
  );
}
