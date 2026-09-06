import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRouter } from "@tanstack/react-router";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorCode, parseServerError } from "@/lib/server-errors";
import { lastCorrelationId } from "@/lib/correlation";

/**
 * Leaf-route error boundary. Without this, a single failing query bubbles to the
 * root boundary and blanks the entire app shell; here the sidebar, header and
 * navigation stay usable while one module reports its failure.
 */
export function RouteError({ error }: { error?: unknown }) {
  const { t } = useTranslation();
  const router = useRouter();
  // Read after mount only: sessionStorage does not exist during SSR.
  // The server stamps its own correlation id onto refusals; fall back to the
  // last id this browser sent when the failure carried none.
  const fromError = parseServerError(error).correlationId;
  const [reference, setReference] = useState<string | null>(fromError);
  useEffect(() => setReference(fromError ?? lastCorrelationId()), [fromError]);

  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-lg border border-destructive/30 bg-destructive/5 p-10 text-center">
      <div className="mb-4 rounded-full bg-destructive/10 p-4 text-destructive">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-semibold text-foreground">{t("errors.routeTitle")}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{describe(error, t)}</p>
      {reference && (
        <p className="mt-1 max-w-md truncate text-xs text-muted-foreground/70">
          {t("errors.reference", { id: reference })}
        </p>
      )}
      <Button
        variant="outline"
        className="mt-6"
        onClick={() => {
          void router.invalidate();
        }}
      >
        <RotateCcw className="me-2 h-4 w-4" />
        {t("errors.retry")}
      </Button>
    </div>
  );
}

/** Maps our stable server error codes onto translated copy; never leaks raw messages. */
function describe(error: unknown, t: (key: string) => string): string {
  const { code } = parseServerError(error);
  switch (code) {
    case ErrorCode.FORBIDDEN:
      return t("errors.forbidden");
    case ErrorCode.UNAUTHORIZED:
      return t("errors.unauthorized");
    case ErrorCode.NOT_FOUND:
      return t("errors.notFound");
    case ErrorCode.RATE_LIMITED:
      return t("errors.rateLimited");
    default:
      return t("errors.routeBody");
  }
}

/** Route-level not-found fallback that keeps the app shell intact. */
export function RouteNotFound() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-10 text-center">
      <h2 className="text-lg font-semibold text-foreground">{t("errors.notFoundTitle")}</h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{t("errors.notFound")}</p>
    </div>
  );
}
