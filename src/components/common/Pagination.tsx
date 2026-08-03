import { useTranslation } from "react-i18next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PAGE_SIZES, type PaginationMeta } from "@/hooks/usePagination";

interface Props {
  meta: PaginationMeta | undefined;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  isFetching?: boolean;
}

/**
 * Shared page controls for every server-paginated list: page position, total
 * count, page size, and prev/next. Logical (`start`/`end`) icons flip with RTL.
 */
export function Pagination({ meta, onPageChange, onLimitChange, isFetching }: Props) {
  const { t, i18n } = useTranslation();
  if (!meta || meta.total === 0) return null;
  const rtl = i18n.dir() === "rtl";
  const Prev = rtl ? ChevronRight : ChevronLeft;
  const Next = rtl ? ChevronLeft : ChevronRight;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2 text-xs text-muted-foreground">
      <span>
        {t("pagination.summary", {
          from: (meta.page - 1) * meta.limit + 1,
          to: Math.min(meta.page * meta.limit, meta.total),
          total: meta.total,
        })}
      </span>
      <div className="flex items-center gap-2">
        {onLimitChange ? (
          <Select value={String(meta.limit)} onValueChange={(v) => onLimitChange(Number(v))}>
            <SelectTrigger className="h-8 w-[84px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label={t("pagination.prev")}
          disabled={!meta.hasPrev || isFetching}
          onClick={() => onPageChange(meta.page - 1)}
        >
          <Prev className="h-4 w-4" />
        </Button>
        <span className="tabular-nums">
          {t("pagination.pageOf", { page: meta.page, total: meta.totalPages })}
        </span>
        <Button
          variant="outline"
          size="icon"
          className="h-8 w-8"
          aria-label={t("pagination.next")}
          disabled={!meta.hasNext || isFetching}
          onClick={() => onPageChange(meta.page + 1)}
        >
          <Next className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
