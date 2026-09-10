import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { approvedAccreditations } from "@/lib/public-links";

/**
 * Accreditation band (gate G1). Renders only claims the university has
 * cleared in `public-links.ts`; the document button appears only when a
 * certificate URL was supplied with consent to publish it.
 */
export function AccreditationBand() {
  const { t } = useTranslation();
  const claims = approvedAccreditations();
  if (claims.length === 0) return null;

  return (
    <section aria-labelledby="accreditation-heading" className="bg-brand text-white">
      <div className="site-container grid grid-cols-1 gap-10 py-20 md:py-24 lg:grid-cols-3">
        <ul className="flex flex-wrap gap-4 lg:col-span-1 lg:flex-col">
          {claims.map((c) => (
            <li key={c.id}>
              <div className="text-4xl font-extrabold md:text-5xl">
                {t(`accreditationClaims.${c.id}.badge`)}
              </div>
              <div className="mt-1 text-sm text-white/80">
                {t(`accreditationClaims.${c.id}.meta`)}
              </div>
            </li>
          ))}
        </ul>
        <div className="lg:col-span-2">
          <h2 id="accreditation-heading" className="site-h2">
            {t("landing.accredTitle")}
          </h2>
          <p className="mt-4 text-base leading-7 text-white/85">
            {claims.map((c) => t(`accreditationClaims.${c.id}.statement`)).join(" ")}
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Button asChild variant="brandInverse">
              <Link to="/about" hash="accreditations">
                {t("landing.accredCta")}
                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </Button>
            {claims
              .filter((c) => c.certificateUrl)
              .map((c) => (
                <Button key={c.id} asChild variant="brandInverse">
                  <a href={c.certificateUrl} target="_blank" rel="noopener noreferrer">
                    <FileCheck2 className="h-4 w-4" strokeWidth={1.5} aria-hidden />
                    {t("accreditationClaims.viewDocument", {
                      body: t(`accreditationClaims.${c.id}.badge`),
                    })}
                  </a>
                </Button>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
}
