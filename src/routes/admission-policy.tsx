import { createFileRoute, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, GraduationCap, ShieldCheck } from "lucide-react";
import { PublicShell, PublicHero } from "@/components/public/PublicShell";
import { Reveal } from "@/components/common/Reveal";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/common/RouteError";
import {
  CERTIFICATE_CODES,
  formatProgramCost,
  programsForCertificate,
} from "@/lib/academic-programs";

export const Route = createFileRoute("/admission-policy")({
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdmissionPolicyPage,
  head: () => ({
    meta: [
      { title: "Admission Requirements by Certificate — PIU Syria & Gulf" },
      {
        name: "description",
        content:
          "Which programme you can apply to with each certificate: grade 9, general secondary, preparatory diploma, bachelor, and master certificates at PIU.",
      },
      {
        property: "og:title",
        content: "Admission Requirements by Certificate — PIU Syria & Gulf",
      },
      {
        property: "og:description",
        content:
          "Accepted certificates and the programmes each one qualifies you for, with the required documents and total programme cost.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

/**
 * Admission information organised around the accepted-certificate rules: the
 * visitor finds their own certificate and reads exactly which programmes it
 * qualifies them for. Every fact comes from the approved programme catalogue —
 * unconfirmed durations and credit hours stay off this page.
 */
function AdmissionPolicyPage() {
  const { t } = useTranslation();

  return (
    <PublicShell>
      <PublicHero
        eyebrow={t("publicNav.admissions")}
        title={t("admissionPolicy.title")}
        subtitle={t("admissionPolicy.subtitle")}
      />

      <section className="bg-paper py-16 text-brand-ink md:py-24">
        <div className="site-container max-w-5xl">
          <Reveal>
            <h2 className="site-h2">{t("admissionPolicy.byCertificateTitle")}</h2>
            <p className="site-body mt-3 max-w-3xl text-ink/80">
              {t("admissionPolicy.byCertificateBody")}
            </p>
          </Reveal>

          <ul className="mt-10 space-y-4">
            {CERTIFICATE_CODES.map((code, i) => {
              const programs = programsForCertificate(code);
              return (
                <li key={code}>
                  <Reveal delay={i * 60}>
                    <article className="rounded-2xl bg-surface p-6 ring-1 ring-black/5 md:p-8">
                      <div className="flex items-start gap-3">
                        <GraduationCap
                          className="mt-0.5 h-5 w-5 shrink-0 text-brand"
                          aria-hidden
                        />
                        <h3 className="text-base font-bold">
                          {t(`academicPrograms.certificates.${code}`)}
                        </h3>
                      </div>

                      {programs.length === 0 ? (
                        <p className="mt-4 text-sm text-ink/80">
                          {t("admissionPolicy.noProgrammes")}
                        </p>
                      ) : (
                        <ul className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                          {programs.map((program) => (
                            <li key={program.slug}>
                              <Link
                                to={program.route}
                                className="flex h-full flex-col gap-1 rounded-xl bg-paper p-4 ring-1 ring-line transition hover:ring-brand/40"
                              >
                                <span className="font-semibold text-brand-ink">
                                  {t(program.titleKey)}
                                </span>
                                <span className="text-xs text-ink/80">
                                  {t("academicPrograms.cost")}:{" "}
                                  {formatProgramCost(program.totalCostUsd)}
                                </span>
                                <span className="text-xs text-ink/70">
                                  {t(program.requirementKey)}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-16 md:py-20">
        <div className="site-container max-w-4xl">
          <Reveal>
            <div className="rounded-2xl bg-paper p-8 ring-1 ring-black/5 md:p-10">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden />
                <div>
                  <h2 className="text-lg font-bold text-brand-ink">
                    {t("admissionPolicy.documentsTitle")}
                  </h2>
                  <ul className="mt-3 list-disc space-y-2 ps-5 text-sm leading-relaxed text-ink">
                    <li>{t("admissionPolicy.documentsIdentity")}</li>
                    <li>{t("admissionPolicy.documentsCertificate")}</li>
                    <li>{t("admissionPolicy.documentsPhoto")}</li>
                    <li>{t("admissionPolicy.documentsFormat")}</li>
                  </ul>
                  <p className="mt-4 text-xs text-ink/70">
                    {t("academicPrograms.disclaimer")}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Button asChild variant="brandRed" size="lg">
                  <Link to="/apply">
                    {t("admissionPolicy.ctaApply")}
                    <ArrowRight className="ms-2 h-4 w-4" />
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg">
                  <Link to="/contact">{t("admissionPolicy.ctaContact")}</Link>
                </Button>
              </div>
            </div>
          </Reveal>
        </div>
      </section>
    </PublicShell>
  );
}
