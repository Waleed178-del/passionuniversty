import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type AccountStatus = Database["public"]["Enums"]["account_status"];
export type StaffDepartment = Database["public"]["Enums"]["staff_department"];

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  roles: AppRole[];
  /** guest = awaiting approval, rejected = declined, approved = provisioned. */
  accountStatus: AccountStatus | null;
  /** Department of a generic `staff` account, when set. */
  department: StaffDepartment | null;
  /** Role the user asked for at sign-up (pending accounts). */
  requestedRole: AppRole | null;
  accountLoading: boolean;
  hasRole: (role: AppRole) => boolean;
  hasAnyRole: (roles: AppRole[]) => boolean;
  signOut: () => Promise<void>;
  /** True when the account has a verified TOTP factor but this session is still AAL1. */
  mfaChallengeRequired: boolean;
  /** True when the current session already passed an MFA challenge. */
  mfaSatisfied: boolean;
  refreshMfaState: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [aal, setAal] = useState<{ current: string | null; next: string | null }>({
    current: null,
    next: null,
  });

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setLoading(false);
    });
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const readAal = useCallback(async () => {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    setAal({ current: data?.currentLevel ?? null, next: data?.nextLevel ?? null });
  }, []);

  useEffect(() => {
    if (!session) {
      setAal({ current: null, next: null });
      return;
    }
    void readAal();
  }, [session, readAal]);

  const user = session?.user ?? null;

  const { data: roles = [] } = useQuery({
    queryKey: ["user_roles", user?.id],
    enabled: !!user,
    // Roles rarely change during a session; only refetch on auth events
    // (SIGNED_IN / SIGNED_OUT / USER_UPDATED handled in __root AuthStateSync).
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    queryFn: async (): Promise<AppRole[]> => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id);
      if (error) throw error;
      return data.map((r) => r.role);
    },
  });

  const { data: account, isPending: accountPending } = useQuery({
    queryKey: ["account_state", user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("account_status,department,requested_role")
        .eq("id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });

  const hasRole = (r: AppRole) => roles.includes(r);
  const hasAnyRole = (rs: AppRole[]) => rs.some((r) => roles.includes(r));

  async function signOut() {
    await supabase.auth.signOut();
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        roles,
        accountStatus: account?.account_status ?? null,
        department: account?.department ?? null,
        requestedRole: account?.requested_role ?? null,
        accountLoading: !!user && accountPending,
        hasRole,
        hasAnyRole,
        signOut,
        mfaChallengeRequired: aal.next === "aal2" && aal.current !== "aal2",
        mfaSatisfied: aal.current === "aal2",
        refreshMfaState: readAal,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
