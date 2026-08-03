import { useCallback, useMemo, useState } from "react";

export type PaginationMeta = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

/** Builds the response metadata every paginated list returns. */
export function paginationMeta(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
  };
}

/** Inclusive Supabase `.range()` bounds for a 1-based page. */
export function rangeFor(page: number, limit: number): [number, number] {
  const from = (page - 1) * limit;
  return [from, from + limit - 1];
}

export const DEFAULT_PAGE_SIZE = 20;
export const PAGE_SIZES = [10, 20, 50, 100] as const;

/**
 * Page/limit state for a list view, plus the `.range()` bounds the query needs.
 * Changing the page size resets to page 1 so the user never lands past the end.
 */
export function usePagination(initialLimit: number = DEFAULT_PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const [limit, setLimitState] = useState(initialLimit);

  const setLimit = useCallback((next: number) => {
    setLimitState(next);
    setPage(1);
  }, []);

  /** Call when a filter changes — the old page number is meaningless then. */
  const reset = useCallback(() => setPage(1), []);

  const range = useMemo(() => rangeFor(page, limit), [page, limit]);

  return { page, limit, setPage, setLimit, reset, from: range[0], to: range[1] };
}
