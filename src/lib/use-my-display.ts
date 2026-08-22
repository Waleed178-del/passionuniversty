import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/** Derive 1–2 uppercase initials from a display name, falling back to email. */
export function initialsOf(name: string | null, email: string | null): string {
  const source = (name ?? email ?? "").trim();
  if (!source) return "?";
  const parts = source.split(/[\s.@_-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export type MyDisplay = {
  name: string | null;
  avatar: string | null;
  /** Best human label: profile name, else email. */
  label: string;
  initials: string;
};

/**
 * Resolves the signed-in user's display name + signed avatar URL once per
 * user id. Shared by the public AccountMenu and the authenticated AppHeader
 * so both render the same identity.
 */
export function useMyDisplay(
  userId: string | null | undefined,
  email: string | null | undefined,
): MyDisplay {
  const [display, setDisplay] = useState<{ name: string | null; avatar: string | null }>({
    name: null,
    avatar: null,
  });

  useEffect(() => {
    if (!userId) {
      setDisplay({ name: null, avatar: null });
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from("profiles")
        .select("full_name_en, full_name_ar, avatar_url")
        .eq("id", userId)
        .maybeSingle();
      if (cancelled) return;
      let avatar: string | null = null;
      if (data?.avatar_url) {
        const path = data.avatar_url.replace(/^avatars\//, "");
        const signed = await supabase.storage.from("avatars").createSignedUrl(path, 3600);
        avatar = signed.data?.signedUrl ?? null;
      }
      if (cancelled) return;
      setDisplay({ name: data?.full_name_en ?? data?.full_name_ar ?? null, avatar });
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const label = display.name ?? email ?? "";
  return { ...display, label, initials: initialsOf(display.name, email ?? null) };
}
