import { createFileRoute } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useQuery } from "@tanstack/react-query";
import { IdCard } from "lucide-react";

import { getMyIdCard, studentIdCardPdf } from "@/lib/id-cards.functions";
import { PageHeader } from "@/components/common/PageHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { ListSkeleton } from "@/components/common/DataState";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import { PdfDownloadButton } from "@/components/common/PdfDownloadButton";
import { Logo } from "@/components/common/Logo";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

const TITLE = "Student ID card — University Hub";
const DESCRIPTION = "View and download your official print-ready university ID card.";

export const Route = createFileRoute("/_authenticated/id-card")({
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
  component: MyIdCardPage,
});

function MyIdCardPage() {
  const { t } = useTranslation();
  const cardQuery = useQuery({ queryKey: ["my-id-card"], queryFn: () => getMyIdCard() });

  const card = cardQuery.data?.card ?? null;
  const student = cardQuery.data?.student ?? null;

  return (
    <div className="space-y-6">
      <PageHeader title={t("idCard.title")} description={t("idCard.subtitle")} />

      {cardQuery.isLoading ? (
        <ListSkeleton rows={2} />
      ) : !card || !student ? (
        <EmptyState title={t("idCard.emptyTitle")} description={t("idCard.emptyBody")} />
      ) : (
        <div className="space-y-4">
          {/* Preview mirrors the CR80 geometry and fixed print identity of the generated PDF. */}
          <Card className="aspect-[85.6/54] w-full max-w-sm overflow-hidden border-primary/30 bg-card shadow-[var(--shadow-brand-md)]">
            <div className="flex h-[27%] items-center gap-3 border-b-4 border-destructive bg-primary px-4 text-primary-foreground">
              <Logo size="sm" eager />
              <div className="min-w-0">
                <p className="truncate text-[10px] font-bold leading-tight">
                  {t("idCard.institution")}
                </p>
                <p className="mt-0.5 text-[8px] uppercase text-primary-foreground/80">
                  Student identification card
                </p>
              </div>
            </div>
            <CardContent className="relative h-[73%] px-4 py-3">
              <div className="pe-20">
                <p className="truncate border-b border-destructive pb-1 text-sm font-bold">
                  {student.full_name_en ?? student.full_name_ar ?? "—"}
                </p>
                <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[9px]">
                  <dt className="text-muted-foreground">{t("idCard.program")}</dt>
                  <dd className="truncate font-semibold">
                    {student.program_name_en ??
                      student.program_name_ar ??
                      student.program_code ??
                      "—"}
                  </dd>
                  <dt className="text-muted-foreground">{t("idCard.studentNumber")}</dt>
                  <dd className="truncate font-semibold">{student.student_number}</dd>
                  <dt className="text-muted-foreground">{t("idCard.cardNumber")}</dt>
                  <dd className="truncate font-semibold">{card.card_number}</dd>
                </dl>
              </div>
              <div className="absolute end-4 top-3 flex h-[58%] w-14 items-center justify-center border border-primary bg-muted text-[8px] font-bold text-primary">
                PHOTO
              </div>
              <div className="absolute bottom-2 start-4 flex items-center gap-2">
                <Badge variant="secondary" className="h-5 px-1.5 text-[8px]">
                  <IdCard className="me-1 h-3 w-3" />
                  {t("idCard.active")}
                </Badge>
                <span className="text-[8px] text-muted-foreground">
                  {t("idCard.expires")}:{" "}
                  {card.expires_at ? new Date(card.expires_at).toLocaleDateString() : "—"}
                </span>
              </div>
            </CardContent>
          </Card>

          <PdfDownloadButton
            label={t("idCard.download")}
            fetchPdf={() => studentIdCardPdf({ data: { cardId: card.id } })}
          />
        </div>
      )}
    </div>
  );
}
