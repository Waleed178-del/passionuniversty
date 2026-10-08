import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight, Compass, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DualToneIcon } from "@/components/public/DualToneIcon";
import { needsGoalStep, resolvePathway, type Goal, type Qualification } from "@/lib/pathway-rules";
import { cn } from "@/lib/utils";

type MatrixRow = { name: string; credits: string; duration: string; note: string };

const QUALIFICATIONS: Qualification[] = ["none", "secondary", "institute", "bachelor", "master"];
const GOALS: Goal[] = ["professional", "research"];

/**
 * Two-question pathway finder. Output is an entry route drawn from the
 * published study matrix; prior-study routes explicitly defer to the registry
 * (gate G3) — no credit-transfer or duration promise is ever rendered.
 */
export function PathwayWizard() {
  const { t } = useTranslation();
  const matrix = t("piu.programs.matrix", { returnObjects: true }) as MatrixRow[];
  const [qualification, setQualification] = useState<Qualification | null>(null);
  const [goal, setGoal] = useState<Goal | null>(null);

  const step = !qualification ? 1 : needsGoalStep(qualification) && !goal ? 2 : 3;
  const result =
    qualification && step === 3 ? resolvePathway({ qualification, goal: goal ?? undefined }) : null;
  const row = result ? matrix[result.matrixIndex] : null;

  const reset = () => {
    setQualification(null);
    setGoal(null);
  };

  return (
    <section aria-labelledby="wizard-heading" className="bg-surface">
      <div className="site-container py-20 md:py-28">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[2fr_3fr] lg:gap-16">
          <div>
            <DualToneIcon icon={Compass} size="lg" accent />
            <h2 id="wizard-heading" className="site-h2 mt-5 text-brand-ink">
              {t("wizard.title")}
            </h2>
            <p className="site-body-lg mt-4 text-ink">{t("wizard.sub")}</p>
            <ol className="mt-8 flex gap-3 text-xs font-semibold" aria-label={t("wizard.progress")}>
              {[1, 2, 3].map((n) => (
                <li key={n} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-full border tabular-nums",
                      step >= n
                        ? "border-brand bg-brand text-white"
                        : "border-line bg-paper text-ink/80",
                    )}
                    aria-current={step === n ? "step" : undefined}
                  >
                    {n}
                  </span>
                  <span className={step >= n ? "text-brand-ink" : "text-ink/80"}>
                    {t(`wizard.steps.${n}`)}
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div
            className="rounded-2xl border border-line bg-paper p-6 shadow-[var(--shadow-brand-md)] md:p-8"
            aria-live="polite"
          >
            {step === 1 && (
              <fieldset>
                <legend className="site-h3 text-brand-ink">{t("wizard.q1")}</legend>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {QUALIFICATIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQualification(q)}
                      className="rounded-xl border border-line bg-paper px-4 py-4 text-start text-sm font-semibold text-ink transition-colors hover:border-brand hover:bg-brand/5 hover:text-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                      {t(`wizard.qualifications.${q}`)}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {step === 2 && (
              <fieldset>
                <legend className="site-h3 text-brand-ink">{t("wizard.q2")}</legend>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {GOALS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setGoal(g)}
                      className="rounded-xl border border-line bg-paper px-4 py-4 text-start transition-colors hover:border-brand hover:bg-brand/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand/40"
                    >
                      <span className="block text-sm font-semibold text-brand-ink">
                        {t(`wizard.goals.${g}.label`)}
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-ink">
                        {t(`wizard.goals.${g}.body`)}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setQualification(null)}
                  className="mt-5 text-sm font-semibold text-brand-ink hover:underline"
                >
                  {t("wizard.back")}
                </button>
              </fieldset>
            )}

            {step === 3 && result && row && (
              <div>
                <div className="text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
                  {t("wizard.resultEyebrow")}
                </div>
                <h3 className="site-h3 mt-2 text-brand-ink">{row.name}</h3>
                <p className="mt-3 text-sm leading-7 text-ink">
                  {t(`wizard.results.${result.key}`)}
                </p>
                <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-surface p-4 text-sm">
                  <div>
                    <dt className="text-xs text-ink/80">{t("navigator.credits")}</dt>
                    <dd className="font-semibold text-ink">{row.credits}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-ink/80">{t("navigator.duration")}</dt>
                    <dd className="font-semibold text-ink">{row.duration}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-xs leading-5 text-ink/80">
                  {result.registryReview ? t("wizard.registryNote") : t("wizard.caveat")}
                </p>
                <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                  <Button asChild variant="brand">
                    <Link to="/programs-info" search={{ level: result.level }}>
                      {t("landing.seePrograms")}
                      <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
                    </Link>
                  </Button>
                  <Button asChild variant="brandOutline">
                    <Link to="/apply" search={{ level: result.level }}>
                      {t("landing.applyNow")}
                    </Link>
                  </Button>
                  <Button type="button" variant="ghost" onClick={reset} className="text-brand-ink">
                    <RotateCcw className="h-4 w-4" aria-hidden />
                    {t("wizard.restart")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
