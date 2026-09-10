import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Brand manual iconography: a 1.5px-stroke outline icon on a soft
 * institutional-blue disc, with the red reserved for a single accent dot.
 */
export function DualToneIcon({
  icon: Icon,
  className,
  accent = false,
  size = "md",
}: {
  icon: LucideIcon;
  className?: string;
  accent?: boolean;
  size?: "sm" | "md" | "lg";
}) {
  const box = size === "lg" ? "h-14 w-14" : size === "sm" ? "h-9 w-9" : "h-11 w-11";
  const glyph = size === "lg" ? "h-7 w-7" : size === "sm" ? "h-4 w-4" : "h-5 w-5";
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-xl bg-brand/8 text-brand-ink",
        box,
        className,
      )}
    >
      <Icon className={glyph} strokeWidth={1.5} />
      {accent && (
        <span className="absolute -end-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-crimson ring-2 ring-white" />
      )}
    </span>
  );
}
