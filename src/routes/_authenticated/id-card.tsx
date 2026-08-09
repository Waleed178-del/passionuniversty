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
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import piusadLogo from "@/assets/piusad-logo.jpg.asset.json";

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
          {/* Preview mirrors the CR80 geometry of the generated PDF. */}
          <Card className="max-w-sm overflow-hidden">
            <div className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
              <img
                src={piusadLogo.url}
                alt={t("idCard.institution")}
                className="h-9 w-9 shrink-0 rounded-full bg-background object-contain p-0.5"
              />
              <p className="text-[10px] font-semibold leading-tight tracking-wide">
                {t("idCard.institution")}
              </p>
            </div>
            <CardContent className="space-y-3 pt-4">
              <p className="text-lg font-semibold">
                {student.full_name_en ?? student.full_name_ar ?? "—"}
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                <dt className="text-muted-foreground">{t("idCard.program")}</dt>
                <dd className="font-medium">
                  {student.program_name_en ?? student.program_name_ar ?? student.program_code ?? "—"}
                </dd>
                <dt className="text-muted-foreground">{t("idCard.studentNumber")}</dt>
                <dd className="font-medium">{student.student_number}</dd>
                <dt className="text-muted-foreground">{t("idCard.cardNumber")}</dt>
                <dd className="font-medium">{card.card_number}</dd>
                <dt className="text-muted-foreground">{t("idCard.issued")}</dt>
                <dd>{new Date(card.issued_at).toLocaleDateString()}</dd>
                <dt className="text-muted-foreground">{t("idCard.expires")}</dt>
                <dd>{card.expires_at ? new Date(card.expires_at).toLocaleDateString() : "—"}</dd>
              </dl>
              <Badge variant="secondary">
                <IdCard className="me-1 h-3 w-3" />
                {t("idCard.active")}
              </Badge>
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
