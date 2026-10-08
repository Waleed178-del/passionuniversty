/**
 * Grades — العلامات/النتائج (م11 ب5).
 *
 * Released marks only, grouped by term. Nothing is computed on the device: the
 * numbers shown are the ones the registry released.
 */
import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { Badge } from "@/components/ui/badge";
import { MCard, MScreen, MState } from "./-lib/shell";
import { useMobileGrades, type MobileGrade } from "./-lib/queries";

export const Route = createFileRoute("/m/grades")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: MobileGrades,
});

function MobileGrades() {
  const { t } = useTranslation();
  const grades = useMobileGrades();
  const items = grades.data ?? [];

  const groups = new Map<string, MobileGrade[]>();
  for (const row of items) {
    const key = row.termName ?? t("m.grades.otherTerm");
    const list = groups.get(key) ?? [];
    list.push(row);
    groups.set(key, list);
  }

  return (
    <MScreen title={t("m.grades.title")} subtitle={t("m.grades.subtitle")}>
      <MState
        loading={grades.isLoading}
        error={grades.error}
        empty={items.length === 0}
        emptyText={t("m.grades.none")}
      >
        {[...groups.entries()].map(([term, rows]) => (
          <MCard key={term} title={term}>
            <ul className="space-y-2">
              {rows.map((row) => (
                <li
                  key={row.id}
                  className="flex items-center justify-between gap-3 border-b border-border/60 pb-2 last:border-b-0"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm text-foreground">
                      {row.courseTitle}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {row.courseCode}
                      {row.credits ? ` · ${row.credits} ${t("sis.credits")}` : ""}
                    </span>
                  </span>
                  {row.released ? (
                    <span className="shrink-0 text-end">
                      <span className="block text-sm font-bold text-foreground">
                        {row.grade ?? "—"}
                      </span>
                      {row.letter ? (
                        <span className="block text-xs text-muted-foreground">{row.letter}</span>
                      ) : null}
                    </span>
                  ) : (
                    <Badge variant="secondary" className="shrink-0">
                      {t("m.grades.pending")}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          </MCard>
        ))}
      </MState>
    </MScreen>
  );
}
