import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { FacultyCopy } from "@/components/public/faculty/FacultyAcademics";
import type { CollegeSlug } from "@/lib/program-filters";

/** In-place college summary: Overview, Career paths, Curriculum, Admission. */
export function ProgramDetailDialog({
  slug,
  name,
  onClose,
}: {
  slug: CollegeSlug | null;
  name: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const copy = slug
    ? (t(`piu.programs.details.${slug}`, { returnObjects: true }) as Partial<FacultyCopy>)
    : {};
  const empty = <p className="text-sm text-ink/70">{t("programModal.notPublished")}</p>;
  const text = (v?: string) =>
    typeof v === "string" && v.trim() ? <p className="text-sm leading-7 text-ink">{v}</p> : empty;
  const list = (v?: string[]) =>
    Array.isArray(v) && v.length ? (
      <ul className="list-disc space-y-1.5 ps-5 text-sm leading-7 text-ink">
        {v.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    ) : (
      empty
    );

  const sections = [
    { id: "overview", body: text(copy.overview) },
    { id: "careers", body: text(copy.careers) },
    { id: "curriculum", body: list(copy.highlights) },
    {
      id: "admission",
      body: <p className="text-sm leading-7 text-ink">{t("programModal.admissionBody")}</p>,
    },
  ];

  return (
    <Dialog open={!!slug} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-2xl text-brand-ink">{name}</DialogTitle>
          {copy.tagline ? <DialogDescription>{copy.tagline}</DialogDescription> : null}
        </DialogHeader>
        <div className="space-y-6">
          {sections.map((s) => (
            <section key={s.id} className="border-t border-line pt-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-crimson">
                {t(`programModal.${s.id}`)}
              </h3>
              {s.body}
            </section>
          ))}
        </div>
        {slug ? (
          <div className="mt-2 flex flex-wrap gap-3">
            <Button asChild variant="brand">
              <Link to="/apply" search={{ college: slug }}>
                {t("landing.applyNow")}
              </Link>
            </Button>
            <Button asChild variant="brandOutline">
              <Link to="/programs-info/$programId" params={{ programId: slug }}>
                {t("programModal.fullPage")}
                <ArrowUpRight className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
              </Link>
            </Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
