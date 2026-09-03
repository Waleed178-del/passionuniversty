import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { TableCell, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/common/EmptyState";
import { RequestErrorState } from "@/components/common/RequestErrorState";


/**
 * In-table loading placeholder: renders real TableRow/TableCell pairs so it can
 * sit inside <TableBody> while a query is in flight.
 */
export function TableSkeleton({ columns, rows = 5 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <TableRow key={r} aria-hidden="true">
          {Array.from({ length: columns }).map((_, c) => (
            <TableCell key={c}>
              <Skeleton className={c === 0 ? "h-4 w-32" : "h-4 w-full max-w-40"} />
            </TableCell>
          ))}
        </TableRow>
      ))}
    </>
  );
}

/** Table-shaped placeholder used while a list query is loading. */
export function ListSkeleton({ rows = 5, columns = 4 }: { rows?: number; columns?: number }) {
  return (
    <div className="space-y-2" aria-busy="true" aria-live="polite">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-3 rounded-md border border-border p-3">
          {Array.from({ length: columns }).map((_, c) => (
            <Skeleton key={c} className={c === 0 ? "h-4 w-40" : "h-4 flex-1"} />
          ))}
        </div>
      ))}
    </div>
  );
}

/** Card-grid placeholder for dashboard-style KPI blocks. */
export function CardSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-3" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="rounded-lg border border-border bg-card p-6">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="mt-3 h-7 w-16" />
        </div>
      ))}
    </div>
  );
}

interface DataStateProps {
  isLoading: boolean;
  isEmpty?: boolean;
  /** A failed read. Takes precedence over empty so a denial never looks empty. */
  error?: unknown;
  skeleton?: ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  children: ReactNode;
}

/**
 * One consistent loading / error / empty / content switch so every module renders
 * the same states instead of each list inventing its own.
 */
export function DataState({
  isLoading,
  isEmpty,
  error,
  skeleton,
  emptyTitle,
  emptyDescription,
  children,
}: DataStateProps) {
  if (isLoading) return <>{skeleton ?? <ListSkeleton />}</>;
  if (error) return <RequestErrorState error={error} />;
  if (isEmpty) return <EmptyState title={emptyTitle} description={emptyDescription} />;
  return <>{children}</>;
}

