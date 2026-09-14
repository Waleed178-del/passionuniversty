import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { approvedAccreditations } from "@/lib/public-links";

/**
 * Trust band — "academic trust beyond borders" (homepage section 3).
 *
 * This is a TEASER that links to the accreditations section; it is never a
 * second copy of that content. Individual accreditation claims stay behind
 * gate G1 in `public-links.ts`: badges, statements and certificate buttons
 * appear only for cleared claims. While nothing is cleared the band still
 * renders, but with claim-free copy only.
 */
export function AccreditationBand() {
  // Temporarily hidden per stakeholder request (2026-09-14).
  // Component and gating logic are preserved; re-enable by removing this line.
  return null;

  const { t } = useTranslation();
  const claims = approvedAccreditations();

  return (
    <section aria-labelledby="accreditation-heading" className="trust-map bg-brand text-white">
      <div className="site-container grid grid-cols-1 gap-10 py-20 md:py-24 lg:grid-cols-3">
        {claims.length > 0 ? (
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
        ) : (
          /* Logo rail placeholder — the accreditation body logos (G-02) and the
             approved section copy (G-03) are still with the university, so the
             rail stays a neutral, claim-free frame until they arrive. */
          <div className="flex items-center rounded-2xl border border-white/25 bg-white/5 p-6 lg:col-span-1">
            <p className="text-sm leading-6 text-white/80">{t("trustBand.logosPending")}</p>
          </div>
        )}
        <div className="lg:col-span-2">
          <h2 id="accreditation-heading" className="site-h2">
            {claims.length > 0 ? t("landing.accredTitle") : t("trustBand.title")}
          </h2>
          <p className="mt-4 text-base leading-7 text-white/85">
            {claims.length > 0
              ? claims.map((c) => t(`accreditationClaims.${c.id}.statement`)).join(" ")
              : t("trustBand.body")}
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
