/**
 * The one logo component. Every logo instance in the app renders through it —
 * there are no inline <img> logo tags left.
 *
 * Sharpness: the source PNG is 500×500, so each size requests its rendered
 * height × 3 (capped at the native 500px) instead of the old hardcoded
 * w=128, which upscaled on any instance above ~43px.
 *
 * Fit: the source canvas is not centred on the visible crest. A shared crop
 * transform aligns its alpha bounds to the circular plate at every size.
 *
 * Backgrounds: every visible product placement uses a circular white plate.
 * This preserves the official exclusion zone without creating a rectangular
 * block on blue surfaces. `theme` controls the adjacent wordmark only.
 */
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/utils";
import { LOGO_ALT_AR, LOGO_ALT_EN } from "@/lib/institution";
import logo120 from "@/assets/piusad-logo.png?format=webp&w=120&quality=90&as=url";
import logo168 from "@/assets/piusad-logo.png?format=webp&w=168&quality=90&as=url";
import logo216 from "@/assets/piusad-logo.png?format=webp&w=216&quality=90&as=url";
import logo264 from "@/assets/piusad-logo.png?format=webp&w=264&quality=90&as=url";

export type LogoSize = "sm" | "md" | "lg" | "xl";

/**
 * sm  — 40px (footer-scale marks, compact chrome)
 * md  — 56px desktop / 40px mobile (site header)
 * lg  — 72px (form header)
 * xl  — 88px desktop / 60px mobile (hero lockup)
 */
const SIZES: Record<LogoSize, { src: string; px: number; box: string }> = {
  sm: { src: logo120, px: 40, box: "size-10" },
  md: { src: logo168, px: 56, box: "size-10 md:size-14" },
  lg: { src: logo216, px: 72, box: "size-[clamp(3.5rem,9vw,4.5rem)]" },
  xl: { src: logo264, px: 88, box: "size-[clamp(4rem,12vw,5.5rem)]" },
};

export function Logo({
  variant = "mark",
  theme = "light",
  size = "md",
  eager = false,
  className,
}: {
  variant?: "full" | "mark";
  theme?: "light" | "dark";
  size?: LogoSize;
  /** True on the site header instance only. */
  eager?: boolean;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const alt = i18n.language?.startsWith("ar") ? LOGO_ALT_AR : LOGO_ALT_EN;
  const spec = SIZES[size];

  const mark = (
    <span
      data-logo-plate
      className={cn(
        "inline-flex shrink-0 translate-x-1 items-center justify-center overflow-hidden rounded-full bg-white shadow-sm ring-1 ring-black/5",
        spec.box,
      )}
    >
      <img
        src={spec.src}
        alt={alt}
        width={spec.px}
        height={spec.px}
        loading={eager ? "eager" : "lazy"}
        {...(eager ? { fetchPriority: "high" as const } : {})}
        decoding="async"
        className="size-full max-w-none translate-x-[0.6%] translate-y-[3.9%] scale-[1.205] object-contain"
      />
    </span>
  );

  if (variant === "mark") {
    return <span className={cn("inline-flex", className)}>{mark}</span>;
  }

  return (
    <span className={cn("inline-flex min-w-0 items-center", className)}>
      {mark}
      <span className="min-w-0 leading-tight">
        <span
          className={cn(
            "block truncate text-sm font-bold md:text-base",
            theme === "dark" ? "text-white" : "text-brand-ink",
          )}
        >
          {t("app.shortName")}
        </span>
        <span
          className={cn(
            "hidden truncate text-[11px] sm:block",
            theme === "dark" ? "text-white/70" : "text-ink/80",
          )}
        >
          {t("siteHeader.tagline")}
        </span>
      </span>
    </span>
  );
}
