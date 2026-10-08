import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, BadgePercent, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { SCHOLARSHIP_POLICY } from "@/lib/public-links";

type Tier = { name: string; range: string; body: string };

/**
 * Non-personalised scholarship range explainer (gate G2). It lists the
 * published tiers and the factors the committee considers — never a
 * calculator or a per-visitor estimate. Renders nothing until the
 * university confirms the tiers and the disclaimer wording.
 */
export function ScholarshipExplainer() {
  const { t } = useTranslation();
  if (!SCHOLARSHIP_POLICY.approved) return null;
  const tiers = t("scholarship.tiers", { returnObjects: true }) as Tier[];
  const factors = t("scholarship.factors", { returnObjects: true }) as string[];

  return (
    <section aria-labelledby="scholarship-heading" className="bg-paper">
      <div className="site-container py-20 md:py-28">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr] lg:gap-16">
          <div>
            <DualToneIcon icon={BadgePercent} size="lg" accent />
            <h2 id="scholarship-heading" className="site-h2 mt-5 text-brand-ink">
              {t("scholarship.title")}
            </h2>
            <p className="site-body-lg mt-4 text-ink">{t("scholarship.sub")}</p>
            <ul className="mt-6 space-y-2 text-sm text-ink">
              {factors.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <CheckCircle2
                    className="mt-1 h-4 w-4 shrink-0 text-brand-ink"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Button asChild variant="brandOutline" className="mt-8">
              <Link to="/scholarships">
                {t("scholarship.cta")}
                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </Button>
          </div>
          <div>
            <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {tiers.map((tier) => (
                <li key={tier.name} className="rounded-xl border border-line bg-surface p-6">
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
                    {tier.name}
                  </div>
                  <div className="mt-2 text-3xl font-extrabold tabular-nums text-brand-ink">
                    {tier.range}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-ink">{tier.body}</p>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-xs leading-5 text-ink/80">{t("scholarship.disclaimer")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
