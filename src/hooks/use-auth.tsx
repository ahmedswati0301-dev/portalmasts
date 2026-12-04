import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";
import { AuthContext } from "@/hooks/auth-context";
import { getSupabaseClient, getSupabaseKeyDiagnostic, isSupabaseConfigured } from "@/lib/supabase";
import { getMyAccess, type AuthAccess } from "@/services/auth";

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const configured = isSupabaseConfigured();
  const [session, setSession] = useState<Session | null>(null);
  const [access, setAccess] = useState<AuthAccess | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const sessionRequest = useRef(0);
  const sessionRef = useRef<Session | null>(null);

  const refreshAccess = useCallback(async () => {
    if (!session) {
      setAccess(null);
      return;
    }
    const requestId = ++sessionRequest.current;
    setLoading(true);
    setError(null);
    try {
      const currentAccess = await getMyAccess();
      if (requestId !== sessionRequest.current) return;
      if (!currentAccess) throw new Error("Your account access profile is not available yet.");
      setAccess(currentAccess);
    } catch (reason) {
      if (requestId !== sessionRequest.current) return;
      setError(reason instanceof Error ? reason.message : "Could not verify account access.");
    } finally {
      if (requestId === sessionRequest.current) setLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.info("[Supabase key diagnostic]", getSupabaseKeyDiagnostic());
    }

    if (!configured) {
      setLoading(false);
      return;
    }

    let active = true;
    let authEventReceived = false;
    let previousUserId: string | null = null;
    let client: ReturnType<typeof getSupabaseClient>;
    try {
      client = getSupabaseClient();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Supabase configuration is invalid.");
      setLoading(false);
      return;
    }

    const syncSession = async (nextSession: Session | null) => {
      const currentSession = sessionRef.current;
      if (currentSession && nextSession?.user.id === currentSession.user.id) {
        sessionRef.current = nextSession;
        setSession(nextSession);
        return;
      }

      const requestId = ++sessionRequest.current;
      const nextUserId = nextSession?.user.id ?? null;
      setLoading(true);
      sessionRef.current = nextSession;
      if (previousUserId !== nextUserId) {
        await queryClient.removeQueries({ queryKey: ["documents"] });
        await queryClient.removeQueries({ queryKey: ["financials"] });
        previousUserId = nextUserId;
      }
      if (!active || requestId !== sessionRequest.current) return;
      setSession(nextSession);
      setAccess(null);
      setError(null);
      if (!nextSession) {
        setLoading(false);
        return;
      }
      try {
        const currentAccess = await getMyAccess();
        if (!active || requestId !== sessionRequest.current) return;
        if (!currentAccess) throw new Error("Your account access profile is not available yet.");
        setAccess(currentAccess);
      } catch (reason) {
        if (!active || requestId !== sessionRequest.current) return;
        setError(reason instanceof Error ? reason.message : "Could not verify account access.");
      } finally {
        if (active && requestId === sessionRequest.current) setLoading(false);
      }
    };

    const { data } = client.auth.onAuthStateChange((_event, nextSession) => {
      authEventReceived = true;
      void syncSession(nextSession);
    });
    const handleFocus = () => {
      void client.auth
        .getSession()
        .then(({ data: result, error: sessionError }) => {
          if (!active) return;
          if (sessionError) {
            setError(sessionError.message);
            setLoading(false);
            return;
          }
          void syncSession(result.session);
        })
        .catch((reason: unknown) => {
          if (!active) return;
          setError(reason instanceof Error ? reason.message : "Could not restore your session.");
          setLoading(false);
        });
    };
    void client.auth
      .getSession()
      .then(({ data: result, error: sessionError }) => {
        if (!active || authEventReceived) return;
        if (sessionError) {
          setError(sessionError.message);
          setLoading(false);
          return;
        }
        void syncSession(result.session);
      })
      .catch((reason: unknown) => {
        if (!active || authEventReceived) return;
        setError(reason instanceof Error ? reason.message : "Could not restore your session.");
        setLoading(false);
      });
    window.addEventListener("focus", handleFocus);

    return () => {
      active = false;
      sessionRequest.current += 1;
      sessionRef.current = null;
      window.removeEventListener("focus", handleFocus);
      data.subscription.unsubscribe();
    };
  }, [configured, queryClient]);

  const value = useMemo(
    () => ({ configured, loading, session, access, error, refreshAccess }),
    [configured, loading, session, access, error, refreshAccess],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
