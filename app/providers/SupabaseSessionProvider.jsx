"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { supabase } from "../../lib/supabaseClient";

const SessionContext = createContext({
  session: null,
  user: null,
  role: null,
  loading: true,
});

export function SupabaseSessionProvider({ children }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [partnerId, setPartnerId] = useState(null);

  useEffect(() => {
    let mounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const nextSession = data.session ?? null;
      setSession(nextSession);
      loadProfile(nextSession).finally(() => {
        if (mounted) setLoading(false);
      });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      loadProfile(nextSession).finally(() => {
        if (mounted) setLoading(false);
      });
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session) {
      loadProfile(session);
    }
  }, [session]);

  async function loadProfile(sessionValue) {
    const userId = sessionValue?.user?.id;
    if (!userId) {
      setProfile(null);
      setPartnerId(null);
      return;
    }

    const { data, error } = await supabase
      .from("profiles")
      .select("role, couple_id")
      .eq("id", userId)
      .maybeSingle();

    setProfile(error ? null : data);

    if (error || !data?.couple_id) {
      setPartnerId(null);
      return;
    }

    const { data: foundPartnerId, error: partnerError } = await supabase.rpc(
      "get_couple_partner"
    );

    setPartnerId(partnerError ? null : foundPartnerId ?? null);
  }

  const value = useMemo(
    () => ({
      session,
      user: session?.user ?? null,
      role: profile?.role ?? session?.user?.user_metadata?.role ?? null,
      loading,
      signOut: () => supabase.auth.signOut(),
      coupleId: profile?.couple_id ?? null,
      partnerId: partnerId ?? null,
    }),
    [session, profile, partnerId, loading]
  );

  return (
    <SessionContext.Provider value={value}>
      {children}
    </SessionContext.Provider>
  );
}

export function useSessionContext() {
  return useContext(SessionContext);
}
