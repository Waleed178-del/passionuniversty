import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { usePagination, paginationMeta } from "@/hooks/usePagination";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { Pagination } from "@/components/common/Pagination";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLocaleName } from "@/lib/sis";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { ListSkeleton } from "@/components/common/DataState";

export const Route = createFileRoute("/_authenticated/students/")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: StudentsPage,
});

type AdmissionStatus =
  "submitted" | "under_review" | "conditional_accept" | "final_accept" | "rejected";
type Row = {
  id: string;
  user_id: string;
  student_number: string;
  program_id: string | null;
  admission_status: AdmissionStatus;
  nationality: string | null;
  enrolled_at: string | null;
  profiles: {
    full_name_ar: string | null;
    full_name_en: string | null;
    email: string | null;
  } | null;
  programs: { id: string; name_ar: string; name_en: string } | null;
};

/** Escapes a user term for a PostgREST `or()` filter value. */
function escapeTerm(term: string) {
  return term.replace(/[,()*]/g, " ").trim();
}

function StudentsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const pick = useLocaleName();
  const canView = hasAnyRole(["super_admin", "staff", "teacher", "trainer"]);
  const [search, setSearch] = useState("");
  const debounced = useDebouncedValue(search, 300);
  const { page, limit, setPage, setLimit, reset, from, to } = usePagination();

  // A new search term invalidates the current page position.
  useEffect(() => {
    reset();
  }, [debounced, reset]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ["students-directory", debounced, page, limit],
    enabled: canView,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const term = escapeTerm(debounced);
      // Names live on `profiles`, so a name search resolves matching user ids
      // first and then filters the paginated students query by them.
      let userIdFilter: string[] | null = null;
      if (term.length >= 2) {
        const { data: profs, error: profErr } = await supabase
          .from("profiles")
          .select("id")
          .or(`full_name_ar.ilike.%${term}%,full_name_en.ilike.%${term}%,email.ilike.%${term}%`)
          .limit(500);
        if (profErr) throw profErr;
        userIdFilter = (profs ?? []).map((p) => p.id);
      }

      let query = supabase
        .from("students")
        .select(
          "id,user_id,student_number,program_id,admission_status,nationality,enrolled_at, programs(id,name_ar,name_en)",
          { count: "exact" },
        )
        // Students page lists accepted students only; applicants stay in Admissions.
        .eq("admission_status", "final_accept")
        .order("student_number");

      if (term.length >= 2) {
        const ids = userIdFilter ?? [];
        query = ids.length
          ? query.or(`student_number.ilike.%${term}%,user_id.in.(${ids.join(",")})`)
          : query.ilike("student_number", `%${term}%`);
      }

      const { data: students, error, count } = await query.range(from, to);
      if (error) throw error;

      const userIds = (students ?? []).map((s) => s.user_id);
      const profilesById = new Map<string, Row["profiles"]>();
      if (userIds.length) {
        const { data: profs } = await supabase
          .from("profiles")
          .select("id,full_name_ar,full_name_en,email")
          .in("id", userIds);
        (profs ?? []).forEach((p) =>
          profilesById.set(p.id, {
            full_name_ar: p.full_name_ar,
            full_name_en: p.full_name_en,
            email: p.email,
          }),
        );
      }
      return {
        rows: (students ?? []).map((s) => ({
          ...s,
          profiles: profilesById.get(s.user_id) ?? null,
        })) as unknown as Row[],
        meta: paginationMeta(page, limit, count ?? 0),
      };
    },
    staleTime: 30 * 1000,
  });

  if (!canView)
    return (
      <>
        <PageHeader title={t("nav.students")} />
        <EmptyState title={t("analytics.restricted")} />
      </>
    );

  const rows = data?.rows ?? [];

  return (
    <>
      <PageHeader
        title={t("nav.students")}
        actions={
          <Input
            placeholder={t("sis.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
        }
      />

      <div className="rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("sis.studentNumber")}</TableHead>
              <TableHead>{t("sis.student")}</TableHead>
              <TableHead>{t("sis.program")}</TableHead>
              <TableHead>{t("sis.status")}</TableHead>
              <TableHead>{t("sis.nationality")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5}>
                  <ListSkeleton rows={5} columns={5} />
                </TableCell>
              </TableRow>
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-mono text-sm">
                    <Link
                      to="/students/$studentId"
                      params={{ studentId: r.id }}
                      className="text-primary hover:underline"
                    >
                      {r.student_number}
                    </Link>
                  </TableCell>
                  <TableCell>
                    <Link
                      to="/students/$studentId"
                      params={{ studentId: r.id }}
                      className="hover:underline"
                    >
                      <div className="font-medium">{r.profiles ? pick(r.profiles) : "—"}</div>
                      <div className="text-xs text-muted-foreground">{r.profiles?.email}</div>
                    </Link>
                  </TableCell>
                  <TableCell>{r.programs ? pick(r.programs) : "—"}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{t(`admissionStatus.${r.admission_status}`)}</Badge>
                  </TableCell>
                  <TableCell>{r.nationality ?? "—"}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <Pagination
          meta={data?.meta}
          onPageChange={setPage}
          onLimitChange={setLimit}
          isFetching={isFetching}
        />
      </div>
    </>
  );
}
