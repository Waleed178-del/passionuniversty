/**
 * Direction-aware helpers.
 *
 * Icons that carry a direction (back, previous, next) must mirror with the
 * layout. Components take the icon from here instead of hardcoding
 * `ChevronLeft` / `ArrowLeft`, which point the wrong way in Arabic.
 */
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { isRtl } from "@/i18n/config";

export function useDirection() {
  const { i18n } = useTranslation();
  const rtl = isRtl(i18n.language);
  return {
    rtl,
    dir: (rtl ? "rtl" : "ltr") as "rtl" | "ltr",
    /** Visually points "backwards" in the current direction. */
    BackIcon: rtl ? ArrowRight : ArrowLeft,
    ForwardIcon: rtl ? ArrowLeft : ArrowRight,
    PrevIcon: rtl ? ChevronRight : ChevronLeft,
    NextIcon: rtl ? ChevronLeft : ChevronRight,
  };
}
