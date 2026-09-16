/**
 * Has this visitor already submitted an admission application?
 *
 * Two signals, both cheap and privacy-safe:
 *  - a local marker written when the public form submits successfully, so
 *    account-free applicants stop seeing the "apply" call to action;
 *  - for signed-in visitors, an existence check against their own admissions
 *    row (RLS-scoped, so it can only ever see their own record).
 *
 * The answer is "already applied", regardless of the decision — accepted,
 * rejected or still under review all mean the apply CTA is no longer useful.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export const APPLIED_MARKER_KEY = "piu.application.submitted";

export function markApplicationSubmitted() {
  try {
    window.localStorage.setItem(APPLIED_MARKER_KEY, new Date().toISOString());
  } catch {
    /* private browsing: the CTA simply stays visible */
  }
}

export function useHasApplied(): boolean {
  const { user } = useAuth();
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(APPLIED_MARKER_KEY)) setApplied(true);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      const { data } = await supabase.from("admissions").select("id").limit(1);
      if (active && data && data.length > 0) setApplied(true);
    })();
    return () => {
      active = false;
    };
  }, [user]);

  return applied;
}
