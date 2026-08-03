import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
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
  | "submitted"
  | "under_review"
  | "conditional_accept"
  | "final_accept"
  | "rejected";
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

function StudentsPage() {
  const { t } = useTranslation();
  const { hasAnyRole } = useAuth();
  const pick = useLocaleName();
  const canView = hasAnyRole(["super_admin", "staff", "teacher"]);
  const [search, setSearch] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["students-directory"],
    enabled: canView,
    queryFn: async () => {
      const { data: students, error } = await supabase
        .from("students")
        .select(
          "id,user_id,student_number,program_id,admission_status,nationality,enrolled_at, programs(id,name_ar,name_en)",
        )
        .order("student_number")
        .limit(500);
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
      return (students ?? []).map((s) => ({
        ...s,
        profiles: profilesById.get(s.user_id) ?? null,
      })) as unknown as Row[];
    },
    staleTime: 60 * 1000,
  });

  if (!canView)
    return (
      <>
        <PageHeader title={t("nav.students")} />
        <EmptyState title={t("analytics.restricted")} />
      </>
    );

  const filtered = data.filter((r) => {
    const q = search.toLowerCase();
    if (!q) return true;
    const name = [
      r.profiles?.full_name_ar,
      r.profiles?.full_name_en,
      r.profiles?.email,
      r.student_number,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return name.includes(q);
  });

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
            ) : filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  {t("sis.noResults")}
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((r) => (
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
                    <Link to="/students/$studentId" params={{ studentId: r.id }} className="hover:underline">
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
      </div>
    </>
  );
}
