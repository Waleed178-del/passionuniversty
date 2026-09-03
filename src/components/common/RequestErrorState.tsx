import { AlertTriangle, Copy, ShieldOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ErrorCode, parseServerError } from "@/lib/server-errors";

/**
 * Explicit failure state for a read that was refused rather than empty.
 *
 * Rendering a denial as "no records" is a support trap: the user believes the
 * data does not exist, and the operator has nothing to search for. This shows
 * the refusal plainly and, when the server supplied one, the correlation id
 * that ties the attempt to its audit row.
 */
export function RequestErrorState({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const { code, correlationId } = parseServerError(error);
  const denied = code === ErrorCode.FORBIDDEN || code === ErrorCode.UNAUTHORIZED;
  const Icon = denied ? ShieldOff : AlertTriangle;

  return (
    <div
      role="alert"
      className="flex flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-10 text-center"
    >
      <Icon className={denied ? "size-8 text-destructive" : "size-8 text-muted-foreground"} />
      <p className="font-semibold text-foreground">
        {String(
          t(`errors.state.${code}.title`, { defaultValue: t("errors.state.internal_error.title") }),
        )}
      </p>
      <p className="max-w-prose text-sm text-muted-foreground">
        {String(
          t(`errors.state.${code}.body`, { defaultValue: t("errors.state.internal_error.body") }),
        )}
      </p>
      {correlationId ? (
        <div className="flex items-center gap-2">
          <code className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground">
            {correlationId}
          </code>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard
                ?.writeText(correlationId)
                .then(() => toast.success(String(t("errors.state.referenceCopied"))));
            }}
          >
            <Copy className="size-4" />
            <span className="ms-2">{String(t("errors.state.copyReference"))}</span>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
