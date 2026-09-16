import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { BadgeCheck, GraduationCap, Wallet } from "lucide-react";
import { Reveal } from "@/components/common/Reveal";
import {
  formatProgramCost,
  getProgram,
  type ProgramSlug,
} from "@/lib/academic-programs";

/**
 * The key-facts card shown on every public degree page.
 *
 * Only university-approved facts are rendered: total cost, admission
 * requirement, and the certificates accepted for that programme. Duration and
 * credit hours stay out until the registry signs them off, so a page never
 * shows a number nobody approved. The single call to action is the application
 * form; there is no payment call to action anywhere on the public site.
 */
export function DegreeFacts({ slug }: { slug: ProgramSlug }) {
  const { t } = useTranslation();
  const program = getProgram(slug);

  return (
    <Reveal>
      <div className="rounded-2xl bg-surface p-6 ring-1 ring-line md:p-10">
        <h2 className="text-lg font-bold">{t("academicPrograms.factsTitle")}</h2>

        <dl className="mt-6 grid gap-6 sm:grid-cols-2">
          <div className="flex items-start gap-3">
            <Wallet className="mt-1 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
            <div>
              <dt className="text-sm text-muted-foreground">
                {t("academicPrograms.cost")}
              </dt>
              <dd className="force-ltr mt-1 text-xl font-bold text-brand-ink">
                {formatProgramCost(program.totalCostUsd)}
              </dd>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <BadgeCheck
              className="mt-1 h-5 w-5 shrink-0 text-brand"
              aria-hidden="true"
            />
            <div>
              <dt className="text-sm text-muted-foreground">
                {t("academicPrograms.requirement")}
              </dt>
              <dd className="mt-1 text-sm font-semibold leading-relaxed">
                {t(program.requirementKey)}
              </dd>
            </div>
          </div>

          {program.eligibleCertificates.length > 0 && (
            <div className="flex items-start gap-3 sm:col-span-2">
              <GraduationCap
                className="mt-1 h-5 w-5 shrink-0 text-brand"
                aria-hidden="true"
              />
              <div>
                <dt className="text-sm text-muted-foreground">
                  {t("academicPrograms.eligibility")}
                </dt>
                <dd className="mt-2 flex flex-wrap gap-2">
                  {program.eligibleCertificates.map((code) => (
                    <span
                      key={code}
                      className="rounded-full bg-paper px-3 py-1 text-xs font-semibold text-brand-ink ring-1 ring-line"
                    >
                      {t(`academicPrograms.certificates.${code}`)}
                    </span>
                  ))}
                </dd>
              </div>
            </div>
          )}
        </dl>

        <p className="mt-6 text-xs leading-relaxed text-muted-foreground">
          {t("academicPrograms.disclaimer")}
        </p>

        {program.kind !== "honorary" && (
          <Link
            to="/apply"
            className="mt-6 inline-flex min-h-11 items-center rounded-full bg-brand px-6 text-sm font-semibold text-primary-foreground transition hover:bg-brand-deep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t("academicPrograms.apply")}
          </Link>
        )}
      </div>
    </Reveal>
  );
}
