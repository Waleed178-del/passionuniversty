import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Check, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/common/Logo";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { cn } from "@/lib/utils";

type PortalStep = {
  label: string;
  description?: string;
  state?: "complete" | "current" | "upcoming";
};

export function AdmissionsPortalFrame({
  title,
  description,
  eyebrow,
  steps,
  children,
  compact = false,
}: {
  title: string;
  description: string;
  eyebrow: string;
  steps: PortalStep[];
  children: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className="public-surface min-h-dvh bg-surface px-3 py-3 sm:px-6 sm:py-6 lg:flex lg:items-center lg:justify-center lg:px-8">
      <div
        className={cn(
          "mx-auto grid min-h-[calc(100dvh-1.5rem)] w-full overflow-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-brand-lg)] sm:min-h-[calc(100dvh-3rem)] lg:min-h-[min(860px,calc(100dvh-3rem))] lg:grid-cols-[19rem_minmax(0,1fr)]",
          compact ? "max-w-5xl" : "max-w-7xl",
        )}
      >
        <aside className="relative overflow-hidden bg-brand px-5 py-5 text-primary-foreground sm:px-7 lg:flex lg:flex-col lg:px-8 lg:py-8">
          <div className="absolute inset-x-0 top-0 h-1 bg-crimson" aria-hidden />
          <div className="flex items-center justify-between gap-4 lg:block">
            <Link to="/" aria-label="PIU" className="inline-flex items-center">
              <Logo variant="full" theme="dark" size="sm" eager />
            </Link>
            <span className="rounded-md border border-primary-foreground/25 px-2.5 py-1 text-[11px] font-bold uppercase text-primary-foreground/80 lg:mt-7 lg:inline-flex">
              {eyebrow}
            </span>
          </div>

          <ol
            className="mt-6 grid grid-cols-3 gap-2 lg:mt-10 lg:block lg:space-y-0"
            aria-label={eyebrow}
          >
            {steps.map((step, index) => {
              const state = step.state ?? (index === 0 ? "current" : "upcoming");
              return (
                <li
                  key={`${step.label}-${index}`}
                  className="relative lg:flex lg:min-h-20 lg:gap-4"
                >
                  {index < steps.length - 1 ? (
                    <span
                      className="absolute top-4 hidden h-full w-px bg-primary-foreground/20 lg:block start-4"
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={cn(
                      "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-md border text-xs font-bold",
                      state === "current" &&
                        "border-crimson bg-crimson text-primary-foreground shadow-sm",
                      state === "complete" &&
                        "border-primary-foreground/60 bg-primary-foreground text-brand",
                      state === "upcoming" &&
                        "border-primary-foreground/25 bg-navy-panel text-primary-foreground/65",
                    )}
                    aria-current={state === "current" ? "step" : undefined}
                  >
                    {state === "complete" ? <Check className="size-4" aria-hidden /> : index + 1}
                  </span>
                  <span className="mt-2 block min-w-0 lg:mt-0 lg:pt-1">
                    <span
                      className={cn(
                        "block text-xs font-bold leading-5 lg:text-sm",
                        state === "upcoming" && "text-primary-foreground/60",
                      )}
                    >
                      {step.label}
                    </span>
                    {step.description ? (
                      <span className="mt-0.5 hidden text-xs leading-5 text-primary-foreground/60 lg:block">
                        {step.description}
                      </span>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>

          <div className="mt-auto hidden border-t border-primary-foreground/20 pt-6 lg:block">
            <div className="flex items-start gap-3 text-xs leading-5 text-primary-foreground/70">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-crimson-soft" aria-hidden />
              <span>{description}</span>
            </div>
          </div>
        </aside>

        <section className="min-w-0 bg-card">
          <header className="flex items-center justify-end gap-2 border-b border-border px-4 py-3 sm:px-7">
            <LanguageToggle />
          </header>
          <div
            className={cn(
              "mx-auto w-full px-4 py-7 sm:px-8 sm:py-9 lg:px-12",
              compact ? "max-w-2xl" : "max-w-4xl",
            )}
          >
            <div className="mb-7 border-b border-border pb-6">
              <p className="mb-2 text-xs font-bold uppercase text-crimson">{eyebrow}</p>
              <h1 className="text-2xl font-bold text-foreground sm:text-3xl">{title}</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                {description}
              </p>
            </div>
            {children}
          </div>
        </section>
      </div>
    </div>
  );
}
