import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { MfaChallenge } from "@/components/auth/MfaChallenge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { confirmSessionStepUp } from "@/lib/session-binding.functions";
import { onStepUpRequested } from "@/lib/session-step-up";

/**
 * Mounted once in the root route. Opens whenever a privileged action was
 * refused because the session appeared on a new network; a successful TOTP
 * challenge re-binds the session instead of destroying it.
 */
export function SessionStepUpDialog() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  useEffect(() => onStepUpRequested(() => setOpen(true)), []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("session.stepUpTitle")}</DialogTitle>
          <DialogDescription>{t("session.stepUpDescription")}</DialogDescription>
        </DialogHeader>
        <MfaChallenge
          onVerified={async () => {
            try {
              await confirmSessionStepUp({});
              toast.success(t("session.stepUpRestored"));
              setOpen(false);
            } catch {
              toast.error(t("session.stepUpFailed"));
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
